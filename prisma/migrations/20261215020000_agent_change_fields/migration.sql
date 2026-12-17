-- AlterTable
ALTER TABLE "AgentChange" ADD COLUMN     "fields" TEXT[] DEFAULT ARRAY[]::TEXT[];

