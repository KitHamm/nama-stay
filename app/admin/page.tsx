import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminHeader } from "@/app/admin/_components/AdminHeader";
import { AdminSessionLink } from "@/app/admin/_components/AdminSessionLink";
import { WeekPager } from "@/app/admin/_components/WeekPager";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { CalendarIcon } from "@/components/ui/icons";
import { ADMIN_CLASSES_PATH, ADMIN_PATH, ADMIN_SCHEDULE_HREF } from "@/lib/admin/paths";
import { buildAdminWeek, resolveAdminWeek, weekBounds, weekWithinRange } from "@/lib/admin/week";
import { getAdminSessionRange, listAdminWeekSessions } from "@/lib/dal/admin";
import { requireAdminPage } from "@/lib/dal";

export const metadata: Metadata = { title: "Timetable" };

export default async function AdminTimetablePage({ searchParams }: PageProps<"/admin">) {
	await requireAdminPage(ADMIN_PATH);
	// The week and "past" depend on the clock, so the page renders per request.
	await connection();
	const now = new Date();
	const [params, range] = await Promise.all([searchParams, getAdminSessionRange()]);
	const week = resolveAdminWeek(params.week, now, range);
	// The week read is cut to the demo's own session range, so it never reads past the sessions the range check found.
	const within = weekWithinRange(weekBounds(week.start), range);
	const days = buildAdminWeek(within ? await listAdminWeekSessions(within.from, within.to) : [], week.start);
	const total = days.reduce((count, day) => count + day.sessions.length, 0);
	return (
		<>
			<AdminHeader title="Timetable">
				<div className="flex flex-wrap gap-2">
					<ButtonLink href={ADMIN_SCHEDULE_HREF} variant="secondary" size="sm">
						Edit weekly schedule
					</ButtonLink>
					<ButtonLink href={ADMIN_CLASSES_PATH} variant="secondary" size="sm">
						Class types
					</ButtonLink>
				</div>
			</AdminHeader>
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<WeekPager week={week} />
				{total === 0 ? (
					<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="No sessions this week" />
				) : (
					<div className="grid gap-4 lg:grid-cols-7 lg:gap-2.5">
						{days.map((day) => (
							<section key={day.key} aria-labelledby={`admin-day-${day.key}`} className="grid min-w-0 content-start gap-2">
								<h2 id={`admin-day-${day.key}`} className="font-sans text-sm font-bold">
									{day.label}
								</h2>
								{day.sessions.length > 0 ? (
									day.sessions.map((session) => (
										<AdminSessionLink
											key={session.id}
											session={session}
											past={session.startsAt.getTime() <= now.getTime()}
										/>
									))
								) : (
									<p className="text-sm text-ink-muted">None</p>
								)}
							</section>
						))}
					</div>
				)}
			</div>
		</>
	);
}
