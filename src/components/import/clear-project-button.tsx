"use client";

import { useState } from "react";
import { ProjectRemovalDialog } from "@/components/projects/project-removal-dialog";

type Props = {
  projectId: string;
  projectName: string;
  busy: boolean;
  onCleared: () => void;
};

export function ClearProjectButton({ projectId, projectName, busy, onCleared }: Props) {
  const [message, setMessage] = useState("");
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div className="text-xs text-muted-foreground" role="status">
        {busy ? "Finish or cancel imports before clearing data." :
          message || "Clear this project’s data and keep its name and description."}
      </div>
      <ProjectRemovalDialog mode="clear" projectId={projectId} projectName={projectName}
        busy={busy} onSuccess={cleanupFailed => {
          setMessage(cleanupFailed
            ? "Project cleared. Some temporary uploads remain pending cleanup."
            : "Project data cleared.");
          onCleared();
        }} />
    </section>
  );
}
