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
import { updateHost, type HostActionState } from "@/lib/actions/hosts";
import { HostCoreFields } from "@/components/hosts/host-form-fields";

const initialState: HostActionState = {};

type EditHostDialogProps = {
  projectId: string;
  host: {
    id: string;
    ip: string;
    hostname: string | null;
    os: string | null;
    status: string;
    tags: string[];
    notes: string | null;
  };
};

export function EditHostDialog({ projectId, host }: EditHostDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const boundUpdate = useCallback(
    (prev: HostActionState, formData: FormData) =>
      updateHost(projectId, host.id, prev, formData),
    [projectId, host.id]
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
        <Button variant="outline" size="sm" className="gap-1.5">
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form action={formAction} key={`${host.id}-${host.ip}-${open}`}>
          <DialogHeader>
            <DialogTitle>Edit host</DialogTitle>
            <DialogDescription>
              Update address, status, tags, and notes for this asset.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <HostCoreFields
              values={host}
              fieldErrors={state.fieldErrors}
              pending={pending}
              idPrefix="edit-"
            />
            {state.error && !state.fieldErrors && (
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
