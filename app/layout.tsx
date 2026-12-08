import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RetinaGuard | Clinical Screening Prototype",
  description: "An offline screening and specialist triage workflow for the RetinaGuard workshop.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
