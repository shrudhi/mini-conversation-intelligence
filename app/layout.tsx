import type { Metadata } from "next";
import "./globals.css";

const siteUrl = "https://mini-conversation-intelligence.vercel.app";
const title = "VelaWear Care: Voice AI agent with evals | Shrudhi Satya";
const description =
  "Portfolio demo: bilingual voice Care for fashion returns/refunds, with a gated eval rubric, Performance dashboard, and Conversation review.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName: "VelaWear Care",
    type: "website",
    images: [
      {
        url: "/velawear-hero.jpg",
        width: 920,
        height: 560,
        alt: "VelaWear customers shopping multi-category fashion in store",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/velawear-hero.jpg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Manrope:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
