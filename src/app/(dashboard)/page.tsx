import Link from "next/link";
import { redirect } from "next/navigation";
import { Shield, ArrowRight } from "lucide-react";
import { getProjects } from "@/lib/actions/projects";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { ProjectCard } from "@/components/projects/project-card";
import { Button } from "@/components/ui/button";

export default async function HomePage() {
  const projects = await getProjects();

  // Single project → jump straight in
  if (projects.length === 1) {
    redirect(`/projects/${projects[0].id}`);
  }

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-3.5rem)] px-4">
        <div className="max-w-md w-full text-center space-y-6 animate-slide-up">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-brass/30 bg-brass/10 text-brass shadow-brass">
            <Shield className="h-8 w-8" strokeWidth={1.5} />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Welcome to Castrum
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Your pentest command center. Create a project, import nmap and
              Nessus, track hosts and findings through a clear validation
              workflow.
            </p>
          </div>
          <CreateProjectDialog triggerLabel="Create first project" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-brass/80 mb-1">
            Command center
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {projects.length} engagement{projects.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/projects">
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <CreateProjectDialog />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.slice(0, 6).map((project, i) => (
          <ProjectCard key={project.id} project={project} index={i} />
        ))}
      </div>
    </div>
  );
}
