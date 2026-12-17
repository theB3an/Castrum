import { queueImport } from "../imports/queue";
import type { AgentAccess } from "./credentials";
import { canAgentWrite } from "./writes";

export function queueAgentImport(request: Request, access: AgentAccess, projectId: string) {
  return queueImport(request, projectId, async (tx, id) => {
    if (!await canAgentWrite(tx, access, projectId)) return false;
    await tx.agentChange.create({ data: { agentId: access.agentId, projectId,
      action: "import_scan", targetId: id, fields: ["file"] } });
    return true;
  });
}
