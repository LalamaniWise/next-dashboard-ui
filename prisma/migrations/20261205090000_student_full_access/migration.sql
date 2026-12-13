-- Demo accounts that see every grade's and subject's content and are
-- never billed. A plain ADD COLUMN, safe on Turso.
ALTER TABLE "Student" ADD COLUMN "fullAccess" BOOLEAN NOT NULL DEFAULT false;
