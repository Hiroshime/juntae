ALTER TABLE "CommunityEmailSettings"
ADD COLUMN "scheduleEmailsEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "InviteEmailTemplate" (
  "communityId" UUID PRIMARY KEY REFERENCES "Community"("id") ON DELETE CASCADE,
  "subject" VARCHAR(160) NOT NULL,
  "body" TEXT NOT NULL
);
