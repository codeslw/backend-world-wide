-- Visitors of the public site and what they are looking for.
--
-- A visitor is a browser, known by a random key in an HttpOnly cookie of which
-- only the hash is kept here. The quick form's answers belong to the visitor
-- until the person signs up; then they are copied to the account.
-- edu-crm reads visitors through GET /crm/visitors in the order of "changedAt".

CREATE TABLE "visitors" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'GUEST',
    "userId" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sessionCount" INTEGER NOT NULL DEFAULT 1,
    "locale" TEXT,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "timezone" TEXT,
    "source" TEXT NOT NULL DEFAULT 'direct',
    "referrerHost" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "landingPath" TEXT,
    "lastSource" TEXT,
    "quizShownAt" TIMESTAMP(3),
    "quizStartedAt" TIMESTAMP(3),
    "quizStep" INTEGER NOT NULL DEFAULT 0,
    "quizCompletedAt" TIMESTAMP(3),
    "quizDismissedAt" TIMESTAMP(3),
    "quizDismissals" INTEGER NOT NULL DEFAULT 0,
    "matchesViewedAt" TIMESTAMP(3),
    "requestedAt" TIMESTAMP(3),
    "signedUpAt" TIMESTAMP(3),
    "signedInAt" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3),
    "matchResult" JSONB,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "visitors_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "visitors_kind_check" CHECK ("kind" IN ('GUEST', 'CLIENT', 'STAFF'))
);

CREATE TABLE "study_preferences" (
    "id" TEXT NOT NULL,
    "visitorId" TEXT,
    "userId" TEXT,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "step" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_preferences_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "study_preferences_owner_check" CHECK (("visitorId" IS NULL) <> ("userId" IS NULL))
);

CREATE TABLE "visitor_interests" (
    "visitorId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visitor_interests_pkey" PRIMARY KEY ("visitorId", "universityId")
);

CREATE TABLE "visitor_days" (
    "visitorId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "sessions" INTEGER NOT NULL DEFAULT 1,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "visitor_days_pkey" PRIMARY KEY ("visitorId", "day")
);

ALTER TABLE "mini_applications" ADD COLUMN "visitorId" TEXT;

CREATE UNIQUE INDEX "visitors_tokenHash_key" ON "visitors"("tokenHash");
CREATE INDEX "visitors_userId_idx" ON "visitors"("userId");
CREATE INDEX "visitors_changedAt_id_idx" ON "visitors"("changedAt", "id");
CREATE INDEX "visitors_lastSeenAt_idx" ON "visitors"("lastSeenAt");
CREATE UNIQUE INDEX "study_preferences_visitorId_key" ON "study_preferences"("visitorId");
CREATE UNIQUE INDEX "study_preferences_userId_key" ON "study_preferences"("userId");
CREATE INDEX "visitor_interests_universityId_idx" ON "visitor_interests"("universityId");
CREATE INDEX "visitor_days_day_idx" ON "visitor_days"("day");
CREATE INDEX "mini_applications_visitorId_idx" ON "mini_applications"("visitorId");

ALTER TABLE "visitors" ADD CONSTRAINT "visitors_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "study_preferences" ADD CONSTRAINT "study_preferences_visitorId_fkey"
  FOREIGN KEY ("visitorId") REFERENCES "visitors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_preferences" ADD CONSTRAINT "study_preferences_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "visitor_interests" ADD CONSTRAINT "visitor_interests_visitorId_fkey"
  FOREIGN KEY ("visitorId") REFERENCES "visitors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "visitor_interests" ADD CONSTRAINT "visitor_interests_universityId_fkey"
  FOREIGN KEY ("universityId") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "visitor_days" ADD CONSTRAINT "visitor_days_visitorId_fkey"
  FOREIGN KEY ("visitorId") REFERENCES "visitors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mini_applications" ADD CONSTRAINT "mini_applications_visitorId_fkey"
  FOREIGN KEY ("visitorId") REFERENCES "visitors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Every change of a visitor moves it to the end of what edu-crm still has to
-- read. clock_timestamp() and not now(): the time of the change, not of the
-- start of its transaction.
CREATE FUNCTION visitors_stamp() RETURNS trigger AS $$
BEGIN
  NEW."changedAt" := clock_timestamp() AT TIME ZONE 'UTC';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER visitors_stamp BEFORE INSERT OR UPDATE ON "visitors"
  FOR EACH ROW EXECUTE FUNCTION visitors_stamp();
