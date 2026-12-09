-- AlterTable
ALTER TABLE "public"."User" ADD COLUMN     "failedLogins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "inviteExpires" TIMESTAMP(3),
ADD COLUMN     "inviteHash" TEXT,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_inviteHash_key" ON "public"."User"("inviteHash");

