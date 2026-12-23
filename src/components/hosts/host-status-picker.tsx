"use client";

import { useEffect, useState, useTransition } from "react";
import { updateServiceStatus } from "@/lib/actions/services";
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
import { updateHostStatus } from "@/lib/actions/hosts";
import { HOST_STATUSES, formatStatusLabel } from "@/lib/host-meta";
import { cn } from "@/lib/utils";

type HostStatusPickerProps = {
  projectId: string;
  hostId: string;
  status: string;
  /** Visual size of the badge trigger */
  size?: "default" | "sm";
  className?: string;
};

export function HostStatusPicker({ projectId, hostId, ...props }: HostStatusPickerProps) {
  return <StatusPicker {...props} label="Host" save={next => updateHostStatus(projectId, hostId, next)} />;
}

export function ServiceStatusPicker({ projectId, hostId, serviceId, status, label }: {
  projectId: string;
  hostId: string;
  serviceId: string;
  status: string;
  label: string;
}) {
  return <StatusPicker status={status} label={label} size="sm"
    save={next => updateServiceStatus(projectId, hostId, serviceId, next)} />;
}

function StatusPicker({ status, size = "default", className, label, save }:
  Pick<HostStatusPickerProps, "status" | "size" | "className"> & {
    label: string;
    save: (next: string) => Promise<{ success?: boolean; error?: string }>;
  }
) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [display, setDisplay] = useState(status);

  useEffect(() => {
    setDisplay(status);
  }, [status]);

  function selectStatus(next: string) {
    if (next === display || pending) return;
    const previous = display;
    setError(null);
    setDisplay(next);
    startTransition(async () => {
      const result = await save(next).catch(() => ({ success: false, error: "Could not save status. Try again." }));
      if (!result.success) {
        setError(result.error ?? "Failed to update");
        setDisplay(previous);
        return;
      }
    });
  }

  const options = HOST_STATUSES.includes(
    display as (typeof HOST_STATUSES)[number]
  )
    ? [...HOST_STATUSES]
    : [display, ...HOST_STATUSES];

  return (
    <div className={cn("inline-flex items-center gap-1.5", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={pending}>
          <button
            type="button"
            title="Change status"
            aria-label={`${label} status: ${formatStatusLabel(display)}`}
            className={cn(
              "group inline-flex items-center gap-1 rounded-md outline-hidden",
              "focus-visible:ring-2 focus-visible:ring-brass/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "disabled:opacity-60"
            )}
          >
            <Badge
              variant="secondary"
              className={cn(
                "capitalize font-normal cursor-pointer transition-all",
                "hover:border-brass/40 group-hover:shadow-brass-sm",
                "group-data-[state=open]:border-brass/50 group-data-[state=open]:shadow-brass-sm",
                size === "sm" && "text-[11px] px-1.5 py-0",
                pending && "opacity-80"
              )}
            >
              {pending ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : null}
              {formatStatusLabel(display)}
              <ChevronDown className="h-3 w-3 ml-0.5 opacity-60 group-hover:opacity-100 group-data-[state=open]:opacity-100" />
            </Badge>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[10.5rem]">
          <DropdownMenuLabel className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-normal">
            Set status
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {options.map((option) => {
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
                {formatStatusLabel(option)}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}
