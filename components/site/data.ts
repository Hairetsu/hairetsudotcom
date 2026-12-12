export type Project = {
  id: string;
  name: string;
  kind: string;
  blurb: string;
  stack: string[];
  href: string;
  cta: string;
  internal?: boolean;
  secondaryHref?: string;
  secondaryCta?: string;
  secondaryInternal?: boolean;
  stat: string;
  statLabel: string;
  status?: string;
  hue: "cyan" | "pink" | "acid";
};

export const PROJECTS: Project[] = [
  {
    id: "thelostgalaxy",
    name: "The Lost Galaxy",
    kind: "Sci-fi survival MMO",
    blurb:
      "A third-person industrial sci-fi survival game built in Unreal Engine 5. Wash ashore on Shorefall, raise coastal homesteads, crew walkable ships, dive into deep caverns, and launch into orbit — solo, co-op, or in 20-player clans.",
    stack: ["Unreal Engine 5", "C++", "Multiplayer", "Windows / macOS"],
    href: "https://thelostgalaxy.com",
    cta: "Visit",
    stat: "7 zones",
    statLabel: "from coast to orbit",
    status: "Playtest",
    hue: "pink",
  },
  {
    id: "dorifto",
    name: "Dorifto Online",
    kind: "Browser 3D drift game",
    blurb:
      "A 120 Hz WebGL drift game built with Three.js and Convex. Carve four Japanese mountain passes across five unlockable coupes, or jump straight into the live multiplayer lobby for 45-second 1v1 ghost battles.",
    stack: ["Three.js", "WebGL", "Convex", "TypeScript", "Web Audio"],
    href: "/dorifto",
    cta: "Play now",
    internal: true,
    secondaryHref: "/dorifto?lobby",
    secondaryCta: "Join lobby",
    secondaryInternal: true,
    stat: "1v1",
    statLabel: "live drift battles",
    status: "Playable",
    hue: "acid",
  },
  {
    id: "notate",
    name: "Notate",
    kind: "AI research assistant",
    blurb:
      "A cross-platform desktop app for working through documents, webpages and video with any model you like: OpenAI, Anthropic, Gemini, or one running on your own machine. Vector search and RAG built in. Your data stays local.",
    stack: ["TypeScript", "Python", "Electron", "SQLite", "ChromaDB"],
    href: "https://notate.hairetsu.com",
    cta: "Visit",
    stat: "258★",
    statLabel: "on GitHub",
    status: "Open source",
    hue: "cyan",
  },
  {
    id: "apex",
    name: "Apex Ads",
    kind: "Ad campaign platform",
    blurb:
      "Paste a product link, pick a template, and launch campaigns on Facebook, Google and TikTok from one screen instead of three ad managers. Click tracking and analytics run on Go, ClickHouse and Cloudflare.",
    stack: ["Next.js", "Go", "ClickHouse", "Redis", "Postgres", "Convex", "Cloudflare"],
    href: "https://apexads.io",
    cta: "Visit",
    stat: "1 click",
    statLabel: "to every ad platform",
    hue: "pink",
  },
  {
    id: "hiring",
    name: "Hiring.fm",
    kind: "Job search engine",
    blurb:
      "A job search engine that aggregates 5.4M+ listings from many sources, with matching, profiles and resume tools. Built to answer millions of searches a day in under a second.",
    stack: ["Next.js", "Python", "MySQL"],
    href: "https://hiring.fm",
    cta: "Visit",
    stat: "5.4M+",
    statLabel: "jobs indexed",
    hue: "acid",
  },
  {
    id: "vocals",
    name: "Vocals.dev",
    kind: "Voice AI SDK platform",
    blurb:
      "SDKs for building voice chatbots and real-time speech apps. Speech-to-text in, text-to-speech out, streaming both ways. Python is on PyPI, Next.js is on npm.",
    stack: ["Voice AI", "Speech-to-text", "Text-to-speech", "Python", "Next.js"],
    href: "https://www.vocals.dev/",
    cta: "Visit",
    stat: "STT⇄TTS",
    statLabel: "streaming in real time",
    status: "Closed beta",
    hue: "cyan",
  },
  {
    id: "radar",
    name: "Radar",
    kind: "Web security workbench",
    blurb:
      "A local-first desktop workbench for authorized web security testing. Capture HTTP/S and WebSocket traffic, replay and mutate requests, write findings from recorded evidence, or hand a scoped goal to an AI operator that uses the same tools you do.",
    stack: ["TypeScript", "Electron", "Proxy", "AI operator"],
    href: "https://github.com/hairetsu/Radar",
    cta: "GitHub",
    stat: "12 views",
    statLabel: "one evidence store",
    status: "Open source",
    hue: "pink",
  },
  {
    id: "decipher",
    name: "Decipher",
    kind: "ML fraud detection",
    blurb:
      "Fraud and spam protection for high-traffic applications. Custom ML models score requests in real time, millions of them a day, with latency low enough that users never notice the check.",
    stack: ["Python", "Elixir", "Next.js", "MySQL"],
    href: "https://decipher.hairetsu.com",
    cta: "Visit",
    stat: "Millions",
    statLabel: "of requests scored daily",
    status: "In development",
    hue: "acid",
  },
  {
    id: "nott3",
    name: "NOT T3 Chat",
    kind: "Open source AI chat",
    blurb:
      "An AI chat app built for the T3 Chat cloneathon. Multiple providers, conversation branching, retry logic, and type-safe data access on Next.js 15.",
    stack: ["Next.js 15", "TypeScript", "Prisma"],
    href: "https://github.com/hairetsu/NOT-T3-Chat",
    cta: "GitHub",
    stat: "19★",
    statLabel: "cloneathon entry",
    status: "Open source",
    hue: "cyan",
  },
  {
    id: "danielle",
    name: "Danielle Guelbart",
    kind: "E-commerce for an artist",
    blurb:
      "A storefront for a New York illustrator and photographer. Stripe checkout, print-on-demand fulfilment and live inventory, so the art sells without anyone packing a box.",
    stack: ["Next.js", "Stripe", "Printify", "Convex"],
    href: "https://www.danielleguelbart.com",
    cta: "Visit",
    stat: "NYC",
    statLabel: "prints, shipped on demand",
    hue: "pink",
  },
];

export type Quest = {
  name: string;
  what: string;
  lang: string;
  href: string;
  internal?: boolean;
  secondaryHref?: string;
  secondaryLabel?: string;
};

export const QUESTS: Quest[] = [
  {
    name: "Dorifto Online",
    what: "Playable 3D mountain-pass drift game right in the browser — solo tour across 4 stages or live 1v1 multiplayer battles.",
    lang: "Three.js / Convex",
    href: "/dorifto",
    internal: true,
    secondaryHref: "/dorifto?lobby",
    secondaryLabel: "Join lobby",
  },
  {
    name: "OpenVibez",
    what: "Local-first desktop AI coding assistant. Talks straight to your providers, keeps secrets in the OS keychain.",
    lang: "TypeScript",
    href: "https://github.com/hairetsu/OpenVibez",
  },
  {
    name: "GlobePlot",
    what: "Interactive 3D globe component for React and Next.js. Install with npx globeplot add.",
    lang: "TypeScript",
    href: "https://hairetsu.github.io/globeplot/",
  },
  {
    name: "fscope",
    what: "Terminal dashboard for CPU, GPU, network and processes. htop and nvidia-smi in one screen.",
    lang: "Python",
    href: "https://github.com/hairetsu/fscope",
  },
  {
    name: "Vocals SDKs",
    what: "Client libraries for Vocals.dev, published to PyPI and npm.",
    lang: "Python / TS",
    href: "https://docs.vocals.dev",
  },
  {
    name: "Hairetsu OS",
    what: "The previous version of this site: a working desktop OS in the browser. It still boots.",
    lang: "React",
    href: "/os",
    internal: true,
  },
];

export const STACK: { title: string; jp: string; items: string[] }[] = [
  {
    title: "Languages",
    jp: "言語",
    items: ["TypeScript", "C++", "Python", "Go", "Elixir", "JavaScript", "GLSL"],
  },
  {
    title: "Games & 3D",
    jp: "三次元",
    items: ["Unreal Engine 5", "Three.js", "WebGL", "Multiplayer netcode", "Metal / DX12", "Web Audio"],
  },
  {
    title: "Web & Apps",
    jp: "基盤",
    items: ["Next.js", "React", "Node.js", "Electron", "Convex"],
  },
  {
    title: "ML / AI",
    jp: "機械学習",
    items: ["PyTorch", "TensorFlow", "NLP", "Computer vision", "RAG + vector search", "Voice: STT / TTS"],
  },
  {
    title: "Infrastructure",
    jp: "基盤構築",
    items: ["AWS", "Cloudflare", "Docker", "Kubernetes", "Postgres", "MySQL", "Redis", "ClickHouse", "Kafka", "Linux"],
  },
  {
    title: "Security",
    jp: "セキュリティ",
    items: ["API security", "Penetration testing", "Fraud detection", "Auth systems", "Encryption"],
  },
];

export const MARQUEE = [
  "Unreal Engine 5", "C++", "TypeScript", "Python", "Go", "Elixir", "Three.js",
  "Next.js", "Convex", "PyTorch", "ClickHouse", "Redis", "Postgres",
  "Cloudflare", "Electron", "GLSL", "Kafka", "Kubernetes",
];

export const LINKS = {
  email: "hairetsu@hairetsu.com",
  github: "https://github.com/hairetsu",
  linkedin: "https://www.linkedin.com/in/hairetsu/",
  x: "https://x.com/hairetsu",
};

export const SECTIONS = [
  { id: "top", label: "Boot", n: "00" },
  { id: "origin", label: "Origin", n: "01" },
  { id: "stack", label: "Stack", n: "02" },
  { id: "work", label: "Work", n: "03" },
  { id: "quests", label: "Side quests", n: "04" },
  { id: "signal", label: "Signal", n: "05" },
];
