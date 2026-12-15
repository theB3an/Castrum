BEGIN;
CREATE TABLE "User" (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "temporaryExpiresAt" TIMESTAMP(3),
  "lastLogin" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "User_username_key" ON "User"(username);

CREATE TABLE "Session" (
  "tokenHash" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "previousLogin" TIMESTAMP(3),
  "idleExpiresAt" TIMESTAMP(3) NOT NULL,
  "absoluteExpiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
COMMIT;
