import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Bug,
  Network,
  Server,
} from "lucide-react";
import { HostServices, LinkedFindings } from "@/components/hosts/host-detail-lists";
import { getHost } from "@/lib/actions/hosts";
import { EditHostDialog } from "@/components/hosts/edit-host-dialog";
import { DeleteHostButton } from "@/components/hosts/delete-host-button";
import { AddServiceDialog } from "@/components/hosts/add-service-dialog";
import { HostStatusPicker } from "@/components/hosts/host-status-picker";
import { CreateFindingDialog } from "@/components/findings/create-finding-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnalystNotes } from "@/components/analyst-notes";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatRelative } from "@/lib/utils";
import { getProjectHostsForPicker } from "@/lib/actions/findings";

type Props = {
  params: Promise<{ projectId: string; hostId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId, hostId } = await params;
  const host = await getHost(projectId, hostId);
  return {
    title: host ? `${host.ip} · Host` : "Host",
  };
}

export default async function HostDetailPage({ params }: Props) {
  const { projectId, hostId } = await params;
  const [host, projectHosts] = await Promise.all([
    getHost(projectId, hostId),
    getProjectHostsForPicker(projectId),
  ]);

  if (!host) {
    notFound();
  }

  const label = host.hostname ? `${host.ip} (${host.hostname})` : host.ip;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 animate-fade-in space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2 mb-3">
          <Link href={`/projects/${projectId}/hosts`}>
            <ArrowLeft className="h-4 w-4" />
            All hosts
          </Link>
        </Button>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-mono uppercase tracking-widest text-brass/80">
              Host
            </p>
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight font-mono truncate">
                {host.ip}
              </h1>
            </div>
            {host.hostname && (
              <p className="text-sm text-muted-foreground">{host.hostname}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <HostStatusPicker
                projectId={projectId}
                hostId={host.id}
                status={host.status}
              />
              {host.os && (
                <Badge variant="outline" className="font-normal">
                  {host.os}
                </Badge>
              )}
              {host.tags.map((tag) => (
                <Badge key={tag} variant="outline" className="font-normal">
                  {tag}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-muted-foreground font-mono pt-1">
              Created {formatDate(host.createdAt)} · Updated{" "}
              {formatRelative(host.updatedAt)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <EditHostDialog projectId={projectId} host={host} />
            <DeleteHostButton
              projectId={projectId}
              hostId={host.id}
              hostLabel={label}
            />
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 gap-3">
        {[
          {
            label: "Services",
            value: host.services.length,
            icon: Network,
          },
          {
            label: "Findings",
            value: host.findings.length,
            icon: Bug,
          },
        ].map((stat) => (
          <Card key={stat.label} className="bg-card/60">
            <CardContent className="pt-4 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">
                  {stat.label}
                </p>
                <p className="text-2xl font-semibold tabular-nums mt-0.5">
                  {stat.value}
                </p>
              </div>
              <stat.icon className="h-4 w-4 text-brass/60" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Services */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium font-mono uppercase tracking-wider text-muted-foreground">
              Services
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Listening ports and products on this host
            </p>
          </div>
          <AddServiceDialog projectId={projectId} hostId={host.id} />
        </div>

        {host.services.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 py-12 px-6 text-center">
            <Server className="h-5 w-5 text-muted-foreground mb-2" />
            <p className="text-sm font-medium mb-1">No services yet</p>
            <p className="text-xs text-muted-foreground mb-4 max-w-sm">
              Add ports manually, or import nmap results later.
            </p>
            <AddServiceDialog projectId={projectId} hostId={host.id} />
          </div>
        ) : (
          <HostServices projectId={projectId} hostId={host.id} ip={host.ip} services={host.services} />
        )}
      </section>

      {/* Linked findings */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium font-mono uppercase tracking-wider text-muted-foreground">
              Linked findings
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Findings associated with this host
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/projects/${projectId}/findings`}>
                <Bug className="h-4 w-4" />
                All findings
              </Link>
            </Button>
            <CreateFindingDialog
              projectId={projectId}
              hosts={projectHosts}
              defaultHostIds={[host.id]}
              variant="brass"
              triggerLabel="Add finding"
            />
          </div>
        </div>

        {host.findings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-card/40 px-4 py-8 text-center text-sm text-muted-foreground space-y-3">
            <p>No findings linked yet.</p>
            <CreateFindingDialog
              projectId={projectId}
              hosts={projectHosts}
              defaultHostIds={[host.id]}
              variant="outline"
              triggerLabel="Add finding for this host"
            />
          </div>
        ) : (
          <LinkedFindings projectId={projectId} hostId={host.id} findings={host.findings} />
        )}
      </section>

      <AnalystNotes scope="Host" projectId={projectId} hostId={host.id} context={label} notes={host.notes} />
    </div>
  );
}
