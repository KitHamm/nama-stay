-- CreateTable
CREATE TABLE "Dog" (
    "id" TEXT NOT NULL,
    "demoSessionId" TEXT NOT NULL,
    "ownerUserId" TEXT,
    "ownerName" TEXT,
    "name" TEXT NOT NULL,
    "breed" TEXT NOT NULL,
    "ageYears" INTEGER NOT NULL,
    "notes" TEXT,
    "avatar" INTEGER NOT NULL,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Dog_demoSessionId_ownerUserId_createdAt_idx" ON "Dog"("demoSessionId", "ownerUserId", "createdAt");

-- CreateIndex
CREATE INDEX "Dog_ownerUserId_idx" ON "Dog"("ownerUserId");

-- AddForeignKey
ALTER TABLE "Dog" ADD CONSTRAINT "Dog_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dog" ADD CONSTRAINT "Dog_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
