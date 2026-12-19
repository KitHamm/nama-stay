-- CreateTable
CREATE TABLE "DemoEmail" (
    "id" TEXT NOT NULL,
    "demoSessionId" TEXT NOT NULL,
    "fromName" TEXT NOT NULL,
    "fromAddress" TEXT NOT NULL,
    "toName" TEXT NOT NULL,
    "toAddress" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "paragraphs" TEXT[],
    "signOff" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DemoEmail_demoSessionId_sentAt_idx" ON "DemoEmail"("demoSessionId", "sentAt");

-- AddForeignKey
ALTER TABLE "DemoEmail" ADD CONSTRAINT "DemoEmail_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
