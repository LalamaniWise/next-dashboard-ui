-- Subjects get a description and the grades they're offered for
ALTER TABLE "Subject" ADD COLUMN "description" TEXT;

CREATE TABLE "_GradeToSubject" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,
    CONSTRAINT "_GradeToSubject_A_fkey" FOREIGN KEY ("A") REFERENCES "Grade" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_GradeToSubject_B_fkey" FOREIGN KEY ("B") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "_GradeToSubject_AB_unique" ON "_GradeToSubject"("A", "B");
CREATE INDEX "_GradeToSubject_B_index" ON "_GradeToSubject"("B");

-- Fee rates gain a schedule, and a subject's row may now override only
-- some fields, so the monthly amount becomes optional. Rebuilding FeeRate
-- is safe on Turso: no other table references it.
CREATE TABLE "new_FeeRate" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subjectId" INTEGER,
    "format" TEXT NOT NULL,
    "monthlyAmount" INTEGER,
    "extraSessionAmount" INTEGER,
    "schedule" TEXT,
    CONSTRAINT "FeeRate_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_FeeRate" ("id", "subjectId", "format", "monthlyAmount", "extraSessionAmount")
    SELECT "id", "subjectId", "format", "monthlyAmount", "extraSessionAmount" FROM "FeeRate";
DROP TABLE "FeeRate";
ALTER TABLE "new_FeeRate" RENAME TO "FeeRate";
CREATE UNIQUE INDEX "FeeRate_subjectId_format_key" ON "FeeRate"("subjectId", "format");

-- The schedules that used to be written in the code become the defaults
INSERT INTO "FeeRate" ("subjectId", "format")
    SELECT NULL, f.format FROM (SELECT 'ONLINE' AS format UNION ALL SELECT 'GROUP' UNION ALL SELECT 'ONE_ON_ONE' UNION ALL SELECT 'HOUSE_CALL') f
    WHERE NOT EXISTS (SELECT 1 FROM "FeeRate" r WHERE r."subjectId" IS NULL AND r."format" = f.format);
UPDATE "FeeRate" SET "schedule" = '2 sessions a week, 1 hour each' WHERE "subjectId" IS NULL AND "format" = 'ONLINE';
UPDATE "FeeRate" SET "schedule" = 'Sessions of 1 hour 30 minutes' WHERE "subjectId" IS NULL AND "format" = 'GROUP';
UPDATE "FeeRate" SET "schedule" = '2 sessions a week' WHERE "subjectId" IS NULL AND "format" = 'ONE_ON_ONE';
UPDATE "FeeRate" SET "schedule" = '2-hour sessions, plus online support once a week' WHERE "subjectId" IS NULL AND "format" = 'HOUSE_CALL';
