/** Shared host status / color vocab for UI + forms */

export const HOST_STATUSES = [
  "new",
  "in_progress",
  "done",
] as const;

export type HostStatus = (typeof HOST_STATUSES)[number];

export const HOST_COLORS = [
  "slate",
  "zinc",
  "emerald",
  "amber",
  "rose",
  "sky",
  "violet",
] as const;

export type HostColor = (typeof HOST_COLORS)[number];

export const HOST_COLOR_STYLES: Record<
  HostColor,
  { dot: string; badge: string; ring: string }
> = {
  slate: {
    dot: "bg-slate-400",
    badge: "border-slate-500/40 bg-slate-500/15 text-slate-300",
    ring: "ring-slate-400/40",
  },
  zinc: {
    dot: "bg-zinc-400",
    badge: "border-zinc-500/40 bg-zinc-500/15 text-zinc-300",
    ring: "ring-zinc-400/40",
  },
  emerald: {
    dot: "bg-emerald-400",
    badge: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    ring: "ring-emerald-400/40",
  },
  amber: {
    dot: "bg-amber-400",
    badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    ring: "ring-amber-400/40",
  },
  rose: {
    dot: "bg-rose-400",
    badge: "border-rose-500/40 bg-rose-500/15 text-rose-300",
    ring: "ring-rose-400/40",
  },
  sky: {
    dot: "bg-sky-400",
    badge: "border-sky-500/40 bg-sky-500/15 text-sky-300",
    ring: "ring-sky-400/40",
  },
  violet: {
    dot: "bg-violet-400",
    badge: "border-violet-500/40 bg-violet-500/15 text-violet-300",
    ring: "ring-violet-400/40",
  },
};

export function hostColorStyle(color: string | null | undefined) {
  if (color && color in HOST_COLOR_STYLES) {
    return HOST_COLOR_STYLES[color as HostColor];
  }
  return HOST_COLOR_STYLES.slate;
}

export const SERVICE_PROTOCOLS = ["tcp", "udp", "sctp"] as const;
export type ServiceProtocol = (typeof SERVICE_PROTOCOLS)[number];

export function isServiceProtocol(value: string): value is ServiceProtocol {
  return SERVICE_PROTOCOLS.includes(value as ServiceProtocol);
}

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 32);
}

export function formatTags(tags: string[]): string {
  return tags.join(", ");
}

export function formatStatusLabel(status: string): string {
  return status.replace(/_/g, " ");
}
