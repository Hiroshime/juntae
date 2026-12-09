-- CreateTable
CREATE TABLE "SecretSantaDraw" (
    "id" UUID NOT NULL,
    "communityId" UUID NOT NULL,
    "createdById" UUID,
    "createdByName" VARCHAR(160) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "registrationClosesAt" TIMESTAMPTZ(6) NOT NULL,
    "timezone" VARCHAR(64) NOT NULL,
    "drawnAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SecretSantaDraw_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecretSantaParticipant" (
    "id" UUID NOT NULL,
    "drawId" UUID NOT NULL,
    "userId" UUID,
    "name" VARCHAR(160) NOT NULL,
    "joinedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecretSantaParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecretSantaAssignment" (
    "id" UUID NOT NULL,
    "drawId" UUID NOT NULL,
    "giverId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,

    CONSTRAINT "SecretSantaAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SecretSantaDraw_communityId_createdAt_id_idx" ON "SecretSantaDraw"("communityId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "SecretSantaDraw_createdById_idx" ON "SecretSantaDraw"("createdById");

-- CreateIndex
CREATE INDEX "SecretSantaParticipant_userId_idx" ON "SecretSantaParticipant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaParticipant_drawId_userId_key" ON "SecretSantaParticipant"("drawId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaParticipant_id_drawId_key" ON "SecretSantaParticipant"("id", "drawId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaAssignment_drawId_giverId_key" ON "SecretSantaAssignment"("drawId", "giverId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaAssignment_drawId_recipientId_key" ON "SecretSantaAssignment"("drawId", "recipientId");

-- AddForeignKey
ALTER TABLE "SecretSantaDraw" ADD CONSTRAINT "SecretSantaDraw_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaDraw" ADD CONSTRAINT "SecretSantaDraw_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaParticipant" ADD CONSTRAINT "SecretSantaParticipant_drawId_fkey" FOREIGN KEY ("drawId") REFERENCES "SecretSantaDraw"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaParticipant" ADD CONSTRAINT "SecretSantaParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaAssignment" ADD CONSTRAINT "SecretSantaAssignment_drawId_fkey" FOREIGN KEY ("drawId") REFERENCES "SecretSantaDraw"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaAssignment" ADD CONSTRAINT "SecretSantaAssignment_giverId_drawId_fkey" FOREIGN KEY ("giverId", "drawId") REFERENCES "SecretSantaParticipant"("id", "drawId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaAssignment" ADD CONSTRAINT "SecretSantaAssignment_recipientId_drawId_fkey" FOREIGN KEY ("recipientId", "drawId") REFERENCES "SecretSantaParticipant"("id", "drawId") ON DELETE CASCADE ON UPDATE CASCADE;


-- Every gift has different givers and recipients. Composite foreign keys also enforce the draw boundary.
ALTER TABLE "SecretSantaAssignment" ADD CONSTRAINT "SecretSantaAssignment_not_self_check" CHECK ("giverId" <> "recipientId");
ALTER TABLE "SecretSantaDraw" ADD CONSTRAINT "SecretSantaDraw_after_deadline_check" CHECK ("drawnAt" IS NULL OR "drawnAt" >= "registrationClosesAt");
