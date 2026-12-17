import { CommandError } from "../log-error";
import { prisma } from "../prisma";
import { changeAgent, listAgents, type AgentCommand } from "./agents";

export async function manageAgents([command, name, ...args]: string[]) {
  const { id } = await prisma.user.findUniqueOrThrow({
    where: { username: "castrum" }, select: { id: true },
  });
  if (command === "list") {
    console.log(JSON.stringify(await listAgents(id), null, 2));
    return;
  }
  let input: AgentCommand;
  if ((command === "create" || command === "projects") && args.length) {
    input = { action: command, name, projects: args };
  } else if (command === "revoke" && !args.length) {
    input = { action: "revoke", tokenId: name };
  } else if (command === "token" && args.length <= 1) {
    input = { action: "token", name, days: Number(args[0] ?? 30) };
  } else if ((command === "write-enable" || command === "write-disable") && !args.length) {
    input = { action: "write", name, enabled: command === "write-enable" };
  } else if ((command === "enable" || command === "disable") && !args.length) {
    input = { action: "toggle", name, enabled: command === "enable" };
  } else {
    throw new CommandError("Expected agent list, create, projects, token, revoke, enable, disable, write-enable or write-disable.");
  }
  const { error, issued } = await changeAgent(id, input);
  if (error) throw new CommandError(error);
  if (issued) {
    console.log(`Token ID: ${issued.id}\nExpires: ${issued.expiresAt.toISOString()}\nToken (shown once): ${issued.token}`);
  }
}
