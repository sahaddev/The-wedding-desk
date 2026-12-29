import type { Metadata } from "next";
import { Noto_Serif, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const notoSerif = Noto_Serif({ subsets: ["latin"], variable: "--font-noto-serif" });

export const metadata: Metadata = {
  title: "The Wedding Desk",
  description: "Plan every wedding event in one place.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-IN"
      data-scroll-behavior="smooth"
      className={`${jakarta.variable} ${notoSerif.variable} motion-safe:scroll-smooth`}
    >
      <body className="bg-page text-main font-sans antialiased">{children}</body>
    </html>
  );
}
