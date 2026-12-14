import { getProjects } from "@/lib/actions/projects";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { ProjectCard } from "@/components/projects/project-card";
import { FolderKanban } from "lucide-react";

export const metadata = {
  title: "Projects",
};

export default async function ProjectsPage() {
  const projects = await getProjects();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-brass/80 mb-1">
            Engagements
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {projects.length === 0
              ? "No projects yet"
              : `${projects.length} project${projects.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <CreateProjectDialog />
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 py-20 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground mb-4">
            <FolderKanban className="h-5 w-5" />
          </div>
          <h2 className="font-medium mb-1">No projects</h2>
          <p className="text-sm text-muted-foreground max-w-sm mb-5">
            Create a project to start organizing hosts, services, and findings
            for an engagement.
          </p>
          <CreateProjectDialog triggerLabel="Create project" variant="brass" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project, i) => (
            <ProjectCard showDelete key={project.id} project={project} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
