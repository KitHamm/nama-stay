-- AlterEnum
ALTER TYPE "LoginAttemptKind" ADD VALUE 'CONTACT_SEND';

-- AlterTable
ALTER TABLE "LoginAttempt" ADD COLUMN     "demoSessionId" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "LoginAttempt_demoSessionId_createdAt_idx" ON "LoginAttempt"("demoSessionId", "createdAt");

-- AddForeignKey
ALTER TABLE "LoginAttempt" ADD CONSTRAINT "LoginAttempt_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
