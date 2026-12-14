"use client";

import { useRouter } from "next/navigation";
import { ProjectRemovalDialog } from "./project-removal-dialog";

export function DeleteProjectButton({ projectId, projectName }: {
  projectId: string;
  projectName: string;
}) {
  const router = useRouter();
  return (
    <ProjectRemovalDialog mode="delete" projectId={projectId} projectName={projectName}
      onSuccess={cleanupFailed => {
        if (cleanupFailed) window.alert("Project deleted. Some temporary uploads remain pending cleanup.");
        router.replace("/projects");
        router.refresh();
      }} />
  );
}
