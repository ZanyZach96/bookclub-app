import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const display = localFont({
  src: [
    {
      path: "./fonts/HelveticaExtraCompressed.otf",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/HelveticaExtraCompressed.otf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-display",
  display: "swap",
  fallback: ["Arial Narrow", "Arial", "sans-serif"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "BookClub® Membership Application",
  description:
    "Apply to BookClub, the members-only investor community from Bookend Ventures. $25,000/year, billed only upon approval.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} h-full antialiased`}>
      <head>
        <meta property="og:title" content="BookClub Application" />
        <meta property="og:image" content="/og.jpg" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
