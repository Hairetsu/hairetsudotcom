"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { LINKS, MARQUEE, PROJECTS, QUESTS, SECTIONS, STACK } from "./data";
import { initSite } from "./interactions";
import "./site.css";

function Letters({ text, offset = 0 }: { text: string; offset?: number }) {
  return (
    <>
      {Array.from(text).map((ch, i) => (
        <span key={i} className="hx-ch" style={{ "--i": i + offset } as React.CSSProperties} aria-hidden>
          {ch}
        </span>
      ))}
    </>
  );
}

const idx = (i: number) => ({ "--i": i } as React.CSSProperties);

export default function Site() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current) return;
    return initSite(root.current);
  }, []);

  return (
    <div className="hx-root" ref={root}>
      <div className="hx-fallback" aria-hidden />
      <canvas className="hx-canvas" aria-hidden />
      <div className="hx-veil" aria-hidden />

      {/* boot sequence */}
      <div className="hx-boot" role="status" aria-label="Loading">
        <div className="hx-boot-inner">
          <div className="hx-boot-kanji" aria-hidden>配列</div>
          <ul className="hx-boot-log" aria-hidden>
            <li style={idx(0)}><span>hairetsu://boot</span><b>v5.2</b></li>
            <li style={idx(1)}><span>mounting /dev/city</span><b>ok</b></li>
            <li style={idx(2)}><span>compiling shaders</span><b>ok</b></li>
            <li style={idx(3)}><span>sampling 配列 into particles</span><b>ok</b></li>
            <li style={idx(4)}><span>wetting the streets</span><b>ok</b></li>
          </ul>
          <div className="hx-boot-bar"><i /></div>
          <div className="hx-boot-pct"><span data-boot-pct>000</span><em>%</em></div>
        </div>
      </div>

      <div className="hx-cursor" aria-hidden><i /><b /></div>

      {/* fixed HUD */}
      <header className="hx-top">
        <a href="#top" className="hx-logo" aria-label="Thomas Whidden, home">
          <span className="hx-logo-jp" aria-hidden>配列</span>
          <span className="hx-logo-txt">Hairetsu</span>
        </a>
        <nav className="hx-nav" aria-label="Sections">
          {SECTIONS.slice(1).filter((s) => s.id !== "quests").map((s) => (
            <a key={s.id} href={`#${s.id}`} data-nav={s.id}>
              <i>{s.n}</i>
              {s.label}
            </a>
          ))}
        </nav>
        <div className="hx-top-actions">
          <Link href="/dorifto" className="hx-play-pill">
            <span className="hx-play-dot" aria-hidden />
            <span>Play Dorifto</span>
          </Link>
          <button type="button" className="hx-sound" data-sound aria-pressed="false">
            <span className="hx-eq" aria-hidden><i /><i /><i /><i /></span>
            <span data-sound-label>Sound off</span>
          </button>
        </div>
      </header>

      <aside className="hx-rail" aria-hidden>
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} data-rail={s.id} tabIndex={-1}>
            <span>{s.label}</span>
            <i>{s.n}</i>
          </a>
        ))}
      </aside>

      <div className="hx-bottom" aria-hidden>
        <span>38.9072°N 77.0369°W</span>
        <span>DC <b data-clock>--:--:--</b></span>
        <span className="hx-bottom-r">Depth <b data-depth>000</b>%</span>
      </div>
      <div className="hx-progress" aria-hidden><i data-progress /></div>

      <main>
        {/* 00 hero */}
        <section id="top" className="hx-hero" data-stage="0">
          <p className="hx-kicker" data-scramble>ML engineer / Full-stack developer / Security</p>
          <h1 className="hx-name" aria-label="Thomas Whidden">
            <span className="hx-line"><Letters text="THOMAS" /></span>
            <span className="hx-line hx-line-out"><Letters text="WHIDDEN" offset={5} /></span>
          </h1>
          <div className="hx-hero-row">
            <p className="hx-tagline">
              I break things <em>until they work.</em>
            </p>
            <div className="hx-dict">
              <p>
                <span className="hx-dict-jp">配列</span>
                <span className="hx-dict-ro">hai·re·tsu</span>
                <span className="hx-dict-pos">noun</span>
              </p>
              <p className="hx-dict-def">An array. An arrangement. Things put in order.</p>
            </div>
            <div className="hx-cta">
              <a className="hx-btn hx-btn-solid" href="#work">See the work</a>
              <Link className="hx-btn hx-btn-acid" href="/dorifto">Play Dorifto <i aria-hidden>→</i></Link>
              <Link className="hx-btn" href="/dorifto?lobby">Join lobby <i aria-hidden>→</i></Link>
              <a className="hx-btn" href="#signal">Get in touch</a>
            </div>
          </div>
          <div className="hx-scrollcue" aria-hidden><span>Scroll</span><i /></div>
        </section>

        {/* 01 origin */}
        <section id="origin" className="hx-sec hx-origin" data-stage="1">
          <div className="hx-col">
            <p className="hx-eyebrow" data-reveal><b>01</b> Origin <span>起源</span></p>
            <h2 className="hx-h2" data-reveal style={idx(1)}>
              Started by breaking in. <em>Stayed to build what holds.</em>
            </h2>
            <div className="hx-panel hx-id" data-reveal style={idx(2)}>
              <div className="hx-portrait">
                <Image src="/hairetsu.png" alt="Thomas Whidden" width={356} height={356} sizes="140px" />
              </div>
              <dl>
                <div><dt>Name</dt><dd>Thomas Whidden</dd></div>
                <div><dt>Alias</dt><dd>hairetsu</dd></div>
                <div><dt>Base</dt><dd>Washington, DC</dd></div>
                <div><dt>Status</dt><dd className="hx-live">Open to work</dd></div>
              </dl>
            </div>
            <ol className="hx-beats">
              <li className="hx-panel" data-reveal style={idx(3)}>
                <span>Then</span>
                <p>Web security, more than twenty years ago. Finding the holes in other people&apos;s systems, then learning how to close them.</p>
              </li>
              <li className="hx-panel" data-reveal style={idx(4)}>
                <span>Since</span>
                <p>Full-stack systems that take millions of requests a day. Fraud detection across billions of data points. A job engine that indexes 5.4M+ listings.</p>
              </li>
              <li className="hx-panel" data-reveal style={idx(5)}>
                <span>Now</span>
                <p>Machine learning and AI tools that run on your machine and keep your data there. Notate is the one most people know.</p>
              </li>
            </ol>
          </div>
          <ul className="hx-stats">
            <li data-reveal style={idx(0)}><b><span data-count="20" data-suffix="+">20+</span></b><span>years shipping</span></li>
            <li data-reveal style={idx(1)}><b><span data-count="5.4" data-decimals="1" data-suffix="M+">5.4M+</span></b><span>job listings indexed</span></li>
            <li data-reveal style={idx(2)}><b><span data-count="258" data-suffix="★">258★</span></b><span>GitHub stars on Notate</span></li>
            <li data-reveal style={idx(3)}><b><span data-count="99.9" data-decimals="1" data-suffix="%">99.9%</span></b><span>uptime in production</span></li>
          </ul>
        </section>

        {/* 02 stack */}
        <section id="stack" className="hx-sec hx-stack" data-stage="2">
          <div className="hx-col hx-col-r">
            <p className="hx-eyebrow" data-reveal><b>02</b> Stack <span>技術</span></p>
            <h2 className="hx-h2" data-reveal style={idx(1)}>
              What I <em>reach for.</em>
            </h2>
            <p className="hx-lede" data-reveal style={idx(2)}>
              Whatever the build calls for. Full-stack web, distributed systems, ML pipelines, security tools, or a multiplayer Unreal Engine 5 world in C++ — the problem picks the stack.
            </p>
            <div className="hx-mods">
              {STACK.map((m, i) => (
                <div className="hx-panel hx-mod" key={m.title} data-reveal style={idx(i + 3)}>
                  <h3>{m.title}<span lang="ja">{m.jp}</span></h3>
                  <ul>
                    {m.items.map((it) => <li key={it}>{it}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <div className="hx-marquee" aria-hidden>
            <div>
              {[0, 1].map((k) => (
                <span key={k}>
                  {MARQUEE.map((m) => <i key={m}>{m}</i>)}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 03 work */}
        <section id="work" className="hx-work" data-stage="3">
          <div className="hx-work-pin">
            <div className="hx-track">
              <div className="hx-work-intro">
                <p className="hx-eyebrow" data-reveal><b>03</b> Work <span>作品</span></p>
                <h2 className="hx-h2" data-reveal style={idx(1)}>
                  Ten things <em>I built.</em>
                </h2>
                <p className="hx-lede" data-reveal style={idx(2)}>
                  Products in production, games you can play, open source with real users, and tools still in the lab.
                </p>
                <p className="hx-hint" data-reveal style={idx(3)} aria-hidden>Keep scrolling <i>→</i></p>
              </div>
              {PROJECTS.map((p, i) => (
                <article className={`hx-card hx-hue-${p.hue}`} key={p.id} data-card>
                  <div className="hx-card-body">
                    <p className="hx-card-kind">
                      <b>{String(i + 1).padStart(2, "0")}</b>
                      {p.kind}
                      {p.status && <span className="hx-badge">{p.status}</span>}
                    </p>
                    <h3>{p.name}</h3>
                    <p className="hx-card-blurb">{p.blurb}</p>
                    <ul className="hx-tags">
                      {p.stack.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                    <div className="hx-card-actions">
                      {p.internal ? (
                        <Link className="hx-btn" href={p.href}>
                          {p.cta}<span className="hx-sr"> {p.name}</span> <i aria-hidden>→</i>
                        </Link>
                      ) : (
                        <a className="hx-btn" href={p.href} target="_blank" rel="noopener noreferrer">
                          {p.cta}<span className="hx-sr"> {p.name}</span> <i aria-hidden>↗</i>
                        </a>
                      )}
                      {p.secondaryHref && p.secondaryCta && (
                        p.secondaryInternal ? (
                          <Link className="hx-btn hx-btn-ghost" href={p.secondaryHref}>
                            {p.secondaryCta}<span className="hx-sr"> for {p.name}</span> <i aria-hidden>→</i>
                          </Link>
                        ) : (
                          <a className="hx-btn hx-btn-ghost" href={p.secondaryHref} target="_blank" rel="noopener noreferrer">
                            {p.secondaryCta}<span className="hx-sr"> for {p.name}</span> <i aria-hidden>↗</i>
                          </a>
                        )
                      )}
                    </div>
                  </div>
                  <div className="hx-card-stat">
                    <span className="hx-card-no" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                    <b>{p.stat}</b>
                    <span>{p.statLabel}</span>
                  </div>
                </article>
              ))}
              <div className="hx-work-end">
                <p className="hx-eyebrow"><b>→</b> More</p>
                <a className="hx-biglink" href={LINKS.github} target="_blank" rel="noopener noreferrer">
                  The rest is on GitHub <i aria-hidden>↗</i>
                </a>
              </div>
            </div>
            <div className="hx-work-meter" aria-hidden>
              <b data-work-n>01</b><span>/ {String(PROJECTS.length).padStart(2, "0")}</span>
              <div><i data-work-bar /></div>
            </div>
          </div>
        </section>

        {/* 04 side quests */}
        <section id="quests" className="hx-sec hx-quests" data-stage="4">
          <div className="hx-col hx-col-wide">
            <p className="hx-eyebrow" data-reveal><b>04</b> Side quests <span>寄り道</span></p>
            <h2 className="hx-h2" data-reveal style={idx(1)}>
              Bots, VAD toys <em>and other weekends.</em>
            </h2>
            <ul className="hx-qlist">
              {QUESTS.map((q, i) => {
                const inner = (
                  <>
                    <b>{q.name}</b>
                    <span>{q.what}</span>
                    <em>{q.lang}</em>
                    <i aria-hidden>{q.internal ? "→" : "↗"}</i>
                  </>
                );
                return (
                  <li key={q.name} className={q.secondaryHref ? "hx-qitem-split" : undefined} data-reveal style={idx(i + 2)}>
                    {q.internal ? (
                      <Link className="hx-qmain" href={q.href}>{inner}</Link>
                    ) : (
                      <a className="hx-qmain" href={q.href} target="_blank" rel="noopener noreferrer">{inner}</a>
                    )}
                    {q.secondaryHref && q.secondaryLabel && (
                      <Link className="hx-qsub" href={q.secondaryHref}>
                        {q.secondaryLabel} <span aria-hidden>→</span>
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* 05 signal */}
        <section id="signal" className="hx-sec hx-signal" data-stage="5">
          <p className="hx-eyebrow" data-reveal><b>05</b> Signal <span>通信</span></p>
          <h2 className="hx-giant" data-reveal style={idx(1)}>
            <span>Let&apos;s build</span>
            <span className="hx-line-out">something.</span>
          </h2>
          <p className="hx-lede" data-reveal style={idx(2)}>
            Scaling infrastructure, shipping an AI product, or locking down a platform. I take consulting,
            contract work and full-time roles, and I usually reply within a day.
          </p>
          <div className="hx-mail" data-reveal style={idx(3)}>
            <a href={`mailto:${LINKS.email}`}>{LINKS.email}</a>
            <button type="button" className="hx-btn" data-copy={LINKS.email}>Copy address</button>
          </div>
          <ul className="hx-social" data-reveal style={idx(4)}>
            <li><a className="hx-btn" href={LINKS.github} target="_blank" rel="noopener noreferrer">GitHub <i aria-hidden>↗</i></a></li>
            <li><a className="hx-btn" href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn <i aria-hidden>↗</i></a></li>
            <li><a className="hx-btn" href={LINKS.x} target="_blank" rel="noopener noreferrer">X <i aria-hidden>↗</i></a></li>
          </ul>
          <footer className="hx-foot">
            <span>© 2026 Thomas Whidden. Washington, DC.</span>
            <span>Next.js, three.js and hand-written GLSL.</span>
            <a href={LINKS.github} target="_blank" rel="noopener noreferrer">Star something. My self-worth depends on it.</a>
          </footer>
        </section>
      </main>
    </div>
  );
}
