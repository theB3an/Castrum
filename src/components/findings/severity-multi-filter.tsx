"use client";

import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  FINDING_SEVERITIES,
  formatFindingLabel,
  severityStyle,
} from "@/lib/finding-meta";
import { cn } from "@/lib/utils";

/**
 * Multi-select severity filter.
 * Empty set = all severities (no filter).
 */
export function SeverityMultiFilter({
  selected,
  onChange,
}: {
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  const allSelected =
    selected.size === 0 || selected.size === FINDING_SEVERITIES.length;

  const label = allSelected
    ? "All severities"
    : selected.size === 1
      ? formatFindingLabel([...selected][0])
      : `${selected.size} severities`;

  function isChecked(sev: string): boolean {
    return selected.size === 0 || selected.has(sev);
  }

  function toggle(sev: string) {
    // Start from full set when currently "all"
    const base =
      selected.size === 0
        ? new Set<string>(FINDING_SEVERITIES)
        : new Set(selected);

    if (base.has(sev)) base.delete(sev);
    else base.add(sev);

    // Full set collapses back to empty (= all)
    if (base.size === FINDING_SEVERITIES.length) {
      onChange(new Set());
      return;
    }
    onChange(base);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md border border-input bg-fort-800 px-3 text-sm",
            "hover:border-brass/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/40",
            !allSelected && "border-brass/40 bg-brass/10 text-brass"
          )}
          aria-label="Filter by severity"
        >
          <span className="truncate max-w-[9rem]">{label}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[11.5rem]">
        <DropdownMenuLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-normal">
          Severity (multi)
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={allSelected}
          onCheckedChange={() => onChange(new Set())}
          onSelect={(e) => e.preventDefault()}
        >
          All severities
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {FINDING_SEVERITIES.map((sev) => {
          const style = severityStyle(sev);
          return (
            <DropdownMenuCheckboxItem
              key={sev}
              checked={isChecked(sev)}
              onCheckedChange={() => toggle(sev)}
              onSelect={(e) => e.preventDefault()}
              className="capitalize"
            >
              <span className={cn("h-2 w-2 rounded-full shrink-0", style.dot)} />
              {formatFindingLabel(sev)}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
