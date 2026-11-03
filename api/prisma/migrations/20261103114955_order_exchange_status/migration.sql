-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_OrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "platformName" TEXT NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "exchangeStatus" TEXT NOT NULL DEFAULT 'NENHUMA',
    "exchangeReason" TEXT,
    "exchangeRequestedAt" DATETIME,
    "exchangeUpdatedAt" DATETIME,
    "exchangeRestocked" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_OrderItem" ("id", "orderId", "platformName", "productId", "quantity", "title", "totalCents", "unitPriceCents") SELECT "id", "orderId", "platformName", "productId", "quantity", "title", "totalCents", "unitPriceCents" FROM "OrderItem";
DROP TABLE "OrderItem";
ALTER TABLE "new_OrderItem" RENAME TO "OrderItem";
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_exchangeStatus_idx" ON "OrderItem"("exchangeStatus");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
