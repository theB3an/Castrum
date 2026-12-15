"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { AnalystNotes } from "@/components/analyst-notes";
import { FindingSeverityPicker } from "@/components/findings/finding-severity-picker";
import { FindingStatusPicker } from "@/components/findings/finding-status-picker";
import { ServiceStatusPicker } from "./host-status-picker";
import { Button } from "@/components/ui/button";
import type { getHost } from "@/lib/actions/hosts";
import { SEVERITY_ORDER } from "@/lib/finding-meta";
import { compareServiceValues, useServiceSort } from "@/components/services/service-sort";
import { DeleteServiceButton } from "./delete-service-button";

type Host = NonNullable<Awaited<ReturnType<typeof getHost>>>;
type HostScope = { projectId: string; hostId: string };

export function HostServices({ projectId, hostId, ip, services }: HostScope & Pick<Host, "ip" | "services">) {
  const sort = useServiceSort<"port" | "status">("port");
  const showBanner = services.some(service => service.banner);
  const sorted = [...services].sort((a, b) => {
    const port = a.port - b.port;
    const order = sort.key === "status"
      ? compareServiceValues(a.status, b.status, sort.ascending, true)
      : sort.ascending ? port : -port;
    return order || port || a.protocol.localeCompare(b.protocol);
  });

  return (
    <div className="rounded-lg border border-border bg-card/60 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/80 bg-secondary/40 text-left text-xs font-mono uppercase tracking-wider text-muted-foreground">
              {sort.header("port", "Port", "px-4 py-2.5")}
              <th className="px-4 py-2.5 font-medium">Service</th>
              <th className="px-4 py-2.5 font-medium hidden sm:table-cell">
                Product
              </th>
              {sort.header("status", "Status", "px-4 py-2.5")}
              {showBanner && <th className="px-4 py-2.5 font-medium">Banner</th>}
              <th className="px-4 py-2.5 font-medium">Notes</th>
              <th className="px-4 py-2.5 font-medium w-12" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((svc) => (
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
                  <ServiceStatusPicker projectId={projectId} hostId={hostId} serviceId={svc.id}
                    status={svc.status} label={`${ip} · ${svc.port}/${svc.protocol}`} />
                </td>
                {showBanner && (
                  <td className="max-w-[12rem] truncate px-4 py-2.5 font-mono text-xs text-muted-foreground"
                    title={svc.banner ?? undefined}>{svc.banner || "—"}</td>
                )}
                <td className="px-4 py-2.5">
                  <AnalystNotes scope="Service" projectId={projectId} hostId={hostId}
                    serviceId={svc.id} notes={svc.notes}
                    context={`${ip} · ${svc.port}/${svc.protocol} ${svc.serviceName ?? ""}`} />
                </td>
                <td className="px-2 py-2.5">
                  <DeleteServiceButton
                    projectId={projectId}
                    hostId={hostId}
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
  );
}

export function LinkedFindings({ projectId, hostId, findings }: HostScope & Pick<Host, "findings">) {
  const [highestFirst, setHighestFirst] = useState(true);
  const Arrow = highestFirst ? ArrowDown : ArrowUp;
  const sorted = [...findings].sort(({ finding: a }, { finding: b }) => {
    const rank = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    return (highestFirst ? rank : -rank) || a.title.localeCompare(b.title);
  });

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="ghost" onClick={() => setHighestFirst(value => !value)}>
          Severity · {highestFirst ? "Highest first" : "Lowest first"}
          <Arrow className="text-brass" aria-hidden />
        </Button>
      </div>
      <ul className="rounded-lg border border-border bg-card/60 divide-y divide-border/60">
        {sorted.map(({ finding, status }) => (
          <li
            key={finding.id}
            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <Link
                href={`/projects/${projectId}/findings/${finding.id}?host=${hostId}#review`}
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
                hostId={hostId}
                status={status}
                size="sm"
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
