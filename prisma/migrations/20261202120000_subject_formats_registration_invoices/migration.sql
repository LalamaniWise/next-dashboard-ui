-- Written by hand without table rebuilds: Turso enforces foreign keys on
-- every statement, so dropping and recreating Subject would cascade-delete
-- the rows that point at it.

-- Subjects list the lesson types they're offered as, instead of one
-- online / in person / both setting
ALTER TABLE "Subject" ADD COLUMN "formats" TEXT NOT NULL DEFAULT 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL';
UPDATE "Subject" SET "formats" = CASE "delivery"
    WHEN 'ONLINE' THEN 'ONLINE'
    WHEN 'PHYSICAL' THEN 'GROUP,ONE_ON_ONE,HOUSE_CALL'
    ELSE 'ONLINE,GROUP,ONE_ON_ONE,HOUSE_CALL'
END;
ALTER TABLE "Subject" DROP COLUMN "delivery";

-- CreateTable
CREATE TABLE "RegistrationInvoice" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "registrationId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "issueDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" DATETIME NOT NULL,
    "total" INTEGER NOT NULL,
    CONSTRAINT "RegistrationInvoice_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "StudentRegistration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RegistrationInvoiceLine" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoiceId" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    CONSTRAINT "RegistrationInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "RegistrationInvoice" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationInvoice_registrationId_key" ON "RegistrationInvoice"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationInvoice_number_key" ON "RegistrationInvoice"("number");

-- CreateIndex
CREATE UNIQUE INDEX "RegistrationInvoice_token_key" ON "RegistrationInvoice"("token");

-- CreateIndex
CREATE INDEX "RegistrationInvoiceLine_invoiceId_idx" ON "RegistrationInvoiceLine"("invoiceId");
