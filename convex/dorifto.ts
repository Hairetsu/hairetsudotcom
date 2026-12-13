import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { handlingValidator, poseValidator } from "./schema";

const STAKES = [0, 25, 50, 100, 250];
const DURATION_SECONDS = 45;
// Keep in sync with `durations` in components/dorifto/duel.js.
const DURATIONS = [30, 45, 60, 90, 120, 180];
const COUNTDOWN_MS = 3200;
const HZ = 120;
const MAX_TICKS = Math.max(...DURATIONS) * HZ;
// Number of entries in `stages` in components/dorifto/journey.js.
const MAP_COUNT = 4;
const INITIAL_CREDITS = 1000;
const WAITING_STALE_MS = 28_000;
const RACE_SILENT_MS = 12_000;

const NAME_RE = /^[\p{L}\p{N} _-]{1,16}$/u;
const CODE_RE = /^[A-Z0-9]{6}$/;
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

function defaultPose(seat: number) {
  return {
    x: seat === 0 ? -1.58 : 1.58,
    y: 0,
    z: 0,
    slope: 0,
    yaw: 0,
    turn: 0,
    spin: 0,
    rearSpin: 0,
    steering: 0,
    load: 0,
    slip: 0,
    brake: false,
  };
}

function assertFinitePose(pose: {
  x: number;
  y: number;
  z: number;
  slope: number;
  yaw: number;
  turn: number;
  spin: number;
  rearSpin: number;
  steering: number;
  load: number;
  slip: number;
  brake: boolean;
}) {
  const nums = [
    pose.x,
    pose.y,
    pose.z,
    pose.slope,
    pose.yaw,
    pose.turn,
    pose.spin,
    pose.rearSpin,
    pose.steering,
    pose.load,
    pose.slip,
  ];
  for (const n of nums) {
    if (!Number.isFinite(n)) {
      throw new ConvexError("Invalid telemetry pose.");
    }
  }
}

async function deleteTelemetryForRound(ctx: MutationCtx, round: string) {
  for (const seat of [0, 1]) {
    const row = await ctx.db
      .query("doriftoTelemetry")
      .withIndex("by_round_seat", (q) => q.eq("round", round).eq("seat", seat))
      .unique();
    if (row) await ctx.db.delete(row._id);
  }
}

async function settleRound(
  ctx: MutationCtx,
  room: Doc<"doriftoRooms">,
  reason: "time" | "forfeit" | "cancelled",
  quitterSeat?: number
) {
  if (room.status !== "racing") return;
  const now = Date.now();
  const oldRound = room.round;

  const tel0 = await ctx.db
    .query("doriftoTelemetry")
    .withIndex("by_round_seat", (q) => q.eq("round", oldRound).eq("seat", 0))
    .unique();
  const tel1 = await ctx.db
    .query("doriftoTelemetry")
    .withIndex("by_round_seat", (q) => q.eq("round", oldRound).eq("seat", 1))
    .unique();

  const scores = [tel0?.score ?? 0, tel1?.score ?? 0];
  let winner = -1;
  if (reason === "cancelled") {
    winner = -1;
  } else if (reason === "forfeit" && typeof quitterSeat === "number") {
    winner = 1 - quitterSeat;
  } else if (scores[0] !== scores[1]) {
    winner = scores[0] > scores[1] ? 0 : 1;
  }

  const nets: { token: string; net: number }[] = [];
  for (let i = 0; i < room.players.length; i++) {
    const player = room.players[i];
    const net = winner < 0 ? 0 : i === winner ? room.stake : -room.stake;
    nets.push({ token: player.token, net });

    const guest = await ctx.db
      .query("doriftoGuests")
      .withIndex("by_token", (q) => q.eq("token", player.token))
      .unique();
    if (guest) {
      await ctx.db.patch(guest._id, {
        credits: Math.max(0, guest.credits + room.stake + net),
      });
    }
  }

  const nextRound = crypto.randomUUID();
  await ctx.db.patch(room._id, {
    status: "waiting",
    raceStartAt: undefined,
    round: nextRound,
    players: room.players.map((p) => ({ ...p, ready: false })),
    lastOutcome: {
      round: oldRound,
      winner,
      reason,
      scores,
      stake: room.stake,
      nets,
      settledAt: now,
    },
    updatedAt: now,
  });

  await ctx.scheduler.runAfter(15_000, internal.dorifto.cleanupTelemetry, {
    round: oldRound,
  });
  await ctx.scheduler.runAfter(
    WAITING_STALE_MS + 4000,
    internal.dorifto.sweepWaitingRoom,
    { roomId: room._id, round: nextRound }
  );
}

async function removeGuestFromRoom(ctx: MutationCtx, token: string) {
  const guest = await ctx.db
    .query("doriftoGuests")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  if (!guest) return 1000;

  const code = guest.roomCode;
  if (!code) return guest.credits;

  await ctx.db.patch(guest._id, { roomCode: undefined, lastSeen: Date.now() });

  const room = await ctx.db
    .query("doriftoRooms")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();

  if (!room) {
    const refreshed = await ctx.db.get(guest._id);
    return refreshed?.credits ?? guest.credits;
  }

  const seat = room.players.findIndex((p) => p.token === token);
  if (seat === -1) {
    const refreshed = await ctx.db.get(guest._id);
    return refreshed?.credits ?? guest.credits;
  }

  const now = Date.now();
  if (room.status === "racing") {
    const startAt = room.raceStartAt ?? 0;
    const reason: "cancelled" | "time" | "forfeit" =
      now < startAt
        ? "cancelled"
        : now >= startAt + room.duration * 1000
          ? "time"
          : "forfeit";
    await settleRound(ctx, room, reason, seat);
  }

  const updatedRoom = await ctx.db.get(room._id);
  if (updatedRoom) {
    const remaining = updatedRoom.players.filter((p) => p.token !== token);
    if (remaining.length === 0) {
      await deleteTelemetryForRound(ctx, updatedRoom.round);
      await ctx.db.delete(updatedRoom._id);
    } else {
      const nextRound = crypto.randomUUID();
      await ctx.db.patch(updatedRoom._id, {
        players: remaining.map((p) => ({ ...p, ready: false })),
        round: nextRound,
        status: "waiting",
        raceStartAt: undefined,
        updatedAt: now,
      });
      await ctx.scheduler.runAfter(
        WAITING_STALE_MS + 4000,
        internal.dorifto.sweepWaitingRoom,
        { roomId: updatedRoom._id, round: nextRound }
      );
    }
  }

  const refreshed = await ctx.db.get(guest._id);
  return refreshed?.credits ?? guest.credits;
}

export const hello = mutation({
  args: {
    name: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!NAME_RE.test(name)) {
      throw new ConvexError(
        "Use letters, numbers, spaces, hyphens or underscores."
      );
    }

    const now = Date.now();
    let guest: Doc<"doriftoGuests"> | null = null;
    if (args.token) {
      guest = await ctx.db
        .query("doriftoGuests")
        .withIndex("by_token", (q) => q.eq("token", args.token!))
        .unique();
    }

    if (guest) {
      // If returning to the lobby screen from an old room, cleanly vacate it.
      if (guest.roomCode) {
        await removeGuestFromRoom(ctx, guest.token);
      }
      await ctx.db.patch(guest._id, { name, lastSeen: now });
      const fresh = await ctx.db.get(guest._id);
      return {
        token: guest.token,
        name,
        credits: fresh?.credits ?? guest.credits,
        serverNow: now,
      };
    }

    const token = crypto.randomUUID();
    await ctx.db.insert("doriftoGuests", {
      token,
      name,
      credits: INITIAL_CREDITS,
      lastSeen: now,
    });

    return {
      token,
      name,
      credits: INITIAL_CREDITS,
      serverNow: now,
    };
  },
});

export const heartbeat = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const guest = await ctx.db
      .query("doriftoGuests")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!guest) {
      throw new ConvexError("Session expired. Re-enter the lobby.");
    }
    await ctx.db.patch(guest._id, { lastSeen: now });
    if (guest.roomCode) {
      const room = await ctx.db
        .query("doriftoRooms")
        .withIndex("by_code", (q) => q.eq("code", guest.roomCode!))
        .unique();
      if (room && room.status === "waiting") {
        await ctx.db.patch(room._id, { updatedAt: now });
      }
    }
    return { serverNow: now, credits: guest.credits };
  },
});

export const host = mutation({
  args: {
    token: v.string(),
    stake: v.number(),
    hidden: v.boolean(),
    handling: v.optional(handlingValidator),
    duration: v.optional(v.number()),
    map: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!STAKES.includes(args.stake)) {
      throw new ConvexError("Invalid stake amount.");
    }
    const duration = args.duration ?? DURATION_SECONDS;
    if (!DURATIONS.includes(duration)) {
      throw new ConvexError("Invalid match time.");
    }
    const map = args.map ?? 0;
    if (!Number.isInteger(map) || map < 0 || map >= MAP_COUNT) {
      throw new ConvexError("Invalid map.");
    }
    const guest = await ctx.db
      .query("doriftoGuests")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!guest) throw new ConvexError("Enter a driver name first.");

    if (guest.roomCode) {
      const existing = await ctx.db
        .query("doriftoRooms")
        .withIndex("by_code", (q) => q.eq("code", guest.roomCode!))
        .unique();
      if (existing && existing.players.some((p) => p.token === guest.token)) {
        throw new ConvexError("Leave your current room first.");
      }
      await ctx.db.patch(guest._id, { roomCode: undefined });
    }

    if (guest.credits < args.stake) {
      throw new ConvexError("Choose a smaller stake.");
    }

    let code = generateRoomCode();
    for (let tries = 0; tries < 8; tries++) {
      const collision = await ctx.db
        .query("doriftoRooms")
        .withIndex("by_code", (q) => q.eq("code", code))
        .unique();
      if (!collision) break;
      code = generateRoomCode();
    }

    const now = Date.now();
    const round = crypto.randomUUID();
    const handling = args.handling ?? "relaxed";
    const roomId = await ctx.db.insert("doriftoRooms", {
      code,
      round,
      hidden: args.hidden,
      stake: args.stake,
      handling,
      map,
      status: "waiting",
      players: [{ token: guest.token, name: guest.name, ready: false }],
      duration,
      updatedAt: now,
    });
    await ctx.db.patch(guest._id, { roomCode: code, lastSeen: now });
    await ctx.scheduler.runAfter(
      WAITING_STALE_MS + 4000,
      internal.dorifto.sweepWaitingRoom,
      { roomId, round }
    );

    return { code, round, serverNow: now };
  },
});

export const join = mutation({
  args: {
    token: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    const code = args.code.trim().toUpperCase();
    if (!CODE_RE.test(code)) {
      throw new ConvexError("Enter a six-character room code.");
    }

    const guest = await ctx.db
      .query("doriftoGuests")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!guest) throw new ConvexError("Enter a driver name first.");

    if (guest.roomCode && guest.roomCode !== code) {
      const existing = await ctx.db
        .query("doriftoRooms")
        .withIndex("by_code", (q) => q.eq("code", guest.roomCode!))
        .unique();
      if (existing && existing.players.some((p) => p.token === guest.token)) {
        throw new ConvexError("Leave your current room first.");
      }
      await ctx.db.patch(guest._id, { roomCode: undefined });
    }

    const room = await ctx.db
      .query("doriftoRooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    if (!room) {
      throw new ConvexError("Room not found. Check the code.");
    }

    if (room.players.some((p) => p.token === guest.token)) {
      return { code: room.code, round: room.round, serverNow: Date.now() };
    }

    const now = Date.now();
    // Clean up an abandoned single-player waiting room on join attempt
    if (room.status === "waiting" && room.players.length === 1) {
      const hostGuest = await ctx.db
        .query("doriftoGuests")
        .withIndex("by_token", (q) => q.eq("token", room.players[0].token))
        .unique();
      if (!hostGuest || now - hostGuest.lastSeen > WAITING_STALE_MS) {
        if (hostGuest && hostGuest.roomCode === room.code) {
          await ctx.db.patch(hostGuest._id, { roomCode: undefined });
        }
        await ctx.db.delete(room._id);
        throw new ConvexError("Room not found. Check the code.");
      }
    }

    if (room.status !== "waiting" || room.players.length > 1) {
      throw new ConvexError("Both seats are taken.");
    }
    if (guest.credits < room.stake) {
      throw new ConvexError("You need more credits for this room.");
    }

    await ctx.db.patch(room._id, {
      players: [
        ...room.players,
        { token: guest.token, name: guest.name, ready: false },
      ],
      updatedAt: now,
    });
    await ctx.db.patch(guest._id, { roomCode: room.code, lastSeen: now });

    return { code: room.code, round: room.round, serverNow: now };
  },
});

export const setReady = mutation({
  args: {
    token: v.string(),
    code: v.string(),
    round: v.string(),
    stake: v.number(),
    ready: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const guest = await ctx.db
      .query("doriftoGuests")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (!guest) throw new ConvexError("Enter a driver name first.");

    const room = await ctx.db
      .query("doriftoRooms")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();
    if (!room || room.round !== args.round) {
      throw new ConvexError("This round is no longer available.");
    }
    if (room.stake !== args.stake) {
      throw new ConvexError("Check the room and stake.");
    }
    if (room.status !== "waiting" || room.players.length !== 2) {
      throw new ConvexError("Wait for both drivers.");
    }

    const seat = room.players.findIndex((p) => p.token === args.token);
    if (seat === -1) {
      throw new ConvexError("You are not in this room.");
    }
    if (guest.credits < room.stake) {
      throw new ConvexError("Leave and choose a smaller stake.");
    }

    const players = room.players.map((p, i) =>
      i === seat ? { ...p, ready: args.ready } : p
    );
    await ctx.db.patch(guest._id, { lastSeen: now });

    if (players.every((p) => p.ready)) {
      const otherGuest = await ctx.db
        .query("doriftoGuests")
        .withIndex("by_token", (q) => q.eq("token", players[1 - seat].token))
        .unique();
      if (!otherGuest || otherGuest.credits < room.stake) {
        throw new ConvexError("Your rival does not have enough credits.");
      }

      await ctx.db.patch(guest._id, {
        credits: guest.credits - room.stake,
        lastSeen: now,
      });
      await ctx.db.patch(otherGuest._id, {
        credits: otherGuest.credits - room.stake,
        lastSeen: now,
      });

      const raceStartAt = now + COUNTDOWN_MS;
      await ctx.db.patch(room._id, {
        players,
        status: "racing",
        raceStartAt,
        lastOutcome: undefined,
        updatedAt: now,
      });

      await deleteTelemetryForRound(ctx, room.round);
      for (let i = 0; i < 2; i++) {
        await ctx.db.insert("doriftoTelemetry", {
          round: room.round,
          seat: i,
          token: players[i].token,
          tick: 0,
          score: 0,
          finished: false,
          pose: defaultPose(i),
          updatedAt: now,
        });
      }

      await ctx.scheduler.runAfter(
        COUNTDOWN_MS + room.duration * 1000 + 2200,
        internal.dorifto.finishTimeout,
        { roomId: room._id, round: room.round }
      );
      await ctx.scheduler.runAfter(
        COUNTDOWN_MS + 6000,
        internal.dorifto.checkRacePresence,
        { roomId: room._id, round: room.round }
      );

      return { started: true, raceStartAt, serverNow: now };
    }

    await ctx.db.patch(room._id, { players, updatedAt: now });
    return { started: false, serverNow: now };
  },
});

export const pushFrame = mutation({
  args: {
    token: v.string(),
    round: v.string(),
    seat: v.number(),
    tick: v.number(),
    score: v.number(),
    finished: v.boolean(),
    pose: poseValidator,
  },
  handler: async (ctx, args) => {
    if (args.seat !== 0 && args.seat !== 1) return;
    assertFinitePose(args.pose);

    const row = await ctx.db
      .query("doriftoTelemetry")
      .withIndex("by_round_seat", (q) =>
        q.eq("round", args.round).eq("seat", args.seat)
      )
      .unique();
    if (!row || row.token !== args.token) return;

    const clampedTick = Math.max(
      row.tick,
      Math.min(MAX_TICKS, Math.floor(args.tick))
    );
    const cleanScore = Number.isFinite(args.score)
      ? Math.max(0, Math.min(500_000, Math.round(args.score)))
      : row.score;

    const now = Date.now();
    await ctx.db.patch(row._id, {
      tick: clampedTick,
      score: cleanScore,
      finished: row.finished || args.finished,
      pose: args.pose,
      updatedAt: now,
    });

    if (args.finished) {
      const rival = await ctx.db
        .query("doriftoTelemetry")
        .withIndex("by_round_seat", (q) =>
          q.eq("round", args.round).eq("seat", 1 - args.seat)
        )
        .unique();
      if (rival?.finished) {
        const guest = await ctx.db
          .query("doriftoGuests")
          .withIndex("by_token", (q) => q.eq("token", args.token))
          .unique();
        if (guest?.roomCode) {
          const room = await ctx.db
            .query("doriftoRooms")
            .withIndex("by_code", (q) => q.eq("code", guest.roomCode!))
            .unique();
          if (room && room.status === "racing" && room.round === args.round) {
            await settleRound(ctx, room, "time");
          }
        }
      }
    }
  },
});

export const leave = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const credits = await removeGuestFromRoom(ctx, args.token);
    return { credits, serverNow: Date.now() };
  },
});

export const leaveByToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await removeGuestFromRoom(ctx, args.token);
  },
});

export const finishTimeout = internalMutation({
  args: { roomId: v.id("doriftoRooms"), round: v.string() },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || room.status !== "racing" || room.round !== args.round) return;
    await settleRound(ctx, room, "time");
  },
});

export const checkRacePresence = internalMutation({
  args: { roomId: v.id("doriftoRooms"), round: v.string() },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || room.status !== "racing" || room.round !== args.round) return;

    const now = Date.now();
    const startAt = room.raceStartAt ?? 0;
    if (now >= startAt + room.duration * 1000) return;

    const tel0 = await ctx.db
      .query("doriftoTelemetry")
      .withIndex("by_round_seat", (q) => q.eq("round", args.round).eq("seat", 0))
      .unique();
    const tel1 = await ctx.db
      .query("doriftoTelemetry")
      .withIndex("by_round_seat", (q) => q.eq("round", args.round).eq("seat", 1))
      .unique();

    const g0 = room.players[0]
      ? await ctx.db
          .query("doriftoGuests")
          .withIndex("by_token", (q) => q.eq("token", room.players[0].token))
          .unique()
      : null;
    const g1 = room.players[1]
      ? await ctx.db
          .query("doriftoGuests")
          .withIndex("by_token", (q) => q.eq("token", room.players[1].token))
          .unique()
      : null;

    const last0 = Math.max(tel0?.updatedAt ?? 0, g0?.lastSeen ?? 0, startAt);
    const last1 = Math.max(tel1?.updatedAt ?? 0, g1?.lastSeen ?? 0, startAt);
    const dead0 = now - last0 > RACE_SILENT_MS;
    const dead1 = now - last1 > RACE_SILENT_MS;

    if (dead0 && dead1) {
      await settleRound(ctx, room, "cancelled");
      for (const p of room.players) {
        const g = await ctx.db
          .query("doriftoGuests")
          .withIndex("by_token", (q) => q.eq("token", p.token))
          .unique();
        if (g && g.roomCode === room.code) {
          await ctx.db.patch(g._id, { roomCode: undefined });
        }
      }
      await ctx.db.delete(room._id);
      return;
    }

    if (dead0 && room.players[0]) {
      await removeGuestFromRoom(ctx, room.players[0].token);
      return;
    }
    if (dead1 && room.players[1]) {
      await removeGuestFromRoom(ctx, room.players[1].token);
      return;
    }

    await ctx.scheduler.runAfter(5000, internal.dorifto.checkRacePresence, {
      roomId: args.roomId,
      round: args.round,
    });
  },
});

export const sweepWaitingRoom = internalMutation({
  args: { roomId: v.id("doriftoRooms"), round: v.string() },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || room.status !== "waiting" || room.round !== args.round) return;

    const now = Date.now();
    const alivePlayers: typeof room.players = [];
    for (const p of room.players) {
      const g = await ctx.db
        .query("doriftoGuests")
        .withIndex("by_token", (q) => q.eq("token", p.token))
        .unique();
      if (g && now - g.lastSeen <= WAITING_STALE_MS) {
        alivePlayers.push(p);
      } else if (g && g.roomCode === room.code) {
        await ctx.db.patch(g._id, { roomCode: undefined });
      }
    }

    if (alivePlayers.length === 0) {
      await deleteTelemetryForRound(ctx, room.round);
      await ctx.db.delete(room._id);
      return;
    }

    let nextRound = room.round;
    if (alivePlayers.length !== room.players.length) {
      nextRound = crypto.randomUUID();
      await ctx.db.patch(room._id, {
        players: alivePlayers.map((p) => ({ ...p, ready: false })),
        round: nextRound,
        updatedAt: now,
      });
    }

    await ctx.scheduler.runAfter(
      WAITING_STALE_MS + 4000,
      internal.dorifto.sweepWaitingRoom,
      { roomId: args.roomId, round: nextRound }
    );
  },
});

export const cleanupTelemetry = internalMutation({
  args: { round: v.string() },
  handler: async (ctx, args) => {
    await deleteTelemetryForRound(ctx, args.round);
  },
});

export const listOpenRooms = query({
  args: {},
  handler: async (ctx) => {
    const rooms = await ctx.db
      .query("doriftoRooms")
      .withIndex("by_status_hidden", (q) =>
        q.eq("status", "waiting").eq("hidden", false)
      )
      .collect();

    return rooms
      .filter((r) => r.players.length === 1)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((r) => ({
        code: r.code,
        name: r.players[0].name,
        stake: r.stake,
        handling: r.handling ?? ("relaxed" as const),
        duration: r.duration,
        map: r.map ?? 0,
      }));
  },
});

export const getRoom = query({
  args: {
    code: v.string(),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const guest = await ctx.db
      .query("doriftoGuests")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    const credits = guest?.credits ?? INITIAL_CREDITS;

    const room = await ctx.db
      .query("doriftoRooms")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();
    if (!room) return { room: null, credits };

    const seat = room.players.findIndex((p) => p.token === args.token);
    if (seat === -1) return { room: null, credits };

    let outcome: {
      round: string;
      reason: "time" | "forfeit" | "cancelled";
      title: "Victory" | "Defeat" | "Draw" | "Cancelled";
      myScore: number;
      rivalScore: number;
      net: number;
      settledAt: number;
    } | null = null;

    if (room.lastOutcome) {
      const idx = room.lastOutcome.nets.findIndex(
        (n) => n.token === args.token
      );
      if (idx !== -1) {
        const myNet = room.lastOutcome.nets[idx].net;
        const myScore = room.lastOutcome.scores[idx] ?? 0;
        const rivalScore = room.lastOutcome.scores[1 - idx] ?? 0;
        const title =
          room.lastOutcome.reason === "cancelled"
            ? "Cancelled"
            : room.lastOutcome.winner === -1
              ? "Draw"
              : room.lastOutcome.winner === idx
                ? "Victory"
                : "Defeat";
        outcome = {
          round: room.lastOutcome.round,
          reason: room.lastOutcome.reason,
          title,
          myScore,
          rivalScore,
          net: myNet,
          settledAt: room.lastOutcome.settledAt,
        };
      }
    }

    return {
      credits,
      room: {
        code: room.code,
        round: room.round,
        seat,
        stake: room.stake,
        handling: room.handling ?? ("relaxed" as const),
        hidden: room.hidden,
        status: room.status,
        raceStartAt: room.raceStartAt ?? null,
        duration: room.duration,
        map: room.map ?? 0,
        names: room.players.map((p) => p.name),
        ready: room.players.map((p) => p.ready),
        lastOutcome: outcome,
      },
    };
  },
});

export const getRivalTelemetry = query({
  args: {
    round: v.string(),
    seat: v.number(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("doriftoTelemetry")
      .withIndex("by_round_seat", (q) =>
        q.eq("round", args.round).eq("seat", args.seat)
      )
      .unique();
    if (!row) return null;
    return {
      tick: row.tick,
      score: row.score,
      finished: row.finished,
      pose: row.pose,
      updatedAt: row.updatedAt,
    };
  },
});

export type RoomId = Id<"doriftoRooms">;
