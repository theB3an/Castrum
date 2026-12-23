"use client";

import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bug,
  Network,
  Server,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HostStatusPicker } from "@/components/hosts/host-status-picker";
import { cn, formatRelative } from "@/lib/utils";

export type HostSortKey =
  | "ip"
  | "hostname"
  | "os"
  | "status"
  | "services"
  | "findings"
  | "updated";

export type HostSortDir = "asc" | "desc";

export type HostListItem = {
  id: string;
  ip: string;
  hostname: string | null;
  os: string | null;
  status: string;
  tags: string[];
  updatedAt: Date | string;
  _count: {
    services: number;
    findings: number;
  };
  services: {
    id: string;
    port: number;
    protocol: string;
    serviceName: string | null;
  }[];
};

function SortIcon({
  active,
  dir,
}: {
  active: boolean;
  dir: HostSortDir;
}) {
  if (!active) {
    return <ArrowUpDown className="h-3 w-3 opacity-40" />;
  }
  return dir === "asc" ? (
    <ArrowUp className="h-3 w-3 text-brass" />
  ) : (
    <ArrowDown className="h-3 w-3 text-brass" />
  );
}

type Props = {
  projectId: string;
  hosts: HostListItem[];
  sortKey?: HostSortKey;
  sortDir?: HostSortDir;
  onSort?: (key: HostSortKey) => void;
  emptyMessage?: string;
  onClearFilters?: () => void;
  selectedIds?: Set<string>;
  onToggleOne?: (id: string) => void;
  onToggleAllVisible?: () => void;
  allVisibleSelected?: boolean;
  someVisibleSelected?: boolean;
};

function SortableTh({
  label,
  column,
  sortKey,
  sortDir,
  onSort,
  className,
  align = "left",
}: {
  label: string;
  column: HostSortKey;
  sortKey?: HostSortKey;
  sortDir?: HostSortDir;
  onSort?: (key: HostSortKey) => void;
  className?: string;
  align?: "left" | "right";
}) {
  const active = sortKey === column;
  const sortable = Boolean(onSort);

  if (!sortable) {
    return (
      <th
        className={cn(
          "px-4 py-3 font-medium",
          align === "right" && "text-right",
          className
        )}
      >
        {label}
      </th>
    );
  }

  return (
    <th
      className={cn(
        "px-4 py-3 font-medium",
        align === "right" && "text-right",
        className
      )}
      aria-sort={
        active ? (sortDir === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        onClick={() => onSort?.(column)}
        className={cn(
          "inline-flex items-center gap-1.5 transition-colors hover:text-brass",
          align === "right" && "flex-row-reverse",
          active && "text-brass"
        )}
      >
        {label}
        <SortIcon active={active} dir={sortDir ?? "asc"} />
      </button>
    </th>
  );
}

export function HostsTable({
  projectId,
  hosts,
  sortKey,
  sortDir,
  onSort,
  emptyMessage = "No hosts",
  onClearFilters,
  selectedIds,
  onToggleOne,
  onToggleAllVisible,
  allVisibleSelected = false,
  someVisibleSelected = false,
}: Props) {
  const selectable = Boolean(onToggleOne && onToggleAllVisible && selectedIds);

  return (
    <div className="rounded-lg border border-border bg-card/60 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/80 bg-secondary/40 text-left text-xs font-mono uppercase tracking-wider text-muted-foreground">
              {selectable && (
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
                    onChange={onToggleAllVisible}
                    disabled={hosts.length === 0}
                    aria-label="Select all visible hosts"
                  />
                </th>
              )}
              <SortableTh
                label="Host"
                column="ip"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
              />
              <SortableTh
                label="OS"
                column="os"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                className="hidden sm:table-cell"
              />
              <SortableTh
                label="Status"
                column="status"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
              />
              <th className="px-4 py-3 font-medium hidden md:table-cell">
                Services
              </th>
              <SortableTh
                label="Services #"
                column="services"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                align="right"
                className="hidden lg:table-cell"
              />
              <SortableTh
                label="Findings"
                column="findings"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                align="right"
              />
              <SortableTh
                label="Updated"
                column="updated"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                align="right"
                className="hidden xl:table-cell"
              />
            </tr>
          </thead>
          <tbody>
            {hosts.map((host) => {
              const isSelected = selectedIds?.has(host.id) ?? false;
              return (
                <tr
                  key={host.id}
                  className={cn(
                    "border-b border-border/50 last:border-0 hover:bg-secondary/25 transition-colors",
                    isSelected && "bg-brass/5"
                  )}
                >
                  {selectable && (
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded-sm border-border accent-[hsl(var(--primary))]"
                        checked={isSelected}
                        onChange={() => onToggleOne?.(host.id)}
                        aria-label={`Select ${host.ip}`}
                      />
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <Link
                      href={`/projects/${projectId}/hosts/${host.id}`}
                      className="group flex items-start gap-3 min-w-0"
                    >
                      <span className="min-w-0">
                        <span className="font-mono text-foreground group-hover:text-brass transition-colors block truncate">
                          {host.ip}
                        </span>
                        {host.hostname && (
                          <span className="text-xs text-muted-foreground truncate block">
                            {host.hostname}
                          </span>
                        )}
                        {host.tags.length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {host.tags.slice(0, 4).map((tag) => (
                              <Badge
                                key={tag}
                                variant="outline"
                                className="font-normal text-[10px] px-1.5 py-0"
                              >
                                {tag}
                              </Badge>
                            ))}
                            {host.tags.length > 4 && (
                              <span className="text-[10px] text-muted-foreground">
                                +{host.tags.length - 4}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell max-w-[10rem] truncate">
                    {host.os || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <HostStatusPicker
                      projectId={projectId}
                      hostId={host.id}
                      status={host.status}
                      size="sm"
                    />
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    {host.services.length === 0 ? (
                      <span className="text-muted-foreground text-xs">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {host.services.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center rounded-sm border border-border/70 bg-fort-800 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                            title={s.serviceName ?? undefined}
                          >
                            {s.port}/{s.protocol}
                            {s.serviceName ? ` ${s.serviceName}` : ""}
                          </span>
                        ))}
                        {host._count.services > host.services.length && (
                          <span className="text-[10px] text-muted-foreground self-center">
                            +{host._count.services - host.services.length}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right hidden lg:table-cell">
                    <span
                      className="inline-flex items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums"
                      title="Service count"
                    >
                      <Network className="h-3 w-3" />
                      {host._count.services}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className="inline-flex items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums"
                      title="Finding count"
                    >
                      <Bug className="h-3 w-3" />
                      {host._count.findings}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground font-mono hidden xl:table-cell">
                    {formatRelative(host.updatedAt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hosts.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground px-4">
          <Server className="h-8 w-8 mb-2 opacity-40" />
          <p className="text-sm">{emptyMessage}</p>
          {onClearFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={onClearFilters}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
