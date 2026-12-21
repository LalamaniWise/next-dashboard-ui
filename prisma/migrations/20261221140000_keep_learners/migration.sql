-- Referrals: each learner's invite code, who invited them, and free days earned
ALTER TABLE "Student" ADD COLUMN "referralCode" TEXT;
ALTER TABLE "Student" ADD COLUMN "referredById" TEXT;
ALTER TABLE "Student" ADD COLUMN "bonusDays" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "Student_referralCode_key" ON "Student"("referralCode");
ALTER TABLE "StudentRegistration" ADD COLUMN "referredByCode" TEXT;
ALTER TABLE "Setting" ADD COLUMN "referralBonusDays" INTEGER NOT NULL DEFAULT 7;

-- Promo codes
CREATE TABLE "PromoCode" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "percentOff" INTEGER NOT NULL,
    "maxUses" INTEGER,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" DATETIME,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PromoCode_code_key" ON "PromoCode"("code");

-- Auto-renew with Paystack's saved card, and promo discounts
ALTER TABLE "Subscription" ADD COLUMN "autoRenew" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Subscription" ADD COLUMN "authorizationCode" TEXT;
ALTER TABLE "Subscription" ADD COLUMN "cardLabel" TEXT;
ALTER TABLE "Subscription" ADD COLUMN "payerEmail" TEXT;
ALTER TABLE "Subscription" ADD COLUMN "renewedFromId" INTEGER;
ALTER TABLE "Subscription" ADD COLUMN "promoCodeId" INTEGER REFERENCES "PromoCode" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD COLUMN "discount" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "Subscription_renewedFromId_key" ON "Subscription"("renewedFromId");
