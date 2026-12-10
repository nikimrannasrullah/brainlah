-- Track the built-in content each seeded question was last written with.
ALTER TABLE "Question" ADD COLUMN "seedHash" TEXT;
