-- Tests get a time limit (existing tests: 20 minutes)
ALTER TABLE "Quiz" ADD COLUMN "timeLimit" INTEGER NOT NULL DEFAULT 20;

-- How long a learner took, how often they left the test screen, and how
-- often the camera saw another phone
ALTER TABLE "QuizAttempt" ADD COLUMN "seconds" INTEGER;
ALTER TABLE "QuizAttempt" ADD COLUMN "awayCount" INTEGER NOT NULL DEFAULT 0;
-- Times the front camera saw another phone during the test
ALTER TABLE "QuizAttempt" ADD COLUMN "phoneCount" INTEGER NOT NULL DEFAULT 0;

-- When each learner pressed Start on a test
CREATE TABLE "QuizStart" (
    "quizId" INTEGER NOT NULL,
    "studentId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("quizId", "studentId"),
    CONSTRAINT "QuizStart_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "QuizStart_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "QuizStart_studentId_idx" ON "QuizStart"("studentId");
