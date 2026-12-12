import type { Metadata } from "next";
import { Big_Shoulders_Display, Dela_Gothic_One, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/Settings/ThemeProvider";
import { Analytics } from "@vercel/analytics/next";
import Script from "next/script";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const display = Big_Shoulders_Display({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
});

const jp = Dela_Gothic_One({
  variable: "--font-jp",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://hairetsu.com"),
  title: "Thomas Whidden (hairetsu) — ML Engineer, Full-Stack Developer, Security",
  description:
    "Thomas Whidden builds ML products, games, high-traffic systems and security tools. 20+ years from web security to AI. The Lost Galaxy, Dorifto Online, Notate, Apex Ads, Hiring.fm, Vocals.dev, Radar.",
  openGraph: {
    title: "Thomas Whidden — hairetsu 配列",
    description:
      "I break things until they work. ML engineer, full-stack developer and security researcher in Washington, DC.",
    url: "https://hairetsu.com",
    type: "website",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#04050a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script
          defer
          src="https://track.hairetsu.com/analytics.js"
          data-website-id="b0f5f270-3244-4000-8000-000000000000"
          strategy="afterInteractive"
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${jp.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children} <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
