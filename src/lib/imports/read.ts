import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import { SaxesParser } from "saxes";
import { parseNessusXml, isNessusContent } from "../parsers/nessus";
import { parseNmapXml, parseNmapGreppable } from "../parsers/nmap";
import type { ImportFileResult } from "./types";

export class ReportError extends Error {}

const configuredLimit = Number(process.env.IMPORT_MAX_HOST_MCHARS || 32);
const limit = (Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 32) * 1024 ** 2;
function guard(length: number) {
  if (length > limit) throw new ReportError(
    "A host or line exceeds " + limit + " characters. Review IMPORT_MAX_HOST_MCHARS on the worker."
  );
}

export async function identify(path: string, filename: string): Promise<ImportFileResult> {
  const file = await open(path, "r");
  try {
    const buffer = Buffer.alloc(8192);
    const { bytesRead } = await file.read(buffer);
    const head = buffer.toString("utf8", 0, bytesRead).trimStart();
    return {
      filename, format: isNessusContent(head, filename) ? "nessus" :
        head.startsWith("<") || filename.toLowerCase().endsWith(".xml") ? "xml" : "greppable",
      ok: true, hostsSeen: 0, hostsCreated: 0, hostsUpdated: 0, servicesCreated: 0,
      servicesUpdated: 0, findingsCreated: 0, findingsSkipped: 0, findingsLinked: 0, warnings: [],
    };
  } finally { await file.close(); }
}

// SAX validates the document while the existing normalizers see only one host.
// Offsets are UTF-16 code units, matching SaxesParser.position and string.slice.
export async function* records(path: string, stats: ImportFileResult) {
  const nessus = stats.format === "nessus";
  const grep = stats.format === "greppable";
  const tag = nessus ? "ReportHost" : "host";
  const xml = new SaxesParser();
  const stack: string[] = [];
  let start = -1, offset = 0, buffer = "", bytes = 0;
  const ready: string[] = [];
  xml.on("error", () => { throw new ReportError("Malformed XML near line " + xml.line + "."); });
  xml.on("opentagstart", node => {
    if (!stack.length && !(nessus ? /^NessusClientData(_v2)?$/ : /^nmaprun$/i).test(node.name))
      throw new ReportError("Unrecognized report type.");
    if (node.name === tag && (nessus ? stack.length === 2 && stack[1] === "Report" : stack.length === 1)) {
      start = buffer.lastIndexOf("<", xml.position - offset - 1);
      if (start < 0) throw new ReportError("Invalid host boundary.");
    }
    stack.push(node.name);
  });
  xml.on("closetag", () => {
    if (start >= 0 && stack.length === (nessus ? 3 : 2)) {
      guard(xml.position - offset - start);
      ready.push(buffer.slice(start, xml.position - offset));
      start = -1;
    }
    stack.pop();
  });
  const input = createReadStream(path, { highWaterMark: 64 * 1024 });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for await (const chunk of input) {
    bytes += chunk.length;
    let text: string;
    try { text = decoder.decode(chunk, { stream: true }); }
    catch { throw new ReportError("Report contains invalid UTF-8. Export it as UTF-8 and retry."); }
    buffer += text;
    if (grep) {
      const end = buffer.lastIndexOf("\n") + 1;
      if (end) {
        const lines = buffer.slice(0, end);
        if (end > limit) for (const line of lines.split("\n")) guard(line.length);
        ready.push(lines);
      }
      buffer = buffer.slice(end);
    } else {
      xml.write(text);
      const drop = start >= 0 ? start : Math.max(0, buffer.length - 32);
      buffer = buffer.slice(drop);
      offset += drop;
      if (start >= 0) start = 0;
    }
    guard(buffer.length);
    yield { bytes, fragments: ready.splice(0) };
  }
  try { decoder.decode(); }
  catch { throw new ReportError("Incomplete UTF-8 at the end of the report."); }
  if (!grep) xml.close();
  else if (buffer) yield { bytes, fragments: [buffer] };
}

export function normalize(fragment: string, stats: ImportFileResult) {
  if (stats.format === "greppable" && !/^\s*Host:/m.test(fragment)) return [];
  try {
    const result = stats.format === "greppable" ? parseNmapGreppable(fragment)
      : stats.format === "nessus"
      ? parseNessusXml("<NessusClientData_v2><Report>" + fragment + "</Report></NessusClientData_v2>")
      : parseNmapXml("<nmaprun>" + fragment + "</nmaprun>");
    for (const warning of result.warnings) {
      if (stats.warnings.includes(warning) || warning.startsWith("No ")) continue;
      if (stats.warnings.length < 10) stats.warnings.push(warning);
      else if (stats.warnings.length === 10) stats.warnings.push("Additional warnings omitted.");
    }
    return result.hosts;
  } catch {
    throw new ReportError("Unable to parse a report entry. Check the file format.");
  }
}
