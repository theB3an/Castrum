"use client";

import { useEffect, useState, useActionState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Loader2 } from "lucide-react";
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
import { updateFinding, type FindingActionState } from "@/lib/actions/findings";
import {
  FINDING_SEVERITIES,
  formatFindingLabel,
} from "@/lib/finding-meta";
import { formatTags } from "@/lib/host-meta";
import { selectClassName } from "@/components/hosts/host-form-fields";
import {
  HostLinkPicker,
  type HostPickerItem,
} from "@/components/findings/host-link-picker";

const initialState: FindingActionState = {};

type FindingEditValues = {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  cvss: number | null;
  references: string[];
  tags: string[];
  hostIds: string[];
  updatedAt?: string | Date;
};

export function EditFindingDialog({
  projectId,
  finding,
  hosts,
}: {
  projectId: string;
  finding: FindingEditValues;
  hosts: HostPickerItem[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const boundUpdate = useCallback(
    (prev: FindingActionState, formData: FormData) => {
      // Do not resend large, unchanged report fields on a tag or host-link edit.
      if (formData.get("description") === (finding.description ?? "")) formData.delete("description");
      if (formData.get("references") === finding.references.join("\n")) formData.delete("references");
      if (formData.get("title") === finding.title) formData.delete("title");
      return updateFinding(projectId, finding.id, prev, formData);
    },
    [projectId, finding]
  );

  const [state, formAction, pending] = useActionState(
    boundUpdate,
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
        <Button variant="outline" size="sm" className="gap-1.5 h-8">
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form
          action={formAction}
          key={`${finding.id}-${finding.updatedAt ?? open}`}
        >
          <DialogHeader>
            <DialogTitle>Edit finding</DialogTitle>
            <DialogDescription>
              New hosts start unverified. Unlinking a host removes its review and notes.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-finding-title">Title</Label>
              <Input
                id="edit-finding-title"
                name="title"
                defaultValue={finding.title}
                required
                disabled={pending}
              />
              {state.fieldErrors?.title && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.title[0]}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="edit-finding-severity">Severity</Label>
                <select
                  id="edit-finding-severity"
                  name="severity"
                  defaultValue={finding.severity}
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
                <Label htmlFor="edit-finding-cvss">CVSS</Label>
                <Input
                  id="edit-finding-cvss"
                  name="cvss"
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  defaultValue={finding.cvss ?? ""}
                  disabled={pending}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-finding-description">Description</Label>
              <Textarea
                id="edit-finding-description"
                name="description"
                rows={4}
                defaultValue={finding.description ?? ""}
                disabled={pending}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-finding-tags">Tags</Label>
              <Input
                id="edit-finding-tags"
                name="tags"
                defaultValue={formatTags(finding.tags)}
                disabled={pending}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-finding-refs">References (one per line)</Label>
              <Textarea
                id="edit-finding-refs"
                name="references"
                rows={2}
                defaultValue={finding.references.join("\n")}
                disabled={pending}
                className="font-mono text-xs"
              />
            </div>

            <HostLinkPicker
              hosts={hosts}
              defaultSelected={finding.hostIds}
              disabled={pending}
            />

            {state.error && (
              <p className="text-sm text-destructive">{state.error}</p>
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
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
