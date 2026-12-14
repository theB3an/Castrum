"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const tabs: { segment: string; label: string; exact?: boolean }[] = [
  { segment: "", label: "Overview", exact: true },
  { segment: "hosts", label: "Hosts" },
  { segment: "services", label: "Services" },
  { segment: "findings", label: "Findings" },
  { segment: "import", label: "Import" },
];

export function ProjectNav({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;

  return (
    <nav className="flex items-center gap-1 border-b border-border/60 px-4 lg:px-6 overflow-x-auto">
      {tabs.map((tab) => {
        const href = tab.segment ? `${base}/${tab.segment}` : base;
        const active = tab.exact
          ? pathname === base || pathname === `${base}/`
          : pathname.startsWith(href);
        return (
          <Link
            key={tab.label}
            href={href}
            className={cn(
              "relative px-3 py-2.5 text-sm transition-colors whitespace-nowrap",
              active
                ? "text-brass"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
            {active && (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brass shadow-[0_0_8px_rgba(201,162,39,0.5)]" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
