-- New subjects for registration:
--   Grades 8 and 9: Economic and Management Sciences, Natural Sciences,
--   Social Sciences and Creative Arts (online only), plus Mathematics
--   Every grade: English Home Language, English First Additional Language
--   and Afrikaans First Additional Language
--   Grades 10 to 12: History and Tourism (both online only)
--   Every other subject (apart from Mathematics) becomes Grades 10 to 12
-- Safe to run on a database that already has some of these: subjects are
-- matched by name, added when missing and otherwise corrected.

-- The grades these subjects need

INSERT INTO "Grade" ("level") SELECT 8 WHERE NOT EXISTS (SELECT 1 FROM "Grade" WHERE "level" = 8);
INSERT INTO "Grade" ("level") SELECT 9 WHERE NOT EXISTS (SELECT 1 FROM "Grade" WHERE "level" = 9);
INSERT INTO "Grade" ("level") SELECT 10 WHERE NOT EXISTS (SELECT 1 FROM "Grade" WHERE "level" = 10);
INSERT INTO "Grade" ("level") SELECT 11 WHERE NOT EXISTS (SELECT 1 FROM "Grade" WHERE "level" = 11);
INSERT INTO "Grade" ("level") SELECT 12 WHERE NOT EXISTS (SELECT 1 FROM "Grade" WHERE "level" = 12);

-- Economic and Management Sciences
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'Economic and Management Sciences', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', 'EMS: the economy, financial literacy and entrepreneurship for Grades 8 and 9.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Economic and Management Sciences');
UPDATE "Subject" SET "formats" = 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', "description" = COALESCE("description", 'EMS: the economy, financial literacy and entrepreneurship for Grades 8 and 9.') WHERE "name" = 'Economic and Management Sciences';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'Economic and Management Sciences');
INSERT INTO "_GradeToSubject" ("A", "B") SELECT g."id", s."id" FROM "Grade" g, "Subject" s WHERE g."level" IN (8, 9) AND s."name" = 'Economic and Management Sciences';

-- Natural Sciences
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'Natural Sciences', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', 'Life and living, matter and materials, energy and change, and planet Earth and beyond.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Natural Sciences');
UPDATE "Subject" SET "formats" = 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', "description" = COALESCE("description", 'Life and living, matter and materials, energy and change, and planet Earth and beyond.') WHERE "name" = 'Natural Sciences';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'Natural Sciences');
INSERT INTO "_GradeToSubject" ("A", "B") SELECT g."id", s."id" FROM "Grade" g, "Subject" s WHERE g."level" IN (8, 9) AND s."name" = 'Natural Sciences';

-- Social Sciences
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'Social Sciences', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', 'History and Geography for Grades 8 and 9.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Social Sciences');
UPDATE "Subject" SET "formats" = 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', "description" = COALESCE("description", 'History and Geography for Grades 8 and 9.') WHERE "name" = 'Social Sciences';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'Social Sciences');
INSERT INTO "_GradeToSubject" ("A", "B") SELECT g."id", s."id" FROM "Grade" g, "Subject" s WHERE g."level" IN (8, 9) AND s."name" = 'Social Sciences';

-- Creative Arts
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'Creative Arts', 'ONLINE', 'Dance, drama, music and visual arts. Online classes only.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Creative Arts');
UPDATE "Subject" SET "formats" = 'ONLINE', "description" = COALESCE("description", 'Dance, drama, music and visual arts. Online classes only.') WHERE "name" = 'Creative Arts';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'Creative Arts');
INSERT INTO "_GradeToSubject" ("A", "B") SELECT g."id", s."id" FROM "Grade" g, "Subject" s WHERE g."level" IN (8, 9) AND s."name" = 'Creative Arts';

-- English Home Language
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'English Home Language', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', 'Reading, writing, language structures and literature at home language level.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'English Home Language');
UPDATE "Subject" SET "formats" = 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', "description" = COALESCE("description", 'Reading, writing, language structures and literature at home language level.') WHERE "name" = 'English Home Language';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'English Home Language');

-- English First Additional Language
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'English First Additional Language', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', 'English as a first additional language: reading, writing, speaking and language use.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'English First Additional Language');
UPDATE "Subject" SET "formats" = 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', "description" = COALESCE("description", 'English as a first additional language: reading, writing, speaking and language use.') WHERE "name" = 'English First Additional Language';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'English First Additional Language');

-- Afrikaans First Additional Language
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'Afrikaans First Additional Language', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', 'Afrikaans eerste addisionele taal: lees, skryf, praat en taalgebruik.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Afrikaans First Additional Language');
UPDATE "Subject" SET "formats" = 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL', "description" = COALESCE("description", 'Afrikaans eerste addisionele taal: lees, skryf, praat en taalgebruik.') WHERE "name" = 'Afrikaans First Additional Language';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'Afrikaans First Additional Language');

-- History
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'History', 'ONLINE', 'South African and world history for Grades 10 to 12. Online classes only.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'History');
UPDATE "Subject" SET "formats" = 'ONLINE', "description" = COALESCE("description", 'South African and world history for Grades 10 to 12. Online classes only.') WHERE "name" = 'History';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'History');
INSERT INTO "_GradeToSubject" ("A", "B") SELECT g."id", s."id" FROM "Grade" g, "Subject" s WHERE g."level" IN (10, 11, 12) AND s."name" = 'History';

-- Tourism
INSERT INTO "Subject" ("name", "formats", "description") SELECT 'Tourism', 'ONLINE', 'Tourism sectors, map work, foreign exchange and customer care for Grades 10 to 12. Online classes only.' WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Tourism');
UPDATE "Subject" SET "formats" = 'ONLINE', "description" = COALESCE("description", 'Tourism sectors, map work, foreign exchange and customer care for Grades 10 to 12. Online classes only.') WHERE "name" = 'Tourism';
DELETE FROM "_GradeToSubject" WHERE "B" = (SELECT "id" FROM "Subject" WHERE "name" = 'Tourism');
INSERT INTO "_GradeToSubject" ("A", "B") SELECT g."id", s."id" FROM "Grade" g, "Subject" s WHERE g."level" IN (10, 11, 12) AND s."name" = 'Tourism';

-- Mathematics: added if the school doesn't have it yet (every grade)
INSERT INTO "Subject" ("name", "formats") SELECT 'Mathematics', 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL'
    WHERE NOT EXISTS (SELECT 1 FROM "Subject" WHERE "name" = 'Mathematics');

-- Mathematics: make sure Grades 8 and 9 can choose it. A subject with no
-- grades ticked is already offered in every grade, so only add them when
-- the school has limited Mathematics to certain grades.
INSERT OR IGNORE INTO "_GradeToSubject" ("A", "B")
    SELECT g."id", s."id" FROM "Grade" g, "Subject" s
    WHERE g."level" IN (8, 9) AND s."name" = 'Mathematics'
      AND EXISTS (SELECT 1 FROM "_GradeToSubject" x WHERE x."B" = s."id");

-- Every other subject is for Grades 10 to 12 only
DELETE FROM "_GradeToSubject" WHERE "B" IN (SELECT "id" FROM "Subject" WHERE "name" NOT IN ('Mathematics', 'Economic and Management Sciences', 'Natural Sciences', 'Social Sciences', 'Creative Arts', 'English Home Language', 'English First Additional Language', 'Afrikaans First Additional Language', 'History', 'Tourism'));
INSERT INTO "_GradeToSubject" ("A", "B")
    SELECT g."id", s."id" FROM "Grade" g, "Subject" s
    WHERE g."level" IN (10, 11, 12) AND s."name" NOT IN ('Mathematics', 'Economic and Management Sciences', 'Natural Sciences', 'Social Sciences', 'Creative Arts', 'English Home Language', 'English First Additional Language', 'Afrikaans First Additional Language', 'History', 'Tourism');
