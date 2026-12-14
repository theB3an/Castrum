/**
 * nmap result parsers — XML (-oX) and greppable (-oG).
 */

import { XMLParser } from "fast-xml-parser";

export type ParsedNmapService = {
  port: number;
  protocol: string;
  state: string;
  serviceName: string | null;
  product: string | null;
  version: string | null;
  banner: string | null;
};

export type ParsedNmapHost = {
  ip: string;
  hostname: string | null;
  os: string | null;
  status: string;
  services: ParsedNmapService[];
};

export type NmapParseResult = {
  format: "xml" | "greppable";
  scanner: string | null;
  args: string | null;
  hosts: ParsedNmapHost[];
  warnings: string[];
};

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function attr(node: unknown, key: string): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  const obj = node as Record<string, unknown>;
  const v = obj[key] ?? obj[`@_${key}`];
  if (v == null) return undefined;
  return String(v);
}

function pickAddress(host: Record<string, unknown>): string | null {
  const addresses = asArray(host.address as unknown);
  // Prefer ipv4, then ipv6, then any non-mac
  const scored = addresses
    .map((a) => {
      const addr = attr(a, "addr");
      const type = (attr(a, "addrtype") || "").toLowerCase();
      if (!addr) return null;
      if (type === "mac") return null;
      const score = type === "ipv4" ? 0 : type === "ipv6" ? 1 : 2;
      return { addr, score };
    })
    .filter(Boolean) as { addr: string; score: number }[];

  scored.sort((a, b) => a.score - b.score);
  return scored[0]?.addr ?? null;
}

function pickHostname(host: Record<string, unknown>): string | null {
  const hostnamesNode = host.hostnames as Record<string, unknown> | undefined;
  if (!hostnamesNode) return null;
  const list = asArray(hostnamesNode.hostname as unknown);
  if (list.length === 0) return null;

  const ranked = list
    .map((h) => {
      const name = attr(h, "name");
      const type = (attr(h, "type") || "").toLowerCase();
      if (!name) return null;
      const score =
        type === "user" ? 0 : type === "ptr" ? 1 : type === "a" ? 2 : 3;
      return { name, score };
    })
    .filter(Boolean) as { name: string; score: number }[];

  ranked.sort((a, b) => a.score - b.score);
  return ranked[0]?.name ?? null;
}

function pickOs(host: Record<string, unknown>): string | null {
  const osNode = host.os as Record<string, unknown> | undefined;
  if (!osNode) return null;
  const matches = asArray(osNode.osmatch as unknown);
  if (matches.length === 0) {
    // fallback: osclass
    const classes = asArray(osNode.osclass as unknown);
    const first = classes[0];
    if (first) {
      const vendor = attr(first, "vendor");
      const osfamily = attr(first, "osfamily");
      const parts = [vendor, osfamily].filter(Boolean);
      return parts.length ? parts.join(" ") : null;
    }
    return null;
  }

  const ranked = matches
    .map((m) => {
      const name = attr(m, "name");
      const accuracy = Number(attr(m, "accuracy") || 0);
      if (!name) return null;
      return { name, accuracy };
    })
    .filter(Boolean) as { name: string; accuracy: number }[];

  ranked.sort((a, b) => b.accuracy - a.accuracy);
  return ranked[0]?.name ?? null;
}

function parsePorts(host: Record<string, unknown>): ParsedNmapService[] {
  const portsNode = host.ports as Record<string, unknown> | undefined;
  if (!portsNode) return [];
  const ports = asArray(portsNode.port as unknown);
  const services: ParsedNmapService[] = [];

  for (const port of ports) {
    if (!port || typeof port !== "object") continue;
    const p = port as Record<string, unknown>;
    const portId = Number(attr(p, "portid"));
    const protocol = (attr(p, "protocol") || "tcp").toLowerCase();
    if (!Number.isInteger(portId) || portId < 0 || portId > 65535) continue;

    const stateNode = p.state as Record<string, unknown> | undefined;
    const state = (attr(stateNode, "state") || "unknown").toLowerCase();

    // Only track open / open|filtered as live services for the inventory
    if (state !== "open" && state !== "open|filtered") continue;

    const serviceNode = p.service as Record<string, unknown> | undefined;
    const serviceName = attr(serviceNode, "name") || null;
    const product = attr(serviceNode, "product") || null;
    const version = attr(serviceNode, "version") || null;
    const extrainfo = attr(serviceNode, "extrainfo") || null;

    // Collect script outputs as a lightweight banner/notes blob
    const scripts = asArray(p.script as unknown)
      .map((s) => {
        const id = attr(s, "id");
        const output = attr(s, "output");
        if (!id || !output) return null;
        const trimmed = output.replace(/\s+/g, " ").trim();
        if (!trimmed) return null;
        return `${id}: ${trimmed.slice(0, 400)}`;
      })
      .filter(Boolean) as string[];

    const bannerParts = [extrainfo, ...scripts].filter(Boolean);
    const banner =
      bannerParts.length > 0 ? bannerParts.join(" | ").slice(0, 4000) : null;

    services.push({
      port: portId,
      protocol,
      state,
      serviceName,
      product,
      version,
      banner,
    });
  }

  // Stable order
  services.sort((a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol));
  return services;
}

function hostStatusFromNmap(host: Record<string, unknown>): string {
  const statusNode = host.status as Record<string, unknown> | undefined;
  const state = (attr(statusNode, "state") || "").toLowerCase();
  if (state === "up") return "new";
  if (state === "down") return "out_of_scope";
  return "new";
}

export function parseNmapXml(xml: string): NmapParseResult {
  const warnings: string[] = [];
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    allowBooleanAttributes: true,
    trimValues: true,
    // Always array for multi-valued nmap elements
    isArray: (name) =>
      [
        "host",
        "address",
        "hostname",
        "port",
        "script",
        "osmatch",
        "osclass",
      ].includes(name),
  });

  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch (e) {
    throw new Error(
      `Invalid XML: ${e instanceof Error ? e.message : "parse failed"}`
    );
  }

  const root =
    (doc.nmaprun as Record<string, unknown> | undefined) ||
    (doc.Nmaprun as Record<string, unknown> | undefined);

  if (!root) {
    throw new Error("Not a recognized nmap XML file (missing <nmaprun>)");
  }

  const scanner = attr(root, "scanner") || "nmap";
  const args = attr(root, "args") || null;
  const hostNodes = asArray(root.host as unknown);
  const hosts: ParsedNmapHost[] = [];

  for (const node of hostNodes) {
    if (!node || typeof node !== "object") continue;
    const host = node as Record<string, unknown>;
    const ip = pickAddress(host);
    if (!ip) {
      warnings.push("Skipped a host with no IP address");
      continue;
    }

    const services = parsePorts(host);
    const nmapState = (
      attr(host.status as Record<string, unknown>, "state") || ""
    ).toLowerCase();

    // Skip fully down hosts with no open ports to avoid noise
    if (nmapState === "down" && services.length === 0) {
      continue;
    }

    hosts.push({
      ip,
      hostname: pickHostname(host),
      os: pickOs(host),
      status: hostStatusFromNmap(host),
      services,
    });
  }

  if (hosts.length === 0) {
    warnings.push("No hosts with addresses found in nmap XML");
  }

  return {
    format: "xml",
    scanner,
    args,
    hosts,
    warnings,
  };
}

/**
 * Greppable nmap (-oG) lines, e.g.:
 * Host: 10.0.0.1 (foo.local) Status: Up
 * Host: 10.0.0.1 (foo.local) Ports: 22/open/tcp//ssh//OpenSSH 8.9/, 80/open/tcp//http///
 */
export function parseNmapGreppable(text: string): NmapParseResult {
  const warnings: string[] = [];
  const byIp = new Map<string, ParsedNmapHost>();

  const lines = text.split(/\r?\n/);
  let sawHost = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (!line.startsWith("Host:")) continue;
    sawHost = true;

    const hostMatch = line.match(
      /^Host:\s+(\S+)(?:\s+\(([^)]*)\))?\s+(.*)$/i
    );
    if (!hostMatch) {
      warnings.push(`Could not parse greppable line: ${line.slice(0, 80)}`);
      continue;
    }

    const ip = hostMatch[1];
    const hostnameRaw = hostMatch[2]?.trim() || "";
    const rest = hostMatch[3];
    const hostname = hostnameRaw.length > 0 ? hostnameRaw : null;

    let host = byIp.get(ip);
    if (!host) {
      host = {
        ip,
        hostname,
        os: null,
        status: "new",
        services: [],
      };
      byIp.set(ip, host);
    } else if (!host.hostname && hostname) {
      host.hostname = hostname;
    }

    const statusMatch = rest.match(/Status:\s*(\S+)/i);
    if (statusMatch) {
      const st = statusMatch[1].toLowerCase();
      if (st === "down") host.status = "out_of_scope";
      else host.status = "new";
    }

    const portsMatch = rest.match(/Ports:\s*(.+?)(?:\s+Ignored|$)/i);
    if (portsMatch) {
      const portEntries = portsMatch[1].split(",").map((s) => s.trim());
      for (const entry of portEntries) {
        // port/state/protocol/owner/service/rpc/version/
        const parts = entry.split("/");
        if (parts.length < 3) continue;
        const port = Number(parts[0]);
        const state = (parts[1] || "").toLowerCase();
        const protocol = (parts[2] || "tcp").toLowerCase();
        if (!Number.isInteger(port)) continue;
        if (state !== "open" && state !== "open|filtered") continue;

        const serviceName = parts[4]?.trim() || null;
        // version field often holds "product version"
        const versionField = parts[6]?.trim() || "";
        let product: string | null = null;
        let version: string | null = null;
        if (versionField) {
          const space = versionField.indexOf(" ");
          if (space > 0) {
            product = versionField.slice(0, space);
            version = versionField.slice(space + 1);
          } else {
            product = versionField;
          }
        }

        const exists = host.services.some(
          (s) => s.port === port && s.protocol === protocol
        );
        if (exists) continue;

        host.services.push({
          port,
          protocol,
          state,
          serviceName: serviceName || null,
          product,
          version,
          banner: null,
        });
      }
      host.services.sort(
        (a, b) => a.port - b.port || a.protocol.localeCompare(b.protocol)
      );
    }
  }

  if (!sawHost) {
    throw new Error("Not a recognized nmap greppable file (no Host: lines)");
  }

  const hosts = Array.from(byIp.values()).filter(
    (h) => h.status !== "out_of_scope" || h.services.length > 0
  );

  if (hosts.length === 0) {
    warnings.push("No usable hosts found in greppable output");
  }

  return {
    format: "greppable",
    scanner: "nmap",
    args: null,
    hosts,
    warnings,
  };
}

export function detectAndParseNmap(content: string, filename?: string): NmapParseResult {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error("File is empty");
  }

  const lowerName = (filename || "").toLowerCase();
  const looksXml =
    trimmed.startsWith("<?xml") ||
    trimmed.startsWith("<nmaprun") ||
    trimmed.includes("<nmaprun") ||
    lowerName.endsWith(".xml");

  if (looksXml) {
    return parseNmapXml(trimmed);
  }

  if (
    trimmed.includes("Host:") ||
    lowerName.endsWith(".gnmap") ||
    lowerName.endsWith(".grep")
  ) {
    return parseNmapGreppable(trimmed);
  }

  // Last resort: try XML then greppable
  try {
    return parseNmapXml(trimmed);
  } catch {
    return parseNmapGreppable(trimmed);
  }
}
