import type { AdminClassType, AdminSlot } from "@/lib/dal/admin";

type SchedulePanelProps = { slots: AdminSlot[]; classTypes: AdminClassType[]; instructors: { id: string; name: string }[] };

/** The Weekly schedule tab. Its table and dialogs come in the next step; for now only the heading. */
export function SchedulePanel(props: SchedulePanelProps) {
	// The props are what the schedule table and its dialogs take in the next step.
	void props;
	return <h2 className="font-sans text-lg font-bold">Weekly schedule</h2>;
}
