"use client";

import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

export type HostPickerItem = {
  id: string;
  ip: string;
  hostname: string | null;
  color?: string | null;
};

export function HostLinkPicker({
  hosts,
  defaultSelected = [],
  disabled,
  name = "hostIds",
}: {
  hosts: HostPickerItem[];
  defaultSelected?: string[];
  disabled?: boolean;
  name?: string;
}) {
  if (hosts.length === 0) {
    return (
      <div className="grid gap-2">
        <Label>Linked hosts</Label>
        <p className="text-xs text-muted-foreground rounded-md border border-dashed border-border px-3 py-2">
          No hosts in this project yet. Create hosts first to link them.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <Label>Linked hosts</Label>
      <div className="max-h-40 overflow-y-auto rounded-md border border-border bg-fort-800/60 p-2 space-y-1">
        {hosts.map((host) => {
          const label = host.hostname
            ? `${host.ip} · ${host.hostname}`
            : host.ip;
          return (
            <label
              key={host.id}
              className={cn(
                "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm cursor-pointer",
                "hover:bg-secondary/60 transition-colors"
              )}
            >
              <input
                type="checkbox"
                name={name}
                value={host.id}
                defaultChecked={defaultSelected.includes(host.id)}
                disabled={disabled}
                className="h-3.5 w-3.5 rounded-sm border-border accent-[hsl(var(--primary))]"
              />
              <span className="font-mono text-xs truncate">{label}</span>
            </label>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Optional — link this finding to one or more hosts.
      </p>
    </div>
  );
}
