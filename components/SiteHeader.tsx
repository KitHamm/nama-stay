import Image from "next/image";
import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { SwitchRoleButton } from "@/components/SwitchRoleButton";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { MobileMenu } from "@/components/MobileMenu";
import { NavLinks } from "@/components/NavLinks";
import { getSignedInUser } from "@/lib/dal";
import { navFor } from "@/lib/site/navigation";

/** The designed topbar: the logo, the role's links, the desktop actions, and the drawer below lg. */
export async function SiteHeader() {
	const user = await getSignedInUser();
	const role = user?.role ?? null;
	const links = navFor(role);
	// The design names the person; a demo login always has a name, the role is a fallback.
	const name = user ? (user.name ?? (role === "ADMIN" ? "Studio admin" : "Dog owner")) : null;
	return (
		<header className={`border-b border-border ${role === "ADMIN" ? "bg-surface-raised" : "bg-surface"}`}>
			<div className="mx-auto flex min-h-18 w-full max-w-6xl items-center gap-6 px-5">
				<Link href="/" className="mr-auto">
					<Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay, home" width={151} height={32} />
				</Link>
				<NavLinks links={links} label="Main" variant="bar" />
				<div className="hidden items-center gap-2 lg:flex">
					{user ? (
						<>
							<span className="pr-2 text-sm text-ink-muted">{name}</span>
							<SwitchRoleButton currentRole={user.role} />
							<form action={signOutAction}>
								<Button type="submit" variant="secondary" size="sm">
									Sign out
								</Button>
							</form>
						</>
					) : (
						<ButtonLink href="/sign-in" size="sm">
							Sign in
						</ButtonLink>
					)}
				</div>
				{/* Remounts when the visitor changes (sign out, role switch), so an open drawer never shows the old login. */}
				<MobileMenu key={user?.id ?? "signed-out"}>
					<NavLinks links={links} label="Menu" variant="drawer" />
					<div className="mt-auto grid gap-3 border-t border-border px-5 py-4">
						{user ? (
							<>
								<p className="text-sm text-ink-muted">Signed in as {name}</p>
								<SwitchRoleButton currentRole={user.role} block />
								<form action={signOutAction}>
									<Button type="submit" variant="secondary" block>
										Sign out
									</Button>
								</form>
							</>
						) : (
							<ButtonLink href="/sign-in" block>
								Sign in
							</ButtonLink>
						)}
					</div>
				</MobileMenu>
			</div>
		</header>
	);
}
