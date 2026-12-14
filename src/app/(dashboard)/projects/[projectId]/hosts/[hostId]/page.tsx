import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Bug,
  Network,
  Server,
  KeyRound,
  FileImage,
} from "lucide-react";
import { getHost } from "@/lib/actions/hosts";
import { EditHostDialog } from "@/components/hosts/edit-host-dialog";
import { DeleteHostButton } from "@/components/hosts/delete-host-button";
import { AddServiceDialog } from "@/components/hosts/add-service-dialog";
import { DeleteServiceButton } from "@/components/hosts/delete-service-button";
import { HostStatusPicker } from "@/components/hosts/host-status-picker";
import { CreateFindingDialog } from "@/components/findings/create-finding-dialog";
import { FindingStatusPicker } from "@/components/findings/finding-status-picker";
import { FindingSeverityPicker } from "@/components/findings/finding-severity-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatStatusLabel } from "@/lib/host-meta";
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
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          {
            label: "Services",
            value: host._count.services,
            icon: Network,
          },
          {
            label: "Findings",
            value: host._count.findings,
            icon: Bug,
          },
          {
            label: "Evidence",
            value: host._count.evidence,
            icon: FileImage,
          },
          {
            label: "Credentials",
            value: host._count.credentials,
            icon: KeyRound,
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

      {/* Notes */}
      {host.notes && (
        <Card className="bg-card/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Notes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{host.notes}</p>
          </CardContent>
        </Card>
      )}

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
          <div className="rounded-lg border border-border bg-card/60 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/80 bg-secondary/40 text-left text-xs font-mono uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Port</th>
                    <th className="px-4 py-2.5 font-medium">Service</th>
                    <th className="px-4 py-2.5 font-medium hidden sm:table-cell">
                      Product
                    </th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium hidden md:table-cell">
                      Notes
                    </th>
                    <th className="px-4 py-2.5 font-medium w-12" />
                  </tr>
                </thead>
                <tbody>
                  {host.services.map((svc) => (
                    <tr
                      key={svc.id}
                      className="border-b border-border/50 last:border-0 hover:bg-secondary/20"
                    >
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        <span className="text-foreground">{svc.port}</span>
                        <span className="text-muted-foreground">
                          /{svc.protocol}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {svc.serviceName || (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 hidden sm:table-cell text-muted-foreground">
                        {[svc.product, svc.version].filter(Boolean).join(" ") ||
                          "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="secondary" className="font-normal capitalize">
                          {formatStatusLabel(svc.status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 hidden md:table-cell text-muted-foreground max-w-[12rem] truncate">
                        {svc.notes ||
                          (svc.banner ? (
                            <span className="font-mono text-xs">{svc.banner}</span>
                          ) : (
                            "—"
                          ))}
                      </td>
                      <td className="px-2 py-2.5">
                        <DeleteServiceButton
                          projectId={projectId}
                          hostId={host.id}
                          serviceId={svc.id}
                          label={`${svc.port}/${svc.protocol}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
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
          <ul className="rounded-lg border border-border bg-card/60 divide-y divide-border/60">
            {host.findings.map(({ finding, status }) => (
              <li
                key={finding.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <Link
                    href={`/projects/${projectId}/findings/${finding.id}?host=${host.id}#review`}
                    className="text-sm font-medium truncate hover:text-brass transition-colors block"
                  >
                    {finding.title}
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <FindingSeverityPicker
                    projectId={projectId}
                    findingId={finding.id}
                    severity={finding.severity}
                    size="sm"
                  />
                  <FindingStatusPicker
                    projectId={projectId}
                    findingId={finding.id}
                    hostId={host.id}
                    status={status}
                    size="sm"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
