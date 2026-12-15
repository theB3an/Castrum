"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus } from "lucide-react";
import { updateAssetNotes } from "@/lib/actions/hosts";
import { updateOccurrence } from "@/lib/actions/findings";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  projectId: string;
  hostId: string;
  context: string;
  notes: string | null;
} & (
  | { scope: "Host" }
  | { scope: "Service"; serviceId: string }
  | { scope: "Occurrence"; findingId: string }
);

export function AnalystNotes(props: Props) {
  const { projectId, hostId, scope, notes, context } = props;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const compact = scope === "Service";
  const title = scope + " notes";
  const action = notes ? "Edit notes" : "Add notes";
  const limit = scope === "Occurrence" ? 20000 : 10000;

  function save() {
    setError("");
    start(async () => {
      try {
        const result = props.scope === "Occurrence"
          ? await updateOccurrence(projectId, props.findingId, hostId, { notes: draft })
          : await updateAssetNotes(projectId, hostId, props.scope === "Service" ? props.serviceId : null, draft);
        if (!result.success) {
          setError(result.error || "Could not save notes.");
          return;
        }
        setOpen(false);
        setSaved(true);
      } catch {
        setError("Could not save notes. Please try again.");
      }
    });
  }

  const editor = (
    <Dialog open={open} onOpenChange={next => {
      if (pending) return;
      if (next) {
        setDraft(notes ?? "");
        setError("");
        setSaved(false);
      }
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant={compact ? "ghost" : "outline"} size="sm"
          className={compact ? "h-7 px-1 text-brass" : undefined}
          aria-label={action + " for " + context}>
          {notes ? <Pencil /> : <Plus />}{action}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto" onInteractOutside={event => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="break-words">{context}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); save(); }}>
          <Textarea aria-label={title} autoFocus rows={8} value={draft} disabled={pending}
            maxLength={limit} onChange={event => setDraft(event.target.value)} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending || draft.trim() === (notes ?? "")}>
              {pending ? "Saving…" : "Save notes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  const confirmation = saved && <span role="status" className="text-xs text-emerald-400">Saved</span>;
  if (compact) return (
    <div className="max-w-[16rem]">
      {notes && <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs">{notes}</p>}
      <div className="flex items-center gap-2">{editor}{confirmation}</div>
    </div>
  );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-sm font-medium uppercase tracking-wider text-muted-foreground">{title}</h2>
        <div className="flex items-center gap-2">{confirmation}{editor}</div>
      </div>
      <p className="whitespace-pre-wrap break-words rounded-lg border border-border bg-card/60 p-4 text-sm">
        {notes || <span className="text-muted-foreground">No notes yet.</span>}
      </p>
    </section>
  );
}
