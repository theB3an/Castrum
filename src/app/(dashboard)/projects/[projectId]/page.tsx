import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Server,
  Bug,
  Upload,
  FileText,
  ArrowRight,
  Plus,
  Network,
} from "lucide-react";
import { getProject } from "@/lib/actions/projects";
import { EditProjectDialog } from "@/components/projects/edit-project-dialog";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { CreateHostDialog } from "@/components/hosts/create-host-dialog";
import { CreateFindingDialog } from "@/components/findings/create-finding-dialog";
import { getProjectHostsForPicker } from "@/lib/actions/findings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";

type Props = {
  params: Promise<{ projectId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  return { title: project?.name ?? "Project" };
}

export default async function ProjectDashboardPage({ params }: Props) {
  const { projectId } = await params;
  const [project, hosts] = await Promise.all([
    getProject(projectId),
    getProjectHostsForPicker(projectId),
  ]);

  if (!project) {
    notFound();
  }

  const stats = [
    {
      label: "Hosts",
      value: project._count.hosts,
      icon: Server,
      href: `/projects/${projectId}/hosts`,
      hint: "Assets in scope",
    },
    {
      label: "Findings",
      value: project._count.findings,
      icon: Bug,
      href: `/projects/${projectId}/findings`,
      hint: "Validation workflow",
    },
    {
      label: "Notes",
      value: project._count.notes,
      icon: FileText,
      href: `/projects/${projectId}`,
      hint: "Project notes",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-mono uppercase tracking-widest text-brass/80">
            Project
          </p>
          <h1 className="text-2xl font-semibold tracking-tight truncate">
            {project.name}
          </h1>
          {project.description && (
            <p className="text-sm text-muted-foreground max-w-xl">
              {project.description}
            </p>
          )}
          <p className="text-xs text-muted-foreground font-mono pt-1">
            Created {formatDate(project.createdAt)} · Updated{" "}
            {formatDate(project.updatedAt)}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <EditProjectDialog project={project} />
          <DeleteProjectButton
            projectId={project.id}
            projectName={project.name}
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="group">
            <Card className="h-full transition-all hover:border-brass/30 hover:shadow-brass-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.label}
                </CardTitle>
                <stat.icon className="h-4 w-4 text-brass/70" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-semibold tracking-tight tabular-nums">
                  {stat.value}
                </div>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1 group-hover:text-brass/80 transition-colors">
                  {stat.hint}
                  <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Quick actions */}
      <div className="rounded-lg border border-border bg-card/60 p-6">
        <h2 className="text-sm font-medium mb-4 text-muted-foreground uppercase tracking-wider text-xs font-mono">
          Quick actions
        </h2>
        <div className="flex flex-wrap gap-3">
          <CreateHostDialog projectId={projectId} variant="default" />
          <CreateFindingDialog
            projectId={projectId}
            hosts={hosts}
            variant="brass"
          />
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/import`}>
              <Upload className="h-4 w-4" />
              Import scans
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/hosts`}>
              <Server className="h-4 w-4" />
              View hosts
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/services`}>
              <Network className="h-4 w-4" />
              View services
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/findings`}>
              <Bug className="h-4 w-4" />
              View findings
            </Link>
          </Button>
        </div>
        {project._count.hosts === 0 && project._count.findings === 0 && (
          <p className="text-sm text-muted-foreground mt-4 border-t border-border/60 pt-4 flex flex-wrap items-center gap-x-1 gap-y-2">
            <span>
              This project is empty. Add a host manually to start the
              engagement, or import nmap / Nessus when you have scans.
            </span>
            <span className="inline-flex items-center gap-1 text-brass/90">
              <Plus className="h-3.5 w-3.5" />
              Use <strong className="font-medium">Add host</strong> above
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
