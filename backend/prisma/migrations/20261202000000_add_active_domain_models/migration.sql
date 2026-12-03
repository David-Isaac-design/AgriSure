-- Persist fields and records already used by active API, reputation, and event handlers.
ALTER TABLE "DeliveryManifest"
  ADD COLUMN "driverPhone" VARCHAR(255);

ALTER TABLE "NotificationPreference"
  ADD COLUMN "locale" VARCHAR(5) NOT NULL DEFAULT 'en';

CREATE TABLE "Reputation" (
  "id" SERIAL NOT NULL,
  "walletAddress" VARCHAR(255) NOT NULL,
  "trustScore" INTEGER NOT NULL DEFAULT 50,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Reputation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Reputation_walletAddress_key" ON "Reputation"("walletAddress");
CREATE INDEX "Reputation_trustScore_idx" ON "Reputation"("trustScore");

CREATE TABLE "TradeReview" (
  "id" VARCHAR(30) NOT NULL,
  "tradeId" VARCHAR(255) NOT NULL,
  "reviewerAddress" VARCHAR(255) NOT NULL,
  "revieweeAddress" VARCHAR(255) NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TradeReview_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TradeReview_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX "TradeReview_tradeId_reviewerAddress_key"
  ON "TradeReview"("tradeId", "reviewerAddress");
CREATE INDEX "TradeReview_revieweeAddress_createdAt_idx"
  ON "TradeReview"("revieweeAddress", "createdAt");
CREATE INDEX "TradeReview_tradeId_idx" ON "TradeReview"("tradeId");

CREATE TABLE "CooperativeMember" (
  "id" SERIAL NOT NULL,
  "cooperativeId" VARCHAR(255) NOT NULL,
  "walletAddress" VARCHAR(255) NOT NULL,
  "role" VARCHAR(32) NOT NULL DEFAULT 'MEMBER',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CooperativeMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CooperativeMember_cooperativeId_walletAddress_key"
  ON "CooperativeMember"("cooperativeId", "walletAddress");
CREATE INDEX "CooperativeMember_walletAddress_idx"
  ON "CooperativeMember"("walletAddress");

CREATE TABLE "FeeLedgerEntry" (
  "id" SERIAL NOT NULL,
  "tradeId" VARCHAR(255) NOT NULL,
  "eventType" VARCHAR(64) NOT NULL,
  "ledgerSequence" INTEGER NOT NULL,
  "contractId" VARCHAR(255) NOT NULL,
  "asset" VARCHAR(32) NOT NULL,
  "grossAmount" VARCHAR(100) NOT NULL,
  "feeAmount" VARCHAR(100) NOT NULL,
  "feeBps" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FeeLedgerEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FeeLedgerEntry_tradeId_eventType_ledgerSequence_key"
  ON "FeeLedgerEntry"("tradeId", "eventType", "ledgerSequence");
CREATE INDEX "FeeLedgerEntry_asset_createdAt_idx"
  ON "FeeLedgerEntry"("asset", "createdAt");
CREATE INDEX "FeeLedgerEntry_tradeId_idx" ON "FeeLedgerEntry"("tradeId");
