import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";

const barlow = Barlow({
  variable: "--font-dorifto",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
  style: ["normal", "italic"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-dorifto-condensed",
  subsets: ["latin"],
  weight: ["700", "800"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "DORIFTO — 3D Drift & 1v1 Multiplayer Lobby | hairetsu.com",
  description:
    "Carve Japanese mountain passes in a 120 Hz WebGL drift game, or jump into the live 1v1 multiplayer battle lobby right in the browser.",
  openGraph: {
    title: "DORIFTO Online — Play in Browser | hairetsu.com",
    description:
      "3D WebGL mountain-pass drifting with 4 Japanese stages, 5 cars, and live 1v1 multiplayer ghost battles.",
    url: "https://hairetsu.com/dorifto",
    type: "website",
  },
};

export default function DoriftoLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className={`${barlow.variable} ${barlowCondensed.variable}`}>
      {children}
    </div>
  );
}
