-- AlterTable
ALTER TABLE "Student" ADD COLUMN "hideFromLeaderboard" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PastPaper" ADD COLUMN "practiceStatus" TEXT;
ALTER TABLE "PastPaper" ADD COLUMN "practiceError" TEXT;
ALTER TABLE "PastPaper" ADD COLUMN "practiceUpdatedAt" DATETIME;

-- CreateTable
CREATE TABLE "PracticeQuestion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "paperId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "question" TEXT NOT NULL,
    "options" TEXT NOT NULL,
    "answer" INTEGER NOT NULL,
    "explanation" TEXT,
    CONSTRAINT "PracticeQuestion_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "PastPaper" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PracticeAttempt" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "paperId" INTEGER NOT NULL,
    "studentId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PracticeAttempt_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "PastPaper" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeAttempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TutorMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "studentId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "hasImage" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TutorMessage_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "PracticeQuestion_paperId_position_idx" ON "PracticeQuestion"("paperId", "position");

-- CreateIndex
CREATE INDEX "PracticeAttempt_studentId_createdAt_idx" ON "PracticeAttempt"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "PracticeAttempt_paperId_idx" ON "PracticeAttempt"("paperId");

-- CreateIndex
CREATE INDEX "TutorMessage_studentId_createdAt_idx" ON "TutorMessage"("studentId", "createdAt");
