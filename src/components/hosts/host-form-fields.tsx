"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HOST_STATUSES, formatTags } from "@/lib/host-meta";

export const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-fort-800 px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brass/40 focus-visible:border-brass/50 disabled:cursor-not-allowed disabled:opacity-50";

export type HostFormValues = {
  ip?: string;
  hostname?: string | null;
  os?: string | null;
  status?: string;
  tags?: string[];
  notes?: string | null;
};

export function HostCoreFields({
  values,
  fieldErrors,
  pending,
  idPrefix = "",
}: {
  values?: HostFormValues;
  fieldErrors?: Record<string, string[]>;
  pending?: boolean;
  idPrefix?: string;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}ip`}>IP / address</Label>
          <Input
            id={`${idPrefix}ip`}
            name="ip"
            placeholder="10.0.0.15 or target.corp"
            defaultValue={values?.ip ?? ""}
            required
            autoFocus={!values?.ip}
            disabled={pending}
            className="font-mono"
          />
          {fieldErrors?.ip && (
            <p className="text-xs text-destructive">{fieldErrors.ip[0]}</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}hostname`}>Hostname</Label>
          <Input
            id={`${idPrefix}hostname`}
            name="hostname"
            placeholder="Optional DNS name"
            defaultValue={values?.hostname ?? ""}
            disabled={pending}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}os`}>OS</Label>
          <Input
            id={`${idPrefix}os`}
            name="os"
            placeholder="e.g. Linux, Windows Server 2022"
            defaultValue={values?.os ?? ""}
            disabled={pending}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}status`}>Status</Label>
          <select
            id={`${idPrefix}status`}
            name="status"
            defaultValue={values?.status ?? "new"}
            disabled={pending}
            className={selectClassName}
          >
            {HOST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}tags`}>Tags</Label>
        <Input
          id={`${idPrefix}tags`}
          name="tags"
          placeholder="external, dc, jumpbox (comma-separated)"
          defaultValue={formatTags(values?.tags ?? [])}
          disabled={pending}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}notes`}>Notes</Label>
        <Textarea
          id={`${idPrefix}notes`}
          name="notes"
          placeholder="Optional notes about this host…"
          rows={3}
          defaultValue={values?.notes ?? ""}
          disabled={pending}
        />
      </div>
    </>
  );
}
