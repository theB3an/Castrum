"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Loader2,
  Merge,
  Network,
  Pencil,
  Search,
  Server,
  X,
} from "lucide-react";
import { ServiceStatusPicker } from "@/components/hosts/host-status-picker";
import { compareServiceValues, useServiceSort } from "./service-sort";
import { AnalystNotes } from "@/components/analyst-notes";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  renameServiceGroups,
  type ServiceGroup,
  type ServiceGroupKey,
} from "@/lib/actions/services";
import { cn } from "@/lib/utils";
import { selectClassName } from "@/components/hosts/host-form-fields";
import { SERVICE_PROTOCOLS, type ServiceProtocol } from "@/lib/host-meta";

type SortKey = "port" | "name" | "protocol" | "hosts";
type SortDir = "asc" | "desc";

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
  return dir === "asc" ? (
    <ArrowUp className="h-3 w-3 text-brass" />
  ) : (
    <ArrowDown className="h-3 w-3 text-brass" />
  );
}

function serviceLabel(g: ServiceGroup): string {
  if (g.serviceName) return g.serviceName;
  return "(unnamed)";
}

function groupToKey(g: ServiceGroup): ServiceGroupKey {
  return {
    port: g.port,
    protocol: g.protocol,
    serviceName: g.serviceName,
  };
}

export function ServicesList({
  projectId,
  groups,
}: {
  projectId: string;
  groups: ServiceGroup[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [protocolFilter, setProtocolFilter] = useState<"all" | ServiceProtocol>(
    "all"
  );
  const [sortKey, setSortKey] = useState<SortKey>("port");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [pending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = groups.filter((g) => {
      if (protocolFilter !== "all" && g.protocol !== protocolFilter) {
        return false;
      }
      if (!q) return true;
      const hay = [
        String(g.port),
        g.protocol,
        g.serviceName ?? "",
        ...g.products,
        ...g.hosts.map(
          (h) =>
            `${h.ip} ${h.hostname ?? ""} ${h.product ?? ""} ${h.version ?? ""}`
        ),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    list = [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "port":
          cmp = a.port - b.port;
          if (cmp === 0) cmp = a.protocol.localeCompare(b.protocol);
          if (cmp === 0)
            cmp = (a.serviceName || "").localeCompare(b.serviceName || "");
          break;
        case "name":
          cmp = serviceLabel(a).localeCompare(serviceLabel(b), undefined, {
            sensitivity: "base",
          });
          break;
        case "protocol":
          cmp = a.protocol.localeCompare(b.protocol);
          if (cmp === 0) cmp = a.port - b.port;
          break;
        case "hosts":
          cmp = a.hostCount - b.hostCount;
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [groups, query, protocolFilter, sortKey, sortDir]);

  useEffect(() => {
    const visible = new Set(filtered.map((g) => g.key));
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

  const selectedGroups = useMemo(
    () => filtered.filter((g) => selected.has(g.key)),
    [filtered, selected]
  );

  const canRenameOrCombine = selectedGroups.length > 0;
  const samePortProto =
    selectedGroups.length > 0 &&
    selectedGroups.every(
      (g) =>
        g.port === selectedGroups[0].port &&
        g.protocol === selectedGroups[0].protocol
    );
  const multiCombine =
    selectedGroups.length > 1 && samePortProto;

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((g) => selected.has(g.key));
  const someVisibleSelected = filtered.some((g) => selected.has(g.key));

  const activeFilterCount = [
    query.trim() !== "",
    protocolFilter !== "all",
  ].filter(Boolean).length;

  function clearFilters() {
    setQuery("");
    setProtocolFilter("all");
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "hosts" ? "desc" : "asc");
    }
  }

  function toggleExpand(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleOne(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        for (const g of filtered) next.delete(g.key);
        return next;
      }
      const next = new Set(prev);
      for (const g of filtered) next.add(g.key);
      return next;
    });
  }

  function openRenameDialog() {
    if (!canRenameOrCombine) return;
    if (selectedGroups.length > 1 && !samePortProto) {
      setActionError(
        "Select groups that share the same port and protocol to combine them (e.g. both 443/tcp)."
      );
      return;
    }
    setActionError(null);
    // Prefer a non-empty name as default when combining
    const preferred =
      selectedGroups.find((g) => g.serviceName)?.serviceName ??
      selectedGroups[0]?.serviceName ??
      "";
    setNewName(preferred);
    setRenameOpen(true);
  }

  function applyRename() {
    if (selectedGroups.length === 0 || pending) return;
    const keys = selectedGroups.map(groupToKey);
    setActionError(null);
    startTransition(async () => {
      const result = await renameServiceGroups(projectId, keys, newName);
      if (!result.success) {
        setActionError(result.error ?? "Failed to update");
        return;
      }
      setRenameOpen(false);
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
              placeholder="Search port, service name, product, host IP…"
              className="pl-8 h-9"
              aria-label="Search services"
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
              value={protocolFilter}
              onChange={(e) =>
                setProtocolFilter(e.target.value as "all" | ServiceProtocol)
              }
              className={cn(selectClassName, "h-9 w-auto min-w-[7rem]")}
              aria-label="Filter by protocol"
            >
              <option value="all">All protocols</option>
              {SERVICE_PROTOCOLS.map(protocol => <option key={protocol} value={protocol}>{protocol}</option>)}
            </select>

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
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setExpanded(new Set(filtered.map((g) => g.key)))}
              disabled={filtered.length === 0}
            >
              Expand all
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9"
              onClick={() => setExpanded(new Set())}
              disabled={expanded.size === 0}
            >
              Collapse
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground font-mono">
            Showing{" "}
            <span className="text-foreground tabular-nums">
              {filtered.length}
            </span>
            {filtered.length !== groups.length && (
              <>
                {" "}
                of{" "}
                <span className="text-foreground tabular-nums">
                  {groups.length}
                </span>
              </>
            )}{" "}
            service group{filtered.length === 1 ? "" : "s"}
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground font-mono">
                {selected.size} selected
              </span>
              <Button
                type="button"
                variant="brass"
                size="sm"
                className="h-8 gap-1.5"
                onClick={openRenameDialog}
                disabled={pending}
              >
                {multiCombine ? (
                  <Merge className="h-3.5 w-3.5" />
                ) : (
                  <Pencil className="h-3.5 w-3.5" />
                )}
                {multiCombine ? "Combine / rename" : "Rename"}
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
        {actionError && !renameOpen && (
          <p className="text-xs text-destructive">{actionError}</p>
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
                    aria-label="Select all visible service groups"
                  />
                </th>
                <th className="w-8 px-2 py-3" />
                {(
                  [
                    ["name", "Service", "left"],
                    ["port", "Port", "left"],
                    ["protocol", "Proto", "left"],
                    ["hosts", "Hosts", "right"],
                  ] as const
                ).map(([key, label, align]) => (
                  <th
                    key={key}
                    className={cn(
                      "px-4 py-3 font-medium",
                      align === "right" && "text-right",
                      key === "protocol" && "hidden sm:table-cell"
                    )}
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
                <th className="px-4 py-3 font-medium hidden md:table-cell">
                  Hosts
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((g) => {
                const isOpen = expanded.has(g.key);
                const isSelected = selected.has(g.key);
                return (
                  <ServiceGroupRows
                    key={g.key}
                    projectId={projectId}
                    group={g}
                    isOpen={isOpen}
                    isSelected={isSelected}
                    onToggleExpand={() => toggleExpand(g.key)}
                    onToggleSelect={() => toggleOne(g.key)}
                    onQuickRename={() => {
                      setSelected(new Set([g.key]));
                      setNewName(g.serviceName ?? "");
                      setActionError(null);
                      setRenameOpen(true);
                    }}
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground px-4">
            <Network className="h-8 w-8 mb-2 opacity-40" />
            <p className="text-sm">
              {groups.length === 0
                ? "No services"
                : "No services match the current filters"}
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

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {selectedGroups.length > 1
                ? "Combine service names"
                : "Rename service"}
            </DialogTitle>
            <DialogDescription>
              {selectedGroups.length > 1 ? (
                <>
                  Merge{" "}
                  <span className="font-mono text-foreground">
                    {selectedGroups[0]?.port}/{selectedGroups[0]?.protocol}
                  </span>{" "}
                  groups (
                  {selectedGroups
                    .map((g) => g.serviceName || "unnamed")
                    .join(", ")}
                  ) into one name. Applies to all hosts in those groups (
                  {selectedGroups.reduce((n, g) => n + g.hostCount, 0)}{" "}
                  instance
                  {selectedGroups.reduce((n, g) => n + g.hostCount, 0) === 1
                    ? ""
                    : "s"}
                  ).
                </>
              ) : (
                <>
                  Update the service name for{" "}
                  <span className="font-mono text-foreground">
                    {selectedGroups[0]?.port}/{selectedGroups[0]?.protocol}
                  </span>{" "}
                  on all{" "}
                  {selectedGroups[0]?.hostCount ?? 0} host
                  {(selectedGroups[0]?.hostCount ?? 0) === 1 ? "" : "s"}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2 py-2">
            <Label htmlFor="svc-rename">Service name</Label>
            <Input
              id="svc-rename"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. https"
              autoFocus
              disabled={pending}
            />
            <p className="text-[11px] text-muted-foreground">
              Leave blank to clear the name (shows as unnamed).
            </p>
            {actionError && (
              <p className="text-xs text-destructive">{actionError}</p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRenameOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="button" onClick={applyRename} disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {selectedGroups.length > 1 ? "Combine" : "Rename"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ServiceGroupRows({
  projectId,
  group,
  isOpen,
  isSelected,
  onToggleExpand,
  onToggleSelect,
  onQuickRename,
}: {
  projectId: string;
  group: ServiceGroup;
  isOpen: boolean;
  isSelected: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
  onQuickRename: () => void;
}) {
  const sort = useServiceSort<"ip" | "product" | "version" | "status" | "banner" | "notes">("ip");
  // The original host order provides the IP tie-breaker for equal values.
  const instances = isOpen ? [...group.hosts].sort((a, b) =>
    compareServiceValues(a[sort.key], b[sort.key], sort.ascending, sort.key === "status")
  ) : [];
  const showBanner = isOpen && group.hosts.some(host => host.banner);
  const previewHosts = group.hosts.slice(0, 6);

  return (
    <>
      <tr
        className={cn(
          "border-b border-border/50 hover:bg-secondary/25 transition-colors",
          isOpen && "bg-secondary/20",
          isSelected && "bg-brass/5"
        )}
      >
        <td className="px-3 py-3">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 rounded-sm border-border accent-[hsl(var(--primary))]"
            checked={isSelected}
            onChange={onToggleSelect}
            aria-label={`Select ${group.port}/${group.protocol} ${group.serviceName || "unnamed"}`}
          />
        </td>
        <td className="px-2 py-3 text-muted-foreground">
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-0.5 hover:text-foreground"
            aria-label={isOpen ? "Collapse" : "Expand"}
          >
            {isOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </td>
        <td className="px-4 py-3">
          <div className="min-w-0 flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={onToggleExpand}
              className="min-w-0 text-left"
            >
              <p className="font-medium truncate">
                {group.serviceName || (
                  <span className="text-muted-foreground font-normal">
                    unnamed
                  </span>
                )}
              </p>
              {group.products.length > 0 && (
                <p className="text-[11px] text-muted-foreground truncate mt-0.5 max-w-xs">
                  {group.products.slice(0, 3).join(" · ")}
                  {group.products.length > 3 &&
                    ` +${group.products.length - 3}`}
                </p>
              )}
            </button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 shrink-0 text-muted-foreground hover:text-brass"
              onClick={(e) => {
                e.stopPropagation();
                onQuickRename();
              }}
              title="Rename this service group"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
        </td>
        <td className="px-4 py-3 font-mono tabular-nums">{group.port}</td>
        <td className="px-4 py-3 hidden sm:table-cell">
          <Badge
            variant="secondary"
            className="font-mono font-normal text-[10px]"
          >
            {group.protocol}
          </Badge>
        </td>
        <td className="px-4 py-3 text-right">
          <span className="inline-flex items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums">
            <Server className="h-3 w-3" />
            {group.hostCount}
          </span>
        </td>
        <td className="px-4 py-3 hidden md:table-cell">
          <div className="flex flex-wrap gap-1 max-w-md">
            {previewHosts.map((h) => (
              <Link
                key={h.serviceId}
                href={`/projects/${projectId}/hosts/${h.hostId}`}
                className="inline-flex items-center gap-1 rounded-sm border border-border/70 bg-fort-800 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-brass hover:border-brass/40 transition-colors"
              >
                {h.ip}
              </Link>
            ))}
            {group.hostCount > previewHosts.length && (
              <span className="text-[10px] text-muted-foreground self-center">
                +{group.hostCount - previewHosts.length}
              </span>
            )}
          </div>
        </td>
      </tr>

      {isOpen && (
        <tr className="border-b border-border/50 bg-fort-900/40">
          <td colSpan={7} className="px-4 py-3">
            <div className="rounded-md border border-border/60 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-secondary/40 text-left text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                    {sort.header("ip", "Host")}
                    {sort.header("product", "Product", "hidden sm:table-cell")}
                    {sort.header("version", "Version", "hidden md:table-cell")}
                    {sort.header("status", "Status")}
                    {showBanner && sort.header("banner", "Banner")}
                    {sort.header("notes", "Notes")}
                  </tr>
                </thead>
                <tbody>
                  {instances.map((h) => (
                    <tr
                      key={h.serviceId}
                      className="border-t border-border/40 hover:bg-secondary/20"
                    >
                      <td className="px-3 py-2">
                        <Link
                          href={`/projects/${projectId}/hosts/${h.hostId}`}
                          className="inline-flex items-center gap-2 group"
                        >
                          <span className="font-mono group-hover:text-brass transition-colors">
                            {h.ip}
                          </span>
                          {h.hostname && (
                            <span className="text-muted-foreground truncate max-w-[10rem]">
                              {h.hostname}
                            </span>
                          )}
                        </Link>
                      </td>
                      <td className="px-3 py-2 hidden sm:table-cell text-muted-foreground">
                        {h.product || "—"}
                      </td>
                      <td className="px-3 py-2 hidden md:table-cell font-mono text-muted-foreground">
                        {h.version || "—"}
                      </td>
                      <td className="px-3 py-2">
                        <ServiceStatusPicker projectId={projectId} hostId={h.hostId} serviceId={h.serviceId}
                          status={h.status} label={`${h.ip} · ${group.port}/${group.protocol}`} />
                      </td>
                      {showBanner && (
                        <td className="max-w-xs truncate px-3 py-2 font-mono text-muted-foreground"
                          title={h.banner ?? undefined}>{h.banner || "—"}</td>
                      )}
                      <td className="px-3 py-2">
                        <AnalystNotes scope="Service" projectId={projectId} hostId={h.hostId}
                          serviceId={h.serviceId} notes={h.notes}
                          context={`${h.ip} · ${group.port}/${group.protocol} ${group.serviceName ?? ""}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
