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
import { createService, type HostActionState } from "@/lib/actions/hosts";
import { selectClassName } from "@/components/hosts/host-form-fields";
import { HOST_STATUSES, SERVICE_PROTOCOLS } from "@/lib/host-meta";

const initialState: HostActionState = {};

export function AddServiceDialog({
  projectId,
  hostId,
}: {
  projectId: string;
  hostId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const boundCreate = useCallback(
    (prev: HostActionState, formData: FormData) =>
      createService(projectId, hostId, prev, formData),
    [projectId, hostId]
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
        <Button variant="brass" size="sm" className="gap-1.5">
          <Plus className="h-4 w-4" />
          Add service
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>Add service</DialogTitle>
            <DialogDescription>
              Register a listening port and optional product details.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="svc-port">Port</Label>
                <Input
                  id="svc-port"
                  name="port"
                  type="number"
                  min={0}
                  max={65535}
                  required
                  autoFocus
                  placeholder="443"
                  disabled={pending}
                  className="font-mono"
                />
                {state.fieldErrors?.port && (
                  <p className="text-xs text-destructive">
                    {state.fieldErrors.port[0]}
                  </p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="svc-protocol">Protocol</Label>
                <select
                  id="svc-protocol"
                  name="protocol"
                  defaultValue="tcp"
                  disabled={pending}
                  className={selectClassName}
                >
                  {SERVICE_PROTOCOLS.map(protocol => <option key={protocol} value={protocol}>{protocol}</option>)}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="svc-name">Service name</Label>
                <Input
                  id="svc-name"
                  name="serviceName"
                  placeholder="https"
                  disabled={pending}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="svc-product">Product</Label>
                <Input
                  id="svc-product"
                  name="product"
                  placeholder="OpenSSH"
                  disabled={pending}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="svc-version">Version</Label>
                <Input
                  id="svc-version"
                  name="version"
                  placeholder="8.9p1"
                  disabled={pending}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="svc-status">Status</Label>
              <select
                id="svc-status"
                name="status"
                defaultValue="new"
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

            <div className="grid gap-2">
              <Label htmlFor="svc-banner">Banner</Label>
              <Textarea
                id="svc-banner"
                name="banner"
                rows={2}
                placeholder="Optional banner grab…"
                disabled={pending}
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="svc-notes">Notes</Label>
              <Textarea
                id="svc-notes"
                name="notes"
                rows={2}
                disabled={pending}
              />
            </div>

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
              Add service
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
