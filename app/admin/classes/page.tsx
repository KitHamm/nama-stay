import type { Metadata } from "next";
import { AdminHeader } from "@/app/admin/_components/AdminHeader";
import { AdminNoticeProvider } from "@/app/admin/classes/_components/AdminNotice";
import { ClassTypesPanel } from "@/app/admin/classes/_components/ClassTypesPanel";
import { SchedulePanel } from "@/app/admin/classes/_components/SchedulePanel";
import { Tabs } from "@/components/ui/Tabs";
import { ADMIN_CLASSES_PATH } from "@/lib/admin/paths";
import { listAdminClassTypes, listAdminInstructors, listAdminSlots } from "@/lib/dal/admin";
import { requireAdminPage } from "@/lib/dal";

export const metadata: Metadata = { title: "Classes and schedule" };

export default async function AdminClassesPage({ searchParams }: PageProps<"/admin/classes">) {
	await requireAdminPage(ADMIN_CLASSES_PATH);
	const [params, classTypes, slots, instructors] = await Promise.all([
		searchParams,
		listAdminClassTypes(),
		listAdminSlots(),
		listAdminInstructors(),
	]);
	const initialTab = params.tab === "schedule" ? "schedule" : "types";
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
						]}
					/>
				</AdminNoticeProvider>
			</div>
		</>
	);
}
