import Image from "next/image";
import Link from "next/link";
import { FooterByPath } from "@/components/FooterByPath";
import { getSignedInUser } from "@/lib/dal";
import type { Role } from "@/lib/prisma";
import { FOOTER_STUDIO_LINKS, footerAccountLinks } from "@/lib/site/navigation";
import { sourceCodeUrl } from "@/lib/site/source-code";

// Every link on the ink footer sets its own colour, as the base link colour would vanish on the background.
// The focus outline is set to the surface colour too: the global blue focus ring is almost invisible on ink.
const LINK = "text-surface hover:text-surface-raised focus-visible:outline-surface";
const COLUMN_HEADING = "mb-3 font-sans text-xs font-semibold tracking-eyebrow text-on-ink-muted uppercase";

/** The footer on every page, with the compact variant on admin pages. The source link shows only when configured. */
export async function SiteFooter() {
	const user = await getSignedInUser();
	const role: Role | null = user?.role ?? null;
	const source = sourceCodeUrl();
	return <FooterByPath full={<FullFooter role={role} source={source} />} compact={<CompactFooter source={source} />} />;
}

function FullFooter({ role, source }: { role: Role | null; source: string | null }) {
	return (
		<footer className="mt-16 bg-ink pt-12 pb-8 text-surface">
			<div className="mx-auto w-full max-w-6xl px-5">
				<div className="grid gap-8 md:grid-cols-4">
					<div className="grid content-start gap-4">
						<Link href="/" className="focus-visible:outline-surface">
							<Image src="/brand/nama-stay-lockup-on-dark.svg" alt="Nama-Stay, home" width={151} height={32} />
						</Link>
						<p className="text-sm text-on-ink-muted">Sit. Stay. Stretch.</p>
						<p className="text-sm text-on-ink-muted">
							Nama-Stay is a fictional yoga studio for dogs, built as a portfolio demo.
						</p>
					</div>
					<div>
						<h2 className={COLUMN_HEADING}>Studio</h2>
						<ul className="grid gap-0.5">
							{FOOTER_STUDIO_LINKS.map((link) => (
								<li key={link.href}>
									<Link href={link.href} className={`inline-flex min-h-10 items-center ${LINK}`}>
										{link.label}
									</Link>
								</li>
							))}
						</ul>
					</div>
					<div>
						<h2 className={COLUMN_HEADING}>Account</h2>
						<ul className="grid gap-0.5">
							{footerAccountLinks(role).map((link) => (
								<li key={link.href}>
									<Link href={link.href} className={`inline-flex min-h-10 items-center ${LINK}`}>
										{link.label}
									</Link>
								</li>
							))}
						</ul>
					</div>
					<div>
						<h2 className={COLUMN_HEADING}>Find us (not really)</h2>
						<p className="text-sm text-on-ink-muted">
							The Old Maltings, Harbour Lane
							<br />
							Tuesday to Sunday, 09:00 to 19:00
							<br />
							<a href="mailto:hello@nama-stay.example" className={LINK}>
								hello@nama-stay.example
							</a>{" "}
							(not a real address)
						</p>
					</div>
				</div>
				<div className="mt-10 border-t border-surface/20 pt-5">
					<p className="text-sm text-on-ink-muted">
						<strong className="text-surface">This is a fictional demo.</strong> No real studio, classes or dogs. Nothing is
						emailed and no tracking is used.{" "}
						<Link href="/demo-notice" className={LINK}>
							Demo notice
						</Link>
						{source ? (
							<>
								{" · "}
								<a href={source} rel="noopener" className={LINK}>
									View the source code
								</a>
							</>
						) : null}
					</p>
				</div>
			</div>
		</footer>
	);
}

function CompactFooter({ source }: { source: string | null }) {
	return (
		<footer className="mt-12 bg-ink py-6 text-surface">
			<div className="mx-auto w-full max-w-6xl px-5">
				<p className="text-sm text-on-ink-muted">
					Nama-Stay is a fictional demo.{" "}
					<Link href="/demo-notice" className={LINK}>
						Demo notice
					</Link>
					{source ? (
						<>
							{" · "}
							<a href={source} rel="noopener" className={LINK}>
								Source code
							</a>
						</>
					) : null}
				</p>
			</div>
		</footer>
	);
}
