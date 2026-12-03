-- Parents who sign up themselves wait for an admin to approve them.
-- Every existing account is already approved.
ALTER TABLE "User" ADD COLUMN "approved" BOOLEAN NOT NULL DEFAULT true;
