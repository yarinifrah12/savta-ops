-- AlterTable
ALTER TABLE "public"."Product" ADD COLUMN     "shelfLifeDays" INTEGER;

-- CreateTable
CREATE TABLE "public"."CpetUnit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "prodDate" DATE NOT NULL,
    "deliveryDate" DATE NOT NULL,
    "weightKg" DECIMAL(6,3),
    "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scannedById" TEXT NOT NULL,
    "cartonId" TEXT,

    CONSTRAINT "CpetUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Carton" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "prodDate" DATE NOT NULL,
    "n" INTEGER,
    "closedAt" TIMESTAMP(3),
    "weightKg" DECIMAL(7,3),
    "weightSrc" TEXT,
    "checkedAt" TIMESTAMP(3),
    "prints" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Carton_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CpetUnit_code_key" ON "public"."CpetUnit"("code");

-- CreateIndex
CREATE INDEX "CpetUnit_deliveryDate_productId_idx" ON "public"."CpetUnit"("deliveryDate", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "Carton_seq_key" ON "public"."Carton"("seq");

-- CreateIndex
CREATE INDEX "Carton_orderId_idx" ON "public"."Carton"("orderId");

-- AddForeignKey
ALTER TABLE "public"."CpetUnit" ADD CONSTRAINT "CpetUnit_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CpetUnit" ADD CONSTRAINT "CpetUnit_cartonId_fkey" FOREIGN KEY ("cartonId") REFERENCES "public"."Carton"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Carton" ADD CONSTRAINT "Carton_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Carton" ADD CONSTRAINT "Carton_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

