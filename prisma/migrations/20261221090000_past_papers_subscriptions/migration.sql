-- Learners who paid the registration fee keep their subjects without a subscription
ALTER TABLE "Student" ADD COLUMN "subscriptionExempt" BOOLEAN NOT NULL DEFAULT false;

-- Subscriptions start on 1 January 2027 (South African time): R50 for 3 subjects, R100 for 6, for 30 days
ALTER TABLE "Setting" ADD COLUMN "subscriptionsFrom" DATETIME;
ALTER TABLE "Setting" ADD COLUMN "subscription3Price" INTEGER NOT NULL DEFAULT 5000;
ALTER TABLE "Setting" ADD COLUMN "subscription6Price" INTEGER NOT NULL DEFAULT 10000;
ALTER TABLE "Setting" ADD COLUMN "subscriptionDays" INTEGER NOT NULL DEFAULT 30;
UPDATE "Setting" SET "subscriptionsFrom" = '2026-12-31T22:00:00.000Z';

-- Past papers on the public website
CREATE TABLE "PastPaper" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "province" TEXT,
    "grade" INTEGER,
    "subject" TEXT,
    "year" INTEGER,
    "session" TEXT,
    "paperUrl" TEXT,
    "memoUrl" TEXT,
    "paperFile" TEXT,
    "memoFile" TEXT,
    "addedById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PastPaper_grade_idx" ON "PastPaper"("grade");
CREATE INDEX "PastPaper_year_idx" ON "PastPaper"("year");

-- Links to the official papers on the national (DBE) and provincial department websites
INSERT INTO "PastPaper" ("title", "source", "province", "grade", "year", "session", "paperUrl", "addedById") VALUES
  ('2026 May/June NSC exam papers and memos', 'NATIONAL', NULL, 12, 2026, 'May/June', 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/2026MayJuneExamPapers.aspx', 'system'),
  ('2025 November NSC exam papers and memos', 'NATIONAL', NULL, 12, 2025, 'November', 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/2025NovemberExamPapers.aspx', 'system'),
  ('2024 May/June NSC exam papers and memos', 'NATIONAL', NULL, 12, 2024, 'May/June', 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/2024MayJuneExamPapers.aspx', 'system'),
  ('2023 November NSC exam papers and memos', 'NATIONAL', NULL, 12, 2023, 'November', 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/2023NSCNovemberpastpapers.aspx', 'system'),
  ('2023 May/June NSC exam papers and memos', 'NATIONAL', NULL, 12, 2023, 'May/June', 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/2023MayJuneExamPapers.aspx', 'system'),
  ('2021 NSC exam papers and memos', 'NATIONAL', NULL, 12, 2021, 'November', 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/2021NSCExamPapers.aspx', 'system'),
  ('All NSC past papers, every year', 'NATIONAL', NULL, 12, NULL, NULL, 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/NSCPastExaminationpapers.aspx', 'system'),
  ('Grade 11 exam papers and memos', 'NATIONAL', NULL, 11, NULL, NULL, 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/Grade11Exams.aspx', 'system'),
  ('Grade 10 exam papers and memos', 'NATIONAL', NULL, 10, NULL, NULL, 'https://www.education.gov.za/Curriculum/NationalSeniorCertificate%28NSC%29Examinations/Grade10Exams.aspx', 'system'),
  ('Grade 12 question papers and memos', 'PROVINCIAL', 'Western Cape', 12, NULL, NULL, 'https://westerncape.gov.za/education/documents?media_category=3263', 'system'),
  ('Grade 10 and 11 common papers and memos', 'PROVINCIAL', 'Western Cape', NULL, NULL, NULL, 'https://www.westerncape.gov.za/education/documents?media_category=8561', 'system'),
  ('2026 June Grade 12 exam papers and memos', 'PROVINCIAL', 'Eastern Cape', 12, 2026, 'May/June', 'https://ecexams.co.za/2026_MayJune_Gr_12_NSC_Eastern_Cape_Exams.htm', 'system'),
  ('2025 September Grade 12 preparatory exams', 'PROVINCIAL', 'Eastern Cape', 12, 2025, 'Preparatory', 'https://ecexams.co.za/2025_September_Gr_12_Preparatory_Exams.htm', 'system'),
  ('All Eastern Cape exam papers', 'PROVINCIAL', 'Eastern Cape', NULL, NULL, NULL, 'https://ecexams.co.za/', 'system');

-- Subscriptions paid with Paystack
CREATE TABLE "Subscription" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "studentId" TEXT NOT NULL,
    "subjectCount" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reference" TEXT NOT NULL,
    "paidAt" DATETIME,
    "startsAt" DATETIME,
    "expiresAt" DATETIME,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Subscription_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Subscription_reference_key" ON "Subscription"("reference");
CREATE INDEX "Subscription_studentId_idx" ON "Subscription"("studentId");

CREATE TABLE "SubscriptionSubject" (
    "subscriptionId" INTEGER NOT NULL,
    "subjectId" INTEGER NOT NULL,

    PRIMARY KEY ("subscriptionId", "subjectId"),
    CONSTRAINT "SubscriptionSubject_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SubscriptionSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Testimonials and star ratings, shown on the website once approved
CREATE TABLE "Testimonial" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "Testimonial_userId_key" ON "Testimonial"("userId");
CREATE INDEX "Testimonial_status_idx" ON "Testimonial"("status");
