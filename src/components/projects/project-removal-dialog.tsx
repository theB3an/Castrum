"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader,
  DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { clearProjectData, deleteProject } from "@/lib/actions/clear-project";

type Props = {
  projectId: string;
  projectName: string;
  mode: "clear" | "delete";
  busy?: boolean;
  onSuccess: (cleanupFailed: boolean) => void;
};

export function ProjectRemovalDialog({ projectId, projectName, busy, mode, onSuccess }: Props) {
  const deleting = mode === "delete";
  const label = deleting ? "Delete project" : "Clear project data";
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const disabled = pending || busy || confirmation !== projectName || !confirmation;

  function submit() {
    if (disabled) return;
    setError("");
    start(async () => {
      try {
        const action = deleting ? deleteProject : clearProjectData;
        const result = await action(projectId, confirmation);
        if (!result.success) {
          setError(result.error || "Unable to complete this action.");
          return;
        }
        setOpen(false);
        onSuccess(!!result.cleanupFailed);
      } catch {
        setError("Could not confirm the result. Refresh the page to check the project.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={next => {
      if (pending) return;
      setConfirmation("");
      setError("");
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button aria-label={label + " — " + projectName} type="button" size="sm" variant="outline" disabled={busy || pending}
          className="border-destructive/40 text-destructive hover:text-destructive hover:bg-destructive/10">
          <Trash2 /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}?</DialogTitle>
          <DialogDescription className="break-words">
            This permanently removes all hosts, services, findings, reviews, notes,
            linked credentials, evidence records, import history and staged reports from{" "}
            <strong className="text-foreground">{projectName}</strong>, including manual entries.
            {" "}{deleting ? "The project itself will also be deleted." : "The project name and description will be kept."}
            {" "}Other projects are unaffected. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <label className="grid gap-2 text-sm">
          <span className="break-words">Type <strong>{projectName}</strong> to confirm.</span>
          <Input value={confirmation} autoComplete="off" disabled={pending}
            onChange={e => { setConfirmation(e.target.value); setError(""); }} />
        </label>
        {(error || busy) && <p role="alert" className="text-sm text-destructive">
          {error || "An import is active. Finish or cancel it first."}
        </p>}
        <DialogFooter>
          <Button variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" disabled={disabled} onClick={submit}>
            {pending ? (deleting ? "Deleting…" : "Clearing…") : label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
