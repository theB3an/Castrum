/** Finding severity + validation status vocab */

export const FINDING_SEVERITIES = [
  "critical",
  "high",
  "medium",
  "low",
  "info",
] as const;

export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const FINDING_STATUSES = [
  "unverified",
  "confirmed",
  "false_positive",
  "remediated",
] as const;

export type FindingStatus = (typeof FINDING_STATUSES)[number];

export const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

export const SEVERITY_STYLES: Record<
  FindingSeverity,
  { badge: string; dot: string }
> = {
  critical: {
    badge: "border-rose-500/50 bg-rose-500/15 text-rose-300",
    dot: "bg-rose-400",
  },
  high: {
    badge: "border-orange-500/50 bg-orange-500/15 text-orange-300",
    dot: "bg-orange-400",
  },
  medium: {
    badge: "border-amber-500/50 bg-amber-500/15 text-amber-300",
    dot: "bg-amber-400",
  },
  low: {
    badge: "border-sky-500/50 bg-sky-500/15 text-sky-300",
    dot: "bg-sky-400",
  },
  info: {
    badge: "border-slate-500/40 bg-slate-500/15 text-slate-300",
    dot: "bg-slate-400",
  },
};

export const STATUS_STYLES: Record<
  FindingStatus,
  { badge: string }
> = {
  unverified: {
    badge: "border-border bg-secondary text-muted-foreground",
  },
  confirmed: {
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  remediated: { badge: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
  false_positive: {
    badge: "border-slate-500/40 bg-slate-500/10 text-slate-400",
  },
};

export function severityStyle(severity: string) {
  if (severity in SEVERITY_STYLES) {
    return SEVERITY_STYLES[severity as FindingSeverity];
  }
  return SEVERITY_STYLES.info;
}

export function statusStyle(status: string) {
  if (status in STATUS_STYLES) {
    return STATUS_STYLES[status as FindingStatus];
  }
  return STATUS_STYLES.unverified;
}

export function formatFindingLabel(value: string): string {
  return value.replace(/_/g, " ");
}

export function parseReferences(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function statusCounts(rows: { status: string }[]) {
  const counts = new Map<string, number>();
  for (const { status } of rows) counts.set(status, (counts.get(status) ?? 0) + 1);
  return FINDING_STATUSES.filter(s => counts.has(s)).map(status => ({
    status, count: counts.get(status)!,
  }));
}
