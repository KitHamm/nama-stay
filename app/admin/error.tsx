"use client";

import { usePathname } from "next/navigation";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ADMIN_CLASSES_PATH, ADMIN_PATH } from "@/lib/admin/paths";
import { SITE_NAME } from "@/lib/site/metadata";
import { AdminHeader } from "@/app/admin/_components/AdminHeader";

// The admin boundary, modelled on the inbox's. "Back to timetable" only shows away from the timetable: on the timetable
// itself it would point at the page that just failed. Nothing about the error is shown or logged here: instrumentation.ts
// logs it on the server.
// The heading names the admin page that failed, so it matches the navigation. Any other path falls back to the studio name.
function headingFor(pathname: string | null): string {
	if (pathname?.startsWith(ADMIN_CLASSES_PATH)) return "Classes and schedule";
	if (pathname === ADMIN_PATH || pathname?.startsWith(`${ADMIN_PATH}/sessions/`)) return "Timetable";
	return SITE_NAME;
}

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
	const pathname = usePathname();
	const onTimetable = pathname === ADMIN_PATH;
	return (
		<>
			<AdminHeader title={headingFor(pathname)} />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<AlertBanner tone="error" title="We could not load this page.">
					<div className="flex flex-wrap gap-3 pt-1.5">
						<Button variant="secondary" size="sm" onClick={() => retry()}>
							Try again
						</Button>
						{onTimetable ? null : (
							<ButtonLink href={ADMIN_PATH} variant="secondary" size="sm">
								Back to timetable
							</ButtonLink>
						)}
					</div>
				</AlertBanner>
			</div>
		</>
	);
}
