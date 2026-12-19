-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "demoSessionId" TEXT NOT NULL,
    "classSessionId" TEXT NOT NULL,
    "ownerUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingDog" (
    "id" TEXT NOT NULL,
    "demoSessionId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "classSessionId" TEXT NOT NULL,
    "dogId" TEXT NOT NULL,

    CONSTRAINT "BookingDog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Booking_demoSessionId_ownerUserId_idx" ON "Booking"("demoSessionId", "ownerUserId");

-- CreateIndex
CREATE INDEX "Booking_classSessionId_idx" ON "Booking"("classSessionId");

-- CreateIndex
CREATE INDEX "Booking_ownerUserId_idx" ON "Booking"("ownerUserId");

-- CreateIndex
CREATE INDEX "BookingDog_demoSessionId_idx" ON "BookingDog"("demoSessionId");

-- CreateIndex
CREATE INDEX "BookingDog_bookingId_idx" ON "BookingDog"("bookingId");

-- CreateIndex
CREATE INDEX "BookingDog_dogId_idx" ON "BookingDog"("dogId");

-- CreateIndex
CREATE UNIQUE INDEX "BookingDog_classSessionId_dogId_key" ON "BookingDog"("classSessionId", "dogId");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingDog" ADD CONSTRAINT "BookingDog_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingDog" ADD CONSTRAINT "BookingDog_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingDog" ADD CONSTRAINT "BookingDog_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingDog" ADD CONSTRAINT "BookingDog_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "Dog"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
