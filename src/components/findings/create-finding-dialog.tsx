"use client";

import { useEffect, useState, useActionState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createFinding, type FindingActionState } from "@/lib/actions/findings";
import {
  FINDING_SEVERITIES,
  FINDING_STATUSES,
  formatFindingLabel,
} from "@/lib/finding-meta";
import { selectClassName } from "@/components/hosts/host-form-fields";
import {
  HostLinkPicker,
  type HostPickerItem,
} from "@/components/findings/host-link-picker";

const initialState: FindingActionState = {};

export function CreateFindingDialog({
  projectId,
  hosts,
  defaultHostIds = [],
  triggerLabel = "Add finding",
  variant = "default" as const,
}: {
  projectId: string;
  hosts: HostPickerItem[];
  defaultHostIds?: string[];
  triggerLabel?: string;
  variant?: "default" | "brass" | "outline";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const boundCreate = useCallback(
    (prev: FindingActionState, formData: FormData) =>
      createFinding(projectId, prev, formData),
    [projectId]
  );

  const [state, formAction, pending] = useActionState(
    boundCreate,
    initialState
  );

  useEffect(() => {
    if (state.success) {
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm" className="gap-1.5">
          <Plus className="h-4 w-4" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form action={formAction} key={String(open)}>
          <DialogHeader>
            <DialogTitle>Add finding</DialogTitle>
            <DialogDescription>
              Record a vulnerability or issue and track it through validation.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="finding-title">Title</Label>
              <Input
                id="finding-title"
                name="title"
                placeholder="e.g. Unauthenticated admin panel"
                required
                autoFocus
                disabled={pending}
              />
              {state.fieldErrors?.title && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.title[0]}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="finding-severity">Severity</Label>
                <select
                  id="finding-severity"
                  name="severity"
                  defaultValue="medium"
                  disabled={pending}
                  className={selectClassName}
                >
                  {FINDING_SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {formatFindingLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="finding-status">Initial host status</Label>
                <select
                  id="finding-status"
                  name="status"
                  defaultValue="unverified"
                  disabled={pending}
                  className={selectClassName}
                >
                  {FINDING_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {formatFindingLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="finding-cvss">CVSS</Label>
                <Input
                  id="finding-cvss"
                  name="cvss"
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  placeholder="Optional"
                  disabled={pending}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="finding-description">Description</Label>
              <Textarea
                id="finding-description"
                name="description"
                rows={4}
                placeholder="Impact, reproduction steps, context…"
                disabled={pending}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="finding-tags">Tags</Label>
              <Input
                id="finding-tags"
                name="tags"
                placeholder="auth, external, web"
                disabled={pending}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="finding-refs">References</Label>
              <Textarea
                id="finding-refs"
                name="references"
                rows={2}
                placeholder="URLs or IDs, one per line or comma-separated"
                disabled={pending}
                className="font-mono text-xs"
              />
            </div>

            <HostLinkPicker
              hosts={hosts}
              defaultSelected={defaultHostIds}
              disabled={pending}
            />

            {state.error && (
              <p className="text-sm text-destructive">{state.fieldErrors?.references?.[0] || state.error}</p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create finding
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
