import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { Footer, Header } from "@/components/SiteChrome";
import { Starfield } from "@/components/Starfield";
import "./globals.css";

// Fonts are downloaded at build time and served from this site, under the base path.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: "400",
  style: "normal",
});

export const metadata: Metadata = {
  title: "Orion Philosophy",
  description:
    "A small language model trained from scratch on philosophy and philosophy of science. Start a thought and a philosopher carries it on.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} antialiased`}>
      <body className="flex min-h-svh flex-col font-sans">
        <Starfield />
        <Header />
        <div className="relative z-10 flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
