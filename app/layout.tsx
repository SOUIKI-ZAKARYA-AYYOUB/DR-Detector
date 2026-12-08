import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RetinaGuard | Screening Demo",
  description: "Watch four simulated screening cases with real fundus photographs from the RetinaGuard AI and Ethics Workshop.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
