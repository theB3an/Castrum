"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, Trash2, X } from "lucide-react";
import {
  HostsTable,
  type HostListItem,
  type HostSortDir,
  type HostSortKey,
} from "@/components/hosts/hosts-table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { deleteHosts } from "@/lib/actions/hosts";
import { HOST_STATUSES, formatStatusLabel } from "@/lib/host-meta";
import { cn } from "@/lib/utils";
import { selectClassName } from "@/components/hosts/host-form-fields";

type Props = {
  projectId: string;
  hosts: HostListItem[];
};

function compareIp(a: string, b: string): number {
  const pa = a.split(".").map((p) => Number(p));
  const pb = b.split(".").map((p) => Number(p));
  const aV4 = pa.length === 4 && pa.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
  const bV4 = pb.length === 4 && pb.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
  if (aV4 && bV4) {
    for (let i = 0; i < 4; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
    return 0;
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function hostMatchesQuery(host: HostListItem, q: string): boolean {
  if (!q) return true;
  const hay = [
    host.ip,
    host.hostname ?? "",
    host.os ?? "",
    host.status,
    ...host.tags,
    ...host.services.map(
      (s) => `${s.port}/${s.protocol} ${s.serviceName ?? ""}`
    ),
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function compareHosts(
  a: HostListItem,
  b: HostListItem,
  key: HostSortKey,
  dir: HostSortDir
): number {
  let cmp = 0;
  switch (key) {
    case "ip":
      cmp = compareIp(a.ip, b.ip);
      break;
    case "hostname":
      cmp = (a.hostname ?? "").localeCompare(b.hostname ?? "", undefined, {
        sensitivity: "base",
      });
      break;
    case "os":
      cmp = (a.os ?? "").localeCompare(b.os ?? "", undefined, {
        sensitivity: "base",
      });
      break;
    case "status":
      cmp = a.status.localeCompare(b.status);
      break;
    case "services":
      cmp = a._count.services - b._count.services;
      break;
    case "findings":
      cmp = a._count.findings - b._count.findings;
      break;
    case "updated":
      cmp =
        new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      break;
  }
  return dir === "asc" ? cmp : -cmp;
}

export function HostsList({ projectId, hosts }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [hideNoServices, setHideNoServices] = useState(false);
  const [sortKey, setSortKey] = useState<HostSortKey>("ip");
  const [sortDir, setSortDir] = useState<HostSortDir>("asc");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const h of hosts) for (const t of h.tags) set.add(t);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [hosts]);

  const statusesInData = useMemo(() => {
    const set = new Set<string>(HOST_STATUSES);
    for (const h of hosts) set.add(h.status);
    return Array.from(set);
  }, [hosts]);

  const hostsWithoutServices = useMemo(
    () => hosts.filter((h) => h._count.services === 0).length,
    [hosts]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hosts
      .filter((h) => hostMatchesQuery(h, q))
      .filter((h) => statusFilter === "all" || h.status === statusFilter)
      .filter((h) => tagFilter === "all" || h.tags.includes(tagFilter))
      .filter((h) => !hideNoServices || h._count.services > 0)
      .sort((a, b) => compareHosts(a, b, sortKey, sortDir));
  }, [
    hosts,
    query,
    statusFilter,
    tagFilter,
    hideNoServices,
    sortKey,
    sortDir,
  ]);

  // Drop selections no longer in the filtered set
  useEffect(() => {
    const visible = new Set(filtered.map((h) => h.id));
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
    tagFilter !== "all",
    hideNoServices,
  ].filter(Boolean).length;

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((h) => selected.has(h.id));
  const someVisibleSelected = filtered.some((h) => selected.has(h.id));

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setTagFilter("all");
    setHideNoServices(false);
  }

  function toggleSort(key: HostSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      // sensibile defaults: counts/dates newest/highest first
      setSortDir(
        key === "updated" || key === "services" || key === "findings"
          ? "desc"
          : "asc"
      );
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
        for (const h of filtered) next.delete(h.id);
        return next;
      }
      const next = new Set(prev);
      for (const h of filtered) next.add(h.id);
      return next;
    });
  }

  function handleBulkDelete() {
    if (selected.size === 0 || pending) return;
    const count = selected.size;
    const ok = window.confirm(
      count === 1
        ? "Delete the selected host and its services? This cannot be undone."
        : `Delete ${count} selected hosts and their services? This cannot be undone.`
    );
    if (!ok) return;

    const ids = [...selected];
    setDeleteError(null);
    startTransition(async () => {
      const result = await deleteHosts(projectId, ids);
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
      {/* Toolbar */}
      <div className="rounded-lg border border-border bg-card/60 p-3 space-y-3">
        <div className="flex flex-col lg:flex-row gap-2 lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search IP, hostname, OS, tags, services…"
              className="pl-8 h-9"
              aria-label="Search hosts"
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
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={cn(selectClassName, "h-9 w-auto min-w-[8.5rem]")}
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              {statusesInData.map((s) => (
                <option key={s} value={s}>
                  {formatStatusLabel(s)}
                </option>
              ))}
            </select>

            {allTags.length > 0 && (
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className={cn(selectClassName, "h-9 w-auto min-w-[7.5rem]")}
                aria-label="Filter by tag"
              >
                <option value="all">All tags</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <label
              className={cn(
                "inline-flex items-center gap-2 h-9 px-2.5 rounded-md border border-border bg-fort-800 text-sm cursor-pointer select-none transition-colors",
                "hover:border-brass/40",
                hideNoServices && "border-brass/40 bg-brass/10 text-brass"
              )}
            >
              <input
                type="checkbox"
                checked={hideNoServices}
                onChange={(e) => setHideNoServices(e.target.checked)}
                className="h-3.5 w-3.5 rounded-sm border-border accent-[hsl(var(--primary))]"
              />
              <span className="whitespace-nowrap">
                Hide no services
                {hostsWithoutServices > 0 && (
                  <span className="text-muted-foreground font-mono text-xs ml-1">
                    ({hostsWithoutServices})
                  </span>
                )}
              </span>
            </label>

            {activeFilterCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 gap-1.5 text-muted-foreground"
                onClick={clearFilters}
              >
                <X className="h-3.5 w-3.5" />
                Clear
                <Badge variant="secondary" className="ml-0.5 px-1.5 py-0 text-[10px]">
                  {activeFilterCount}
                </Badge>
              </Button>
            )}
          </div>
        </div>

        {/* Active filter chips + count + bulk actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono">
              Showing{" "}
              <span className="text-foreground tabular-nums">
                {filtered.length}
              </span>
              {filtered.length !== hosts.length && (
                <>
                  {" "}
                  of{" "}
                  <span className="text-foreground tabular-nums">
                    {hosts.length}
                  </span>
                </>
              )}
            </span>
            {statusFilter !== "all" && (
              <FilterChip
                label={`status: ${formatStatusLabel(statusFilter)}`}
                onClear={() => setStatusFilter("all")}
              />
            )}
            {tagFilter !== "all" && (
              <FilterChip
                label={`tag: ${tagFilter}`}
                onClear={() => setTagFilter("all")}
              />
            )}
            {query.trim() && (
              <FilterChip
                label={`search: “${query.trim()}”`}
                onClear={() => setQuery("")}
              />
            )}
            {hideNoServices && (
              <FilterChip
                label="hide hosts with no services"
                onClear={() => setHideNoServices(false)}
              />
            )}
          </div>

          {selected.size > 0 && (
            <div className="flex items-center gap-2">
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
            </div>
          )}
        </div>
        {deleteError && (
          <p className="text-xs text-destructive">{deleteError}</p>
        )}
      </div>

      <HostsTable
        projectId={projectId}
        hosts={filtered}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={toggleSort}
        emptyMessage={
          hosts.length > 0
            ? "No hosts match the current filters"
            : "No hosts"
        }
        onClearFilters={
          activeFilterCount > 0 && filtered.length === 0
            ? clearFilters
            : undefined
        }
        selectedIds={selected}
        onToggleOne={toggleOne}
        onToggleAllVisible={toggleAllVisible}
        allVisibleSelected={allVisibleSelected}
        someVisibleSelected={someVisibleSelected}
      />
    </div>
  );
}

function FilterChip({
  label,
  onClear,
}: {
  label: string;
  onClear: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClear}
      className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/50 px-2 py-0.5 transition-colors hover:border-brass/40"
      title="Clear this filter"
    >
      {label}
      <X className="h-3 w-3 opacity-60" />
    </button>
  );
}

