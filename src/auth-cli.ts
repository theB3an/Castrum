import { manageAgents } from "./lib/mcp/manage";
import { provision } from "./lib/auth/core";
import { prisma } from "./lib/prisma";

async function main() {
  const action = process.argv[2];
  if (action === "agent") return manageAgents(process.argv.slice(3));
  if (action !== "init" && action !== "reset-password") {
    throw new Error("Usage: castrum reset-password");
  }
  const credentials = await provision(action === "reset-password");
  if (!credentials) return;
  const separator = "#".repeat(64);
  if (action === "init") console.log(separator);
  console.log(action === "init"
    ? "Castrum — Initial Administrator Credentials"
    : "Castrum — Password Recovery. All sessions and agent tokens revoked.");
  console.log(`Username: ${credentials.username}`);
  console.log(`Temporary password: ${credentials.password}`);
  console.log("This password expires in 24 hours. Change it on first login.");
  if (action === "init") console.log(separator);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
