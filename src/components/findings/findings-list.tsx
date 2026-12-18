"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  Search,
  Server,
  Trash2,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FindingSeverityPicker } from "@/components/findings/finding-severity-picker";
import { SeverityMultiFilter } from "@/components/findings/severity-multi-filter";
import type { HostPickerItem } from "@/components/findings/host-link-picker";
import { deleteFindings } from "@/lib/actions/findings";
import {
  FINDING_STATUSES,
  statusCounts,
  statusStyle,
  SEVERITY_ORDER,
  formatFindingLabel,
} from "@/lib/finding-meta";
import { cn, formatRelative } from "@/lib/utils";
import { selectClassName } from "@/components/hosts/host-form-fields";

export type FindingListItem = {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  cvss: number | null;
  pluginId: string | null;
  tags: string[];
  updatedAt: string;
  hosts: {
    status: string;
    host: {
      id: string;
      ip: string;
      hostname: string | null;
    };
  }[];

};

type SortKey = "title" | "severity" | "status" | "hosts" | "updated" | "cvss";
type SortDir = "asc" | "desc";

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
  return dir === "asc" ? (
    <ArrowUp className="h-3 w-3 text-brass" />
  ) : (
    <ArrowDown className="h-3 w-3 text-brass" />
  );
}

export function FindingsList({
  projectId,
  findings,
  hosts,
}: {
  projectId: string;
  findings: FindingListItem[];
  hosts: HostPickerItem[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState<Set<string>>(
    () => new Set()
  );
  const [hostFilter, setHostFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("severity");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return findings
      .filter((f) => {
        if (!q) return true;
        const hay = [
          f.title,
          f.pluginId ?? "",
          f.description ?? "",
          f.severity,
          ...f.hosts.map(h => formatFindingLabel(h.status)),
          ...f.tags,
          ...f.hosts.map((h) => `${h.host.ip} ${h.host.hostname ?? ""}`),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .filter(
        (f) =>
          severityFilter.size === 0 || severityFilter.has(f.severity)
      )
      .filter(
        (f) =>
          (hostFilter === "all" && statusFilter === "all") ||
          f.hosts.some(h => (hostFilter === "all" || h.host.id === hostFilter) &&
            (statusFilter === "all" || h.status === statusFilter))
      )
      .sort((a, b) => {
        let cmp = 0;
        switch (sortKey) {
          case "title":
            cmp = a.title.localeCompare(b.title);
            break;
          case "severity":
            cmp =
              (SEVERITY_ORDER[a.severity] ?? 99) -
              (SEVERITY_ORDER[b.severity] ?? 99);
            break;
          case "status":
            cmp = a.hosts.filter(h => h.status === "unverified").length -
              b.hosts.filter(h => h.status === "unverified").length;
            break;
          case "hosts":
            cmp = a.hosts.length - b.hosts.length;
            break;
          case "cvss":
            cmp = (a.cvss ?? -1) - (b.cvss ?? -1);
            break;
          case "updated":
            cmp =
              new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
            break;
        }
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [
    findings,
    query,
    statusFilter,
    severityFilter,
    hostFilter,
    sortKey,
    sortDir,
  ]);

  // Drop selections that are no longer visible / present
  useEffect(() => {
    const visible = new Set(filtered.map((f) => f.id));
    setSelected((prev) => {
      const next = new Set<string>();
      for (const id of prev) if (visible.has(id)) next.add(id);
      if (next.size === prev.size) {
        let same = true;
        for (const id of prev) if (!next.has(id)) same = false;
        if (same) return prev;
      }
      return next;
    });
  }, [filtered]);

  const activeFilterCount = [
    query.trim() !== "",
    statusFilter !== "all",
    severityFilter.size > 0,
    hostFilter !== "all",
  ].filter(Boolean).length;

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((f) => selected.has(f.id));
  const someVisibleSelected = filtered.some((f) => selected.has(f.id));

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setSeverityFilter(new Set());
    setHostFilter("all");
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "updated" || key === "hosts" ? "desc" : "asc");
    }
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        for (const f of filtered) next.delete(f.id);
        return next;
      }
      const next = new Set(prev);
      for (const f of filtered) next.add(f.id);
      return next;
    });
  }

  function handleBulkDelete() {
    if (selected.size === 0 || pending) return;
    const count = selected.size;
    const ok = window.confirm(
      count === 1
        ? "Delete the selected finding? This cannot be undone."
        : `Delete ${count} selected findings? This cannot be undone.`
    );
    if (!ok) return;

    const ids = [...selected];
    setDeleteError(null);
    startTransition(async () => {
      const result = await deleteFindings(projectId, ids);
      if (!result.success) {
        setDeleteError(result.error ?? "Failed to delete");
        return;
      }
      setSelected(new Set());
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border bg-card/60 p-3 space-y-3">
        <div className="flex flex-col lg:flex-row gap-2 lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, description, tags, hosts…"
              className="pl-8 h-9"
              aria-label="Search findings"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <SeverityMultiFilter
              selected={severityFilter}
              onChange={setSeverityFilter}
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={cn(selectClassName, "h-9 w-auto min-w-[9rem]")}
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              {FINDING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatFindingLabel(s)}
                </option>
              ))}
            </select>

            {hosts.length > 0 && (
              <select
                value={hostFilter}
                onChange={(e) => setHostFilter(e.target.value)}
                className={cn(selectClassName, "h-9 w-auto min-w-[9rem]")}
                aria-label="Filter by host"
              >
                <option value="all">All hosts</option>
                {hosts.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.ip}
                    {h.hostname ? ` (${h.hostname})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 min-h-8">
          <div className="text-xs text-muted-foreground font-mono">
            Showing{" "}
            <span className="text-foreground tabular-nums">
              {filtered.length}
            </span>
            {filtered.length !== findings.length && (
              <>
                {" "}
                of{" "}
                <span className="text-foreground tabular-nums">
                  {findings.length}
                </span>
              </>
            )}
            {severityFilter.size > 0 && (
              <span className="ml-2 text-brass/90">
                · {severityFilter.size} severity
                {severityFilter.size === 1 ? "" : " levels"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeFilterCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-muted-foreground"
                onClick={clearFilters}
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
                <Badge
                  variant="secondary"
                  className="ml-0.5 px-1.5 py-0 text-[10px]"
                >
                  {activeFilterCount}
                </Badge>
              </Button>
            )}
            {selected.size > 0 && (
              <>
                <span className="text-xs text-muted-foreground font-mono">
                  {selected.size} selected
                </span>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-8 gap-1.5"
                  onClick={handleBulkDelete}
                  disabled={pending}
                >
                  {pending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Delete
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8"
                  onClick={() => setSelected(new Set())}
                  disabled={pending}
                >
                  Clear selection
                </Button>
              </>
            )}
          </div>
        </div>
        {deleteError && (
          <p className="text-xs text-destructive">{deleteError}</p>
        )}
      </div>

      <div className="rounded-lg border border-border bg-card/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/80 bg-secondary/40 text-left text-xs font-mono uppercase tracking-wider text-muted-foreground">
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded-sm border-border accent-[hsl(var(--primary))]"
                    checked={allVisibleSelected}
                    ref={(el) => {
                      if (el) {
                        el.indeterminate =
                          someVisibleSelected && !allVisibleSelected;
                      }
                    }}
                    onChange={toggleAllVisible}
                    disabled={filtered.length === 0}
                    aria-label="Select all visible findings"
                  />
                </th>
                {(
                  [
                    ["title", "Finding", "left"],
                    ["severity", "Severity", "left"],
                    ["status", "Host reviews", "left"],
                    ["hosts", "Hosts", "left"],
                    ["updated", "Updated", "right"],
                  ] as const
                ).map(([key, label, align]) => (
                  <th
                    key={key}
                    className={cn(
                      "px-4 py-3 font-medium",
                      align === "right" && "text-right",
                      key === "hosts" && "hidden md:table-cell",
                      key === "updated" && "hidden lg:table-cell"
                    )}
                    aria-sort={
                      sortKey === key
                        ? sortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className={cn(
                        "inline-flex items-center gap-1.5 hover:text-brass transition-colors",
                        align === "right" && "flex-row-reverse ml-auto",
                        sortKey === key && "text-brass"
                      )}
                    >
                      {label}
                      <SortIcon active={sortKey === key} dir={sortDir} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((finding) => {
                const isSelected = selected.has(finding.id);
                return (
                  <tr
                    key={finding.id}
                    className={cn(
                      "border-b border-border/50 last:border-0 hover:bg-secondary/25 transition-colors align-top",
                      isSelected && "bg-brass/5"
                    )}
                  >
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded-sm border-border accent-[hsl(var(--primary))]"
                        checked={isSelected}
                        onChange={() => toggleOne(finding.id)}
                        aria-label={`Select ${finding.title}`}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </td>
                    <td className="px-4 py-3 min-w-[12rem] max-w-md">
                      <Link
                        href={`/projects/${projectId}/findings/${finding.id}`}
                        className="group block"
                      >
                        <p className="font-medium leading-snug group-hover:text-brass transition-colors">
                          {finding.title}
                        </p>
                        {finding.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                            {finding.description}
                          </p>
                        )}
                      </Link>
                      {finding.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {finding.tags.slice(0, 4).map((tag) => (
                            <Badge
                              key={tag}
                              variant="outline"
                              className="font-normal text-[10px] px-1.5 py-0"
                            >
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {finding.cvss != null && (
                        <p className="text-[10px] font-mono text-muted-foreground mt-1">
                          CVSS {finding.cvss.toFixed(1)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <FindingSeverityPicker
                        projectId={projectId}
                        findingId={finding.id}
                        severity={finding.severity}
                        size="sm"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/projects/${projectId}/findings/${finding.id}`}
                        className="flex flex-col items-start gap-1 text-xs text-muted-foreground">
                        {!finding.hosts.length && "No hosts"}
                        {statusCounts(finding.hosts).map(({ status, count }) => (
                          <Badge key={status} variant="outline" className={cn("whitespace-nowrap font-normal", statusStyle(status).badge)}>
                            {count} {formatFindingLabel(status)}
                          </Badge>
                        ))}
                      </Link>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      {finding.hosts.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {finding.hosts.slice(0, 3).map(({ host }) => (
                            <Link
                              key={host.id}
                              href={`/projects/${projectId}/hosts/${host.id}`}
                              className="inline-flex items-center gap-1 rounded-sm border border-border/70 bg-fort-800 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-brass hover:border-brass/40 transition-colors"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {host.ip}
                            </Link>
                          ))}
                          {finding.hosts.length > 3 && (
                            <Link className="text-xs text-brass" href={`/projects/${projectId}/findings/${finding.id}`}>
                              +{finding.hosts.length - 3} more
                            </Link>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground font-mono hidden lg:table-cell whitespace-nowrap">
                      {formatRelative(finding.updatedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground px-4">
            <Server className="h-8 w-8 mb-2 opacity-40" />
            <p className="text-sm">
              {findings.length === 0
                ? "No findings"
                : "No findings match the current filters"}
            </p>
            {activeFilterCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
