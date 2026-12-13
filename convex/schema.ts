import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const handlingValidator = v.union(
  v.literal("relaxed"),
  v.literal("sport"),
  v.literal("unassisted")
);

export const poseValidator = v.object({
  x: v.number(),
  y: v.number(),
  z: v.number(),
  slope: v.number(),
  yaw: v.number(),
  turn: v.number(),
  spin: v.number(),
  rearSpin: v.number(),
  steering: v.number(),
  load: v.number(),
  slip: v.number(),
  brake: v.boolean(),
});

export default defineSchema({
  doriftoGuests: defineTable({
    token: v.string(),
    name: v.string(),
    credits: v.number(),
    roomCode: v.optional(v.string()),
    lastSeen: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_roomCode", ["roomCode"]),

  doriftoRooms: defineTable({
    code: v.string(),
    round: v.string(),
    hidden: v.boolean(),
    stake: v.number(),
    handling: v.optional(handlingValidator),
    // Index into `maps` in components/dorifto/journey.js. Missing = 0 (Fuji Pass).
    map: v.optional(v.number()),
    status: v.union(v.literal("waiting"), v.literal("racing")),
    players: v.array(
      v.object({
        token: v.string(),
        name: v.string(),
        ready: v.boolean(),
      })
    ),
    raceStartAt: v.optional(v.number()),
    duration: v.number(),
    lastOutcome: v.optional(
      v.object({
        round: v.string(),
        winner: v.number(),
        reason: v.union(
          v.literal("time"),
          v.literal("forfeit"),
          v.literal("cancelled")
        ),
        scores: v.array(v.number()),
        stake: v.number(),
        nets: v.array(
          v.object({
            token: v.string(),
            net: v.number(),
          })
        ),
        settledAt: v.number(),
      })
    ),
    updatedAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_status_hidden", ["status", "hidden"]),

  doriftoTelemetry: defineTable({
    round: v.string(),
    seat: v.number(),
    token: v.string(),
    tick: v.number(),
    score: v.number(),
    finished: v.boolean(),
    pose: poseValidator,
    updatedAt: v.number(),
  }).index("by_round_seat", ["round", "seat"]),
});
