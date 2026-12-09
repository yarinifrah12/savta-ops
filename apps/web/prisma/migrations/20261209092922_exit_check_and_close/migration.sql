-- AlterEnum
ALTER TYPE "public"."Role" ADD VALUE 'CHECKER';

-- AlterTable
ALTER TABLE "public"."Order" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "closedById" TEXT,
ADD COLUMN     "dnNumbers" TEXT,
ADD COLUMN     "invoiceNo" TEXT;

-- AlterTable
ALTER TABLE "public"."OrderLine" ADD COLUMN     "checkedCartons" INTEGER NOT NULL DEFAULT 0;
