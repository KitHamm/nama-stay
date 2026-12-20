export const ADMIN_PATH = "/admin";
export const ADMIN_CLASSES_PATH = "/admin/classes";
export const ADMIN_SCHEDULE_HREF = `${ADMIN_CLASSES_PATH}?tab=schedule`;

export function adminSessionPath(sessionId: string): string {
	return `/admin/sessions/${encodeURIComponent(sessionId)}`;
}

/** Every page a studio write changes: the admin pages and the public pages that show classes and sessions. */
export const STUDIO_PATHS = [ADMIN_PATH, ADMIN_CLASSES_PATH, "/", "/classes", "/timetable"] as const;
