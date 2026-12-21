import { CommandError, logError } from "./lib/log-error";
import { manageAgents } from "./lib/mcp/manage";
import { provision } from "./lib/auth/core";
import { prisma } from "./lib/prisma";

async function main() {
  const action = process.argv[2];
  if (action === "agent") return manageAgents(process.argv.slice(3));
  const username = process.argv[3];
  if ((action !== "init" && action !== "reset-password") ||
      (action === "init" && username) || process.argv.length > 4) {
    throw new CommandError("Usage: castrum reset-password [username]");
  }
  const credentials = await provision(action === "reset-password", username);
  if (!credentials) return;
  const separator = "#".repeat(64);
  if (action === "init") console.log(separator);
  console.log(action === "init"
    ? "Castrum — Initial Credentials"
    : "Castrum — Password Recovery. All sessions and agent tokens revoked.");
  console.log(`Username: ${credentials.username}`);
  console.log(`Temporary password: ${credentials.password}`);
  console.log("This password expires in 24 hours. Change it on first login.");
  if (action === "init") console.log(separator);
}

main().catch(error => {
  if (error instanceof CommandError) console.error(error.message);
  else logError("Administrator command", error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
