-- How many additional sessions a month a learner takes for each subject
ALTER TABLE "StudentSubject" ADD COLUMN "extraSessions" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "RegistrationSubject" ADD COLUMN "extraSessions" INTEGER NOT NULL DEFAULT 0;
