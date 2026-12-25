/** What a session is called: a special's own title, otherwise its class type's name. For database rows. */
export function sessionName(session: { title: string | null; classType: { name: string } }): string {
	return session.title ?? session.classType.name;
}

/** The same for the sessions the pages are given, where a special's own details sit under `special`. */
export function shownSessionName(session: { special?: { title: string }; classType: { name: string } }): string {
	return session.special?.title ?? session.classType.name;
}
