import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Wedding Desk",
  description: "Plan every wedding event in one place.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="bg-page text-main antialiased">{children}</body>
    </html>
  );
}
