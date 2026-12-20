ALTER TABLE "blog_series" ADD COLUMN IF NOT EXISTS "tags" TEXT;
ALTER TABLE "blogs" ALTER COLUMN "seriesOrder" DROP DEFAULT;
UPDATE "blogs" SET "seriesOrder" = NULL WHERE "seriesOrder" <= 0;
CREATE INDEX IF NOT EXISTS "blogs_seriesId_idx" ON "blogs"("seriesId");
DROP INDEX IF EXISTS "blogs_slug_idx";
DROP INDEX IF EXISTS "blog_views_blogId_idx";
DROP INDEX IF EXISTS "content_translations_entityType_entityId_locale_idx";
