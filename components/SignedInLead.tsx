type SignedInLeadProps = { name?: string | null; email?: string | null };

/** The "Signed in as ..." lead shared by the account and admin pages, for PageHeader's lead. */
export function SignedInLead({ name, email }: SignedInLeadProps) {
	return (
		<>
			Signed in as {name} ({email}).
		</>
	);
}
