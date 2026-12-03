-- Price per additional session a month, next to each monthly fee
ALTER TABLE "FeeRate" ADD COLUMN "extraSessionAmount" INTEGER;

-- School-wide default prices, in cents. A subject with its own price keeps
-- it. Delete-then-insert because SQLite treats every NULL subjectId as
-- distinct, so the unique key can't upsert the defaults.
DELETE FROM "FeeRate" WHERE "subjectId" IS NULL AND "format" IN ('GROUP', 'ONLINE', 'ONE_ON_ONE');
INSERT INTO "FeeRate" ("subjectId", "format", "monthlyAmount", "extraSessionAmount") VALUES
    (NULL, 'GROUP', 30000, 10000),
    (NULL, 'ONLINE', 50000, NULL),
    (NULL, 'ONE_ON_ONE', 100000, 25000);
