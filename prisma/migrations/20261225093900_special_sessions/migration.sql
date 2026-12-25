-- A session can be a special: no weekly slot, its own title, note and template link.
ALTER TABLE "ClassSession" ALTER COLUMN "weeklySlotId" DROP NOT NULL;
ALTER TABLE "ClassSession" ADD COLUMN "title" TEXT;
ALTER TABLE "ClassSession" ADD COLUMN "note" TEXT;
ALTER TABLE "ClassSession" ADD COLUMN "templateSlug" TEXT;

-- Nulls are distinct in Postgres, so only template specials are held to one per demo.
CREATE UNIQUE INDEX "ClassSession_demoSessionId_templateSlug_key" ON "ClassSession"("demoSessionId", "templateSlug");

-- A session has a weekly slot or a title, never both and never neither. Prisma can't express this.
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_slot_or_title_check" CHECK (("weeklySlotId" IS NULL) = ("title" IS NOT NULL));
