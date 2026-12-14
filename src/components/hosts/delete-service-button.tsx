"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteService } from "@/lib/actions/hosts";

export function DeleteServiceButton({
  projectId,
  hostId,
  serviceId,
  label,
}: {
  projectId: string;
  hostId: string;
  serviceId: string;
  label: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    if (!window.confirm(`Delete service ${label}?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteService(projectId, hostId, serviceId);
      if (result.success) {
        router.refresh();
      } else {
        setError(result.error ?? "Failed to delete");
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-destructive">{error}</span>}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-muted-foreground hover:text-destructive"
        onClick={handleDelete}
        disabled={pending}
        title={`Delete ${label}`}
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Trash2 className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}
