-- Each video and material can belong to a term, and a term exam is a quiz
-- for one term, subject and grade. Plain ADD COLUMNs: rebuilding these
-- tables on Turso would cascade-delete the quizzes and attempts that
-- reference them.
ALTER TABLE "Video" ADD COLUMN "termId" INTEGER REFERENCES "Term" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Material" ADD COLUMN "termId" INTEGER REFERENCES "Term" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Quiz" ADD COLUMN "termId" INTEGER REFERENCES "Term" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Quiz" ADD COLUMN "subjectId" INTEGER REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Quiz" ADD COLUMN "gradeId" INTEGER REFERENCES "Grade" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Quiz_termId_subjectId_gradeId_key" ON "Quiz"("termId", "subjectId", "gradeId");
