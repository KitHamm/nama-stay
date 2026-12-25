import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminHeader } from "@/app/admin/_components/AdminHeader";
import { AdminNoticeProvider } from "@/app/admin/_components/AdminNotice";
import { ClassTypesPanel } from "@/app/admin/classes/_components/ClassTypesPanel";
import { SchedulePanel } from "@/app/admin/classes/_components/SchedulePanel";
import { SpecialsPanel } from "@/app/admin/classes/_components/SpecialsPanel";
import { Tabs } from "@/components/ui/Tabs";
import { ADMIN_CLASSES_PATH } from "@/lib/admin/paths";
import { getSpecialDateRange, listAdminClassTypes, listAdminInstructors, listAdminSlots, listAdminSpecials } from "@/lib/dal/admin";
import { requireAdminPage } from "@/lib/dal";

export const metadata: Metadata = { title: "Classes and schedule" };

export default async function AdminClassesPage({ searchParams }: PageProps<"/admin/classes">) {
	await requireAdminPage(ADMIN_CLASSES_PATH);
	// The specials' upcoming list and date range depend on the current time, so the page renders per request.
	await connection();
	const now = new Date();
	const [params, classTypes, slots, instructors, specials, dateRange] = await Promise.all([
		searchParams,
		listAdminClassTypes(),
		listAdminSlots(),
		listAdminInstructors(),
		listAdminSpecials(now),
		getSpecialDateRange(now),
	]);
	const initialTab = params.tab === "schedule" ? "schedule" : params.tab === "specials" ? "specials" : "types";
	return (
		<>
			<AdminHeader title="Classes and schedule" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<AdminNoticeProvider>
					<Tabs
						label="Classes and schedule"
						param="tab"
						initialId={initialTab}
						items={[
							{ id: "types", label: "Class types", panel: <ClassTypesPanel classTypes={classTypes} /> },
							{
								id: "schedule",
								label: "Weekly schedule",
								panel: <SchedulePanel slots={slots} classTypes={classTypes} instructors={instructors} />,
							},
							{
								id: "specials",
								label: "Special sessions",
								panel: (
									<SpecialsPanel
										specials={specials}
										classTypes={classTypes}
										instructors={instructors}
										dateRange={dateRange}
									/>
								),
							},
						]}
					/>
				</AdminNoticeProvider>
			</div>
		</>
	);
}
