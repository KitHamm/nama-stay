-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "demoSessionId" TEXT NOT NULL,
    "classSessionId" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "dogId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "holdExpiresAt" TIMESTAMP(3),

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WaitlistEntry_demoSessionId_ownerUserId_idx" ON "WaitlistEntry"("demoSessionId", "ownerUserId");

-- CreateIndex
CREATE INDEX "WaitlistEntry_ownerUserId_idx" ON "WaitlistEntry"("ownerUserId");

-- CreateIndex
CREATE INDEX "WaitlistEntry_dogId_idx" ON "WaitlistEntry"("dogId");

-- CreateIndex
CREATE INDEX "WaitlistEntry_holdExpiresAt_idx" ON "WaitlistEntry"("holdExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_classSessionId_dogId_key" ON "WaitlistEntry"("classSessionId", "dogId");

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "Dog"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
