-- AlterTable
ALTER TABLE "Agent" ADD COLUMN     "canWrite" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AgentChange" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AgentChange_projectId_createdAt_idx" ON "AgentChange"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "AgentChange_agentId_createdAt_idx" ON "AgentChange"("agentId", "createdAt");

-- AddForeignKey
ALTER TABLE "AgentChange" ADD CONSTRAINT "AgentChange_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

