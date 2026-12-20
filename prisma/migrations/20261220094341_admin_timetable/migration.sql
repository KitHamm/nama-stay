-- CreateEnum
CREATE TYPE "Attendance" AS ENUM ('PRESENT', 'ABSENT');

-- AlterTable
ALTER TABLE "BookingDog" ADD COLUMN     "attendance" "Attendance",
ADD COLUMN     "attendanceMarkedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ClassType" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WeeklySlot" ADD COLUMN     "archivedAt" TIMESTAMP(3);
