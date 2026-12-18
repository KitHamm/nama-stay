// Temporary header: sign-in, sign-out and the role switch only. public-pages replaces it with the designed topbar and drawer.
import Image from "next/image";
import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { SwitchRoleButton } from "@/components/SwitchRoleButton";
import { getSignedInUser } from "@/lib/dal";

export async function SiteHeader() {
	const user = await getSignedInUser();
	return (
		<header className="border-b border-border bg-surface">
			<div className="mx-auto flex min-h-18 w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2">
				<Link href="/" className="mr-auto">
					<Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay" width={151} height={32} priority />
				</Link>
				{user ? (
					// The status text sits above the buttons on small screens and beside them from sm up.
					<div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
						<span className="text-sm text-ink-muted">Signed in as {user.role === "ADMIN" ? "studio admin" : "dog owner"}</span>
						<div className="flex flex-wrap items-center gap-2">
							<SwitchRoleButton currentRole={user.role} />
							<form action={signOutAction}>
								<Button type="submit" variant="secondary" size="sm">
									Sign out
								</Button>
							</form>
						</div>
					</div>
				) : (
					<ButtonLink href="/sign-in" size="sm">
						Sign in
					</ButtonLink>
				)}
			</div>
		</header>
	);
}
