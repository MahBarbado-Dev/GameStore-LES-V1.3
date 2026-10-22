-- AlterTable
ALTER TABLE "Cart" ADD COLUMN "expiresAt" DATETIME;

-- CreateIndex
CREATE INDEX "Cart_expiresAt_idx" ON "Cart"("expiresAt");
