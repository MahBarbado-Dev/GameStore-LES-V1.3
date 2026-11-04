-- Unifica os status do fluxo de compra: pedidos que estavam "EM_PROCESSAMENTO"
-- passam a "EM_ABERTO", pois representam o mesmo estado (aguardando confirmação).
UPDATE "Order" SET "status" = 'EM_ABERTO' WHERE "status" = 'EM_PROCESSAMENTO';

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "number" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'EM_ABERTO',
    "subtotalCents" INTEGER NOT NULL,
    "shippingCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "couponAppliedCents" INTEGER NOT NULL DEFAULT 0,
    "cardsTotalCents" INTEGER NOT NULL DEFAULT 0,
    "exchangeCouponCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "addressResidenceType" TEXT NOT NULL,
    "addressStreetType" TEXT NOT NULL,
    "addressStreet" TEXT NOT NULL,
    "addressNumber" TEXT NOT NULL,
    "addressNeighborhood" TEXT NOT NULL,
    "addressZipCode" TEXT NOT NULL,
    "addressCity" TEXT NOT NULL,
    "addressState" TEXT NOT NULL,
    "addressCountry" TEXT NOT NULL,
    "addressNotes" TEXT,
    CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Order" ("addressCity", "addressCountry", "addressNeighborhood", "addressNotes", "addressNumber", "addressResidenceType", "addressState", "addressStreet", "addressStreetType", "addressZipCode", "cardsTotalCents", "couponAppliedCents", "createdAt", "exchangeCouponCents", "id", "number", "shippingCents", "status", "subtotalCents", "totalCents", "userId") SELECT "addressCity", "addressCountry", "addressNeighborhood", "addressNotes", "addressNumber", "addressResidenceType", "addressState", "addressStreet", "addressStreetType", "addressZipCode", "cardsTotalCents", "couponAppliedCents", "createdAt", "exchangeCouponCents", "id", "number", "shippingCents", "status", "subtotalCents", "totalCents", "userId" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE UNIQUE INDEX "Order_number_key" ON "Order"("number");
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
