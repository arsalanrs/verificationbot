import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuestRock Verification Bot",
  description: "AI-assisted loan eligibility verification against investor guidelines.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
