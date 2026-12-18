"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { updateOccurrence } from "@/lib/actions/findings";
import {
  FINDING_STATUSES,
  formatFindingLabel,
  statusStyle,
} from "@/lib/finding-meta";
import { cn } from "@/lib/utils";

export function FindingStatusPicker({
  projectId,
  findingId,
  hostId,
  status,
  size = "default",
  className,
}: {
  projectId: string;
  findingId: string;
  hostId: string;
  status: string;
  size?: "default" | "sm";
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [display, setDisplay] = useState(status);

  useEffect(() => {
    setDisplay(status);
  }, [status]);

  const style = statusStyle(display);

  function selectStatus(next: string) {
    if (next === display || pending) return;
    const previous = display;
    setError(null);
    setDisplay(next);
    startTransition(async () => {
      const result = await updateOccurrence(projectId, findingId, hostId, { status: next });
      if (!result.success) {
        setError(result.error ?? "Failed to update");
        setDisplay(previous);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className={cn("inline-flex items-center gap-1.5", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={pending}>
          <button
            type="button"
            title="Change status for this host"
            className={cn(
              "group inline-flex items-center outline-hidden",
              "focus-visible:ring-2 focus-visible:ring-brass/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "disabled:opacity-60"
            )}
          >
            <Badge
              variant="secondary"
              className={cn(
                "capitalize font-normal cursor-pointer transition-all",
                "hover:border-brass/40 group-hover:shadow-brass-sm",
                style.badge,
                size === "sm" && "text-[11px] px-1.5 py-0",
                pending && "opacity-80"
              )}
            >
              {pending && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
              {formatFindingLabel(display)}
              <ChevronDown className="h-3 w-3 ml-0.5 opacity-60" />
            </Badge>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[11rem]">
          <DropdownMenuLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-normal">
            Validation status
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {FINDING_STATUSES.map((option) => {
            const selected = option === display;
            return (
              <DropdownMenuItem
                key={option}
                onSelect={() => selectStatus(option)}
                className={cn(
                  "capitalize cursor-pointer",
                  selected && "text-brass"
                )}
              >
                <Check
                  className={cn(
                    "h-3.5 w-3.5",
                    selected ? "opacity-100 text-brass" : "opacity-0"
                  )}
                />
                {formatFindingLabel(option)}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <span className="text-[10px] text-destructive max-w-[8rem] truncate">
          {error}
        </span>
      )}
    </div>
  );
}
