import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { pageMetadata } from "@/lib/site/metadata";
import { sourceCodeUrl } from "@/lib/site/source-code";

export const metadata = pageMetadata({
	title: "Demo notice and privacy",
	description: "Nama-Stay is a fictional demo. What this site stores, what it does not, and how to start fresh.",
	path: "/demo-notice",
});

/** What the demo really keeps and does not keep. The source section appears only when SOURCE_CODE_URL is set. */
export default function DemoNoticePage() {
	const source = sourceCodeUrl();
	return (
		<>
			<PageHeader eyebrow="Demo notice and privacy" title="This is a fictional demo" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<div className="grid max-w-2xl gap-4">
					<p className="text-lg">
						Nama-Stay is not a real business. It is a portfolio project showing how a small booking site can be designed and
						built.
					</p>

					<h2 className="mt-6 text-2xl">What is stored</h2>
					<ul className="grid list-disc gap-1.5 pl-5">
						<li>
							Your demo’s two logins, a dog owner and a studio admin. They share one password, which is stored only as a
							bcrypt hash. The password itself is shown to you once, when the demo is created.
						</li>
						<li>
							A keyed hash of the IP address that created the demo, never the address itself. It limits how many demos one
							visitor can create.
						</li>
						<li>
							Short-lived sign-in throttle records (the email typed and the same kind of IP hash), kept for about 15 minutes
							to slow down repeated failed sign-ins.
						</li>
						<li>The sandbox data you create while you look around your demo studio.</li>
						<li>All of a demo’s data is deleted 24 hours after the demo is created.</li>
					</ul>
					<p>Please do not enter real personal details.</p>

					<h2 className="mt-6 text-2xl">What is not stored</h2>
					<ul className="grid list-disc gap-1.5 pl-5">
						<li>No tracking, analytics or advertising cookies. The only cookies are the ones signing in needs.</li>
						<li>No real emails are sent.</li>
						<li>No photos are uploaded.</li>
					</ul>

					{source ? (
						<>
							<h2 className="mt-6 text-2xl">Source code</h2>
							<p>
								The full source is public.{" "}
								<a href={source} rel="noopener">
									View the source code
								</a>
								.
							</p>
						</>
					) : null}

					<h2 className="mt-6 text-2xl">Start again</h2>
					<p>
						A demo deletes itself 24 hours after it is created. To start fresh sooner, sign out and create a new demo from{" "}
						<Link href="/sign-in">Sign in</Link>.
					</p>
				</div>
			</div>
		</>
	);
}
