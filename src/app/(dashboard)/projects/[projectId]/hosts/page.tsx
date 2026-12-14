import Link from "next/link";
import { notFound } from "next/navigation";
import { Server, Upload } from "lucide-react";
import { getProject } from "@/lib/actions/projects";
import { getHosts } from "@/lib/actions/hosts";
import { CreateHostDialog } from "@/components/hosts/create-host-dialog";
import { HostsList } from "@/components/hosts/hosts-list";
import { Button } from "@/components/ui/button";

type Props = {
  params: Promise<{ projectId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  return {
    title: project ? `Hosts · ${project.name}` : "Hosts",
  };
}

export default async function HostsPage({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) notFound();

  const hosts = await getHosts(projectId);

  // Serialize dates for the client list component
  const hostItems = hosts.map((h) => ({
    ...h,
    updatedAt: h.updatedAt.toISOString(),
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 animate-fade-in space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-brass/80 mb-1">
            Assets
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Hosts</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {hosts.length === 0
              ? "No hosts yet — add one manually or import a scan"
              : `${hosts.length} host${hosts.length === 1 ? "" : "s"} in this engagement`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/import`}>
              <Upload className="h-4 w-4" />
              Import
            </Link>
          </Button>
          <CreateHostDialog projectId={projectId} variant="default" />
        </div>
      </div>

      {hosts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 py-20 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground mb-4">
            <Server className="h-5 w-5" />
          </div>
          <h2 className="font-medium mb-1">No hosts yet</h2>
          <p className="text-sm text-muted-foreground max-w-sm mb-5">
            Create a host manually to start tracking assets, services, and
            findings — or import nmap / Nessus when ready.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <CreateHostDialog projectId={projectId} variant="brass" />
            <Button variant="outline" size="sm" asChild>
              <Link href={`/projects/${projectId}/import`}>
                <Upload className="h-4 w-4" />
                Go to import
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <HostsList projectId={projectId} hosts={hostItems} />
      )}
    </div>
  );
}
