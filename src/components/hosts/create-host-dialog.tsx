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
import { createHost, type HostActionState } from "@/lib/actions/hosts";
import { SERVICE_PROTOCOLS } from "@/lib/host-meta";
import {
  HostCoreFields,
  selectClassName,
} from "@/components/hosts/host-form-fields";

const initialState: HostActionState = {};

export function CreateHostDialog({
  projectId,
  triggerLabel = "Add host",
  variant = "default" as const,
}: {
  projectId: string;
  triggerLabel?: string;
  variant?: "default" | "brass" | "outline";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const boundCreate = useCallback(
    (prev: HostActionState, formData: FormData) =>
      createHost(projectId, prev, formData),
    [projectId]
  );

  const [state, formAction, pending] = useActionState(
    boundCreate,
    initialState
  );

  useEffect(() => {
    if (state.success && state.hostId) {
      setOpen(false);
      router.push(`/projects/${projectId}/hosts/${state.hostId}`);
      router.refresh();
    }
  }, [state, router, projectId]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm" className="gap-1.5">
          <Plus className="h-4 w-4" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>Add host</DialogTitle>
            <DialogDescription>
              Manually register an asset in this engagement. You can attach a
              first service now or later.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <HostCoreFields fieldErrors={state.fieldErrors} pending={pending} />

            <div className="rounded-md border border-border/70 bg-secondary/30 p-3 space-y-3">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                Optional first service
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-2">
                  <Label htmlFor="create-port">Port</Label>
                  <Input
                    id="create-port"
                    name="port"
                    type="number"
                    min={0}
                    max={65535}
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
                  <Label htmlFor="create-protocol">Protocol</Label>
                  <select
                    id="create-protocol"
                    name="protocol"
                    defaultValue="tcp"
                    disabled={pending}
                    className={selectClassName}
                  >
                    {SERVICE_PROTOCOLS.map(protocol => <option key={protocol} value={protocol}>{protocol}</option>)}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="create-serviceName">Service</Label>
                  <Input
                    id="create-serviceName"
                    name="serviceName"
                    placeholder="https"
                    disabled={pending}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="create-product">Product</Label>
                  <Input
                    id="create-product"
                    name="product"
                    placeholder="nginx"
                    disabled={pending}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="create-version">Version</Label>
                  <Input
                    id="create-version"
                    name="version"
                    placeholder="1.24.0"
                    disabled={pending}
                  />
                </div>
              </div>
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
              Create host
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
