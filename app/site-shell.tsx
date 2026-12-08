"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useClinic } from "./clinic-context";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/screen/", label: "Screen" },
  { href: "/queue/", label: "Priority Queue" },
  { href: "/proof/", label: "CNN Proof" },
] as const;

function normalizePath(path: string): string {
  if (!path || path === "/") return "/";
  return path.endsWith("/") ? path : `${path}/`;
}

export function ToastBanner() {
  const { toast, dismissToast } = useClinic();
  if (!toast) return null;

  return (
    <div className="toast" role="status">
      <span>{toast.message}</span>
      <button
        className="icon-button"
        type="button"
        aria-label="Dismiss notification"
        onClick={dismissToast}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const currentPath = normalizePath(pathname ?? "/");
  const { data } = useClinic();
  const waitingCount = data.queue.filter((p) => p.reviewStatus === "Awaiting review").length;

  return (
    <div className="application" id="top">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header">
        <div className="shell header-inner">
          <Link className="brand" href="/">
            RetinaGuard
          </Link>

          <nav className="nav-links" aria-label="Primary navigation">
            {navItems.map(({ href, label }) => {
              const active = currentPath === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className="nav-link"
                  aria-current={active ? "page" : undefined}
                >
                  <span>{label}</span>
                  {href === "/queue/" && (
                    <span className="tab-count" aria-label={`${waitingCount} awaiting review`}>
                      {waitingCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="shell clinic-content" id="main-content" tabIndex={-1}>
        {children}
      </main>

      <footer className="site-footer">
        <p className="shell">
          RetinaGuard AI Prototype — On-device MobileNetV2 triage demo trained on APTOS 2019 data.
          Not a clinical device; final diagnosis remains with an ophthalmologist.
        </p>
      </footer>

      <ToastBanner />
    </div>
  );
}
