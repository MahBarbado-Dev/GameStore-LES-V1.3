-- AlterTable
ALTER TABLE "Product" ADD COLUMN "coverImage" TEXT;

-- Backfill: cada jogo procura a capa em web/public/covers/<código>.jpg.
-- Se o arquivo não existir, a interface mantém a capa colorida gerada.
UPDATE "Product" SET "coverImage" = '/covers/' || "code" || '.jpg';
