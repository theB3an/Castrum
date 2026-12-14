import Link from "next/link";
import { notFound } from "next/navigation";
import { Network, Upload } from "lucide-react";
import { getProject } from "@/lib/actions/projects";
import { getServicesGrouped } from "@/lib/actions/services";
import { ServicesList } from "@/components/services/services-list";
import { Button } from "@/components/ui/button";

type Props = {
  params: Promise<{ projectId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  return {
    title: project ? `Services · ${project.name}` : "Services",
  };
}

export default async function ServicesPage({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) notFound();

  const groups = await getServicesGrouped(projectId);
  const hostCoverage = new Set(
    groups.flatMap((g) => g.hosts.map((h) => h.hostId))
  ).size;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 animate-fade-in space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-brass/80 mb-1">
            Assets
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Services</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {groups.length === 0
              ? "No services yet — import a scan or add ports on hosts"
              : `${groups.length} service group${groups.length === 1 ? "" : "s"} across ${hostCoverage} host${hostCoverage === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/hosts`}>
              View hosts
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/import`}>
              <Upload className="h-4 w-4" />
              Import
            </Link>
          </Button>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 py-20 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground mb-4">
            <Network className="h-5 w-5" />
          </div>
          <h2 className="font-medium mb-1">No services yet</h2>
          <p className="text-sm text-muted-foreground max-w-sm mb-5">
            Services are grouped by port, protocol, and name. Select groups to
            rename or combine aliases (e.g. www + https on 443/tcp). Import a
            scan or add ports on hosts to populate this view.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="brass" size="sm" asChild>
              <Link href={`/projects/${projectId}/import`}>
                <Upload className="h-4 w-4" />
                Go to import
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/projects/${projectId}/hosts`}>View hosts</Link>
            </Button>
          </div>
        </div>
      ) : (
        <ServicesList projectId={projectId} groups={groups} />
      )}
    </div>
  );
}
