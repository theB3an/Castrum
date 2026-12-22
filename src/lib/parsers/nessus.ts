/**
 * Nessus .nessus / NessusClientData_v2 XML parser.
 */

import { SaxesParser } from "saxes";
import { knownValue, mergeServiceDetails, type ServiceDetails } from "../imports/service-details";
import { isServiceProtocol } from "../host-meta";
import type { FindingSeverity } from "@/lib/finding-meta";

export type ParsedNessusService = ServiceDetails & {
  port: number;
  protocol: string;
};

export type ParsedNessusFinding = {
  pluginId: string;
  metadata: {
    title: string;
    family: string | null;
    severity: string;
    synopsis: string | null;
    description: string | null;
    solution: string | null;
    cves: string[];
    bids: string[];
    xrefs: string[];
    seeAlso: string[];
    cvssFields: Record<string, string[]>;
  };
  output: string | null;
  title: string;
  description: string | null;
  severity: FindingSeverity;
  cvss: number | null;
  references: string[];
  tags: string[];
  port: number | null;
  protocol: string | null;
  serviceName: string | null;
};

export type ParsedNessusHost = {
  ip: string;
  hostStart: string | null;
  hostEnd: string | null;
  hostname: string | null;
  os: string | null;
  services: ParsedNessusService[];
  findings: ParsedNessusFinding[];
};

export type NessusParseResult = {
  format: "nessus";
  reportName: string | null;
  hosts: ParsedNessusHost[];
  warnings: string[];
};

function mapSeverity(raw: string | undefined): FindingSeverity {
  const n = Number(raw);
  if (n >= 4) return "critical";
  if (n === 3) return "high";
  if (n === 2) return "medium";
  if (n === 1) return "low";
  return "info";
}

/** Skip informational scan meta plugins that are not findings. */
function isNoisePlugin(pluginId: string, family: string, severity: number): boolean {
  if (severity > 0) return false;
  const noiseIds = new Set([
    "19506", // Nessus Scan Information
    "10180", // Ping the remote host
    "10287", // Traceroute
    "11936", // OS Identification
    "12053", // Host Fully Qualified Domain Name (FQDN) Resolution
    "45590", // Common Platform Enumeration (CPE)
    "54615", // Device Type
    "55472", // Device Type (2)
    "22964", // Service Detection
  ]);
  if (noiseIds.has(pluginId)) return true;
  const fam = family.toLowerCase();
  if (fam === "settings" || fam === "policy compliance") return true;
  return false;
}

type Fields = Map<string, string[]>;

// Optional service-specific extensions can appear as attributes or elements.
// Plugin versions and free-form plugin output belong to the finding.
function serviceField(item: Record<string, string>, fields: Fields, ...keys: string[]) {
  for (const key of keys) {
    const value = knownValue(item[key]) ?? fields.get(key)?.map(knownValue).find(Boolean);
    if (value) return value;
  }
  return null;
}

function finding(attributes: Record<string, string>, fields: Fields): ParsedNessusFinding {
  const pluginId = attributes.pluginID || attributes.pluginId || "";
  const title = attributes.pluginName || "Untitled plugin";
  const family = attributes.pluginFamily || null;
  const severity = attributes.severity || "0";
  const port = Number(attributes.port || 0);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error("Invalid report port");
  const protocol = attributes.protocol?.trim() || null;
  const text = (key: string) => fields.get(key)?.join("\n") ?? null;
  const values = (key: string) => Array.from(new Set(
    (fields.get(key) ?? []).flatMap(value => value.split(/\r?\n/)).map(v => v.trim()).filter(Boolean)
  ));
  const cvssFields = Object.fromEntries([...fields].filter(([key]) => /^cvss/i.test(key)));
  const cvss = ["cvss3_base_score", "cvssv3", "cvss_base_score", "cvss_score"]
    .flatMap(key => cvssFields[key] ?? []).filter(s => s.trim()).map(Number)
    .find(n => n >= 0 && n <= 10) ?? null;
  const metadata = {
    title, family, severity, cvssFields,
    synopsis: text("synopsis"), description: text("description"), solution: text("solution"),
    cves: values("cve"), bids: values("bid"), xrefs: values("xref"), seeAlso: values("see_also"),
  };
  const tags = ["nessus", "plugin:" + pluginId];
  // Family is preserved separately even when unsuitable for a short editable tag.
  const tag = family?.toLowerCase().replace(/\s+/g, "-");
  if (tag && tag.length <= 64 && !/[,;]/.test(tag)) tags.push(tag);
  return {
    pluginId, metadata, title, description: metadata.description, severity: mapSeverity(severity),
    output: text("plugin_output"), cvss, tags,
    references: Array.from(new Set([
      ...metadata.cves, ...metadata.bids.map(b => "BID:" + b), ...metadata.xrefs,
      ...metadata.seeAlso, "nessus-plugin:" + pluginId,
    ])),
    port: port || null, protocol, serviceName: attributes.svc_name || serviceField(attributes, fields, "service_name", "svc_name"),
  };
}

// Decode text, entities and CDATA without coercing numeric strings or trimming output.
export function parseNessusXml(xml: string): NessusParseResult {
  const parser = new SaxesParser();
  const hosts: ParsedNessusHost[] = [];
  const warnings = new Set<string>();
  const stack: string[] = [];
  let reportName: string | null = null;
  let sawReport = false;
  let hostName = "";
  let props = new Map<string, string>();
  let services = new Map<string, ParsedNessusService>();
  let findings: ParsedNessusFinding[] = [];
  let item: Record<string, string> = {};
  let fields: Fields = new Map();
  let property = "";
  let content = "";
  parser.on("opentag", ({ name, attributes }) => {
    stack.push(name);
    if (stack.length === 1 && !/^NessusClientData(_v2)?$/.test(name)) throw Error("Invalid Nessus root");
    if (stack.length === 2 && name === "Report") {
      sawReport = true;
      reportName ??= attributes.name || null;
    }
    if (stack[1] !== "Report" || stack[2] !== "ReportHost") return;
    if (stack.length === 3) {
      hostName = attributes.name || "";
      props = new Map();
      services = new Map();
      findings = [];
    } else if (stack.length === 4 && name === "ReportItem") {
      item = attributes;
      fields = new Map();
    } else if (stack.length === 5) {
      property = attributes.name;
      content = "";
    }
  });
  const append = (value: string) => {
    if (stack.length >= 5 && stack[2] === "ReportHost") content += value;
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", ({ name }) => {
    const depth = stack.length;
    const inHost = stack[1] === "Report" && stack[2] === "ReportHost";
    stack.pop();
    if (!inHost) return;
    if (depth === 5) {
      if (stack[3] === "HostProperties" && property) props.set(property, content.trim());
      if (stack[3] === "ReportItem") {
        if (!fields.has(name)) fields.set(name, []);
        fields.get(name)!.push(content);
      }
      content = "";
    }
    if (depth === 4 && name === "ReportItem") {
      const f = finding(item, fields);
      const protocol = (f.protocol || "tcp").toLowerCase();
      if (f.port && isServiceProtocol(protocol)) {
        const key = f.port + "/" + protocol;
        const details = {
          serviceName: serviceField(item, fields, "svc_name", "service_name"),
          product: serviceField(item, fields, "svc_product", "service_product", "product"),
          version: serviceField(item, fields, "svc_version", "service_version"),
          banner: serviceField(item, fields, "svc_banner", "service_banner", "banner"),
        };
        const merged = mergeServiceDetails(services.get(key) ?? details, details);
        services.set(key, { port: f.port, protocol, ...merged });
      } else if (f.port) {
        warnings.add("A nonstandard endpoint was retained in report results only.");
      }
      if (!f.pluginId) warnings.add("Skipped a report item without a plugin ID.");
      else if (isNoisePlugin(f.pluginId, f.metadata.family || "", Number(f.metadata.severity))) {
        warnings.add("Informational scan metadata was excluded from findings.");
      } else findings.push(f);
    }
    if (depth === 3) {
      const ip = props.get("host-ip") || props.get("host_ip") || hostName;
      if (!ip) {
        warnings.add("Skipped a ReportHost with no address.");
        return;
      }
      hosts.push({
        ip, hostname: props.get("host-fqdn") || props.get("hostname") ||
          props.get("netbios-name") || (hostName !== ip && hostName) || null,
        os: props.get("operating-system") || props.get("os") || props.get("operating-system-unsupported") || null,
        hostStart: props.get("HOST_START") || null, hostEnd: props.get("HOST_END") || null,
        services: [...services.values()].sort((a,b) => a.port - b.port), findings,
      });
    }
  });
  parser.write(xml).close();
  if (!sawReport) throw Error("Missing Report");
  return { format: "nessus", reportName, hosts, warnings: [...warnings] };
}

export function isNessusContent(content: string, filename?: string): boolean {
  const lower = (filename || "").toLowerCase();
  if (lower.endsWith(".nessus")) return true;
  const head = content.slice(0, 2000);
  return (
    head.includes("NessusClientData_v2") ||
    head.includes("NessusClientData") ||
    head.includes("<ReportHost")
  );
}
