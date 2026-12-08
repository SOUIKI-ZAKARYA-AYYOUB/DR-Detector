import type { Metadata } from "next";
import "./globals.css";
import { ClinicProvider } from "./clinic-context";
import SiteShell from "./site-shell";

export const metadata: Metadata = {
  title: "RetinaGuard | AI-Assisted Diabetic Retinopathy Screening",
  description:
    "Point-of-care diabetic retinopathy screening prototype: upload retinal images (JPG, PNG, or DICOM), inspect simulated CNN risk probability, and rank patients in a specialist priority queue.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ClinicProvider>
          <SiteShell>{children}</SiteShell>
        </ClinicProvider>
      </body>
    </html>
  );
}
