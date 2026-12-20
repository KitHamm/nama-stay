import { ContactForm } from "@/app/contact/_components/ContactForm";
import { StudioDetails } from "@/app/contact/_components/StudioDetails";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PageHeader } from "@/components/ui/PageHeader";
import { signInReturnPath } from "@/lib/auth/landing";
import { CONTACT_PATH } from "@/lib/contact/contact-form";
import { studioStructuredData } from "@/lib/content/contact";
import { getSignedInUser } from "@/lib/dal";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
	title: "Contact",
	description: "Write to the Nama-Stay studio about a class, a nervous dog or a very large one. The studio's address, hours and details.",
	path: CONTACT_PATH,
});

/**
 * Public, so anyone can read the studio details. Only a signed-in visitor gets the form, because a send lands in their
 * demo session's inbox; a signed-out visitor is asked to sign in first.
 */
export default async function ContactPage() {
	const user = await getSignedInUser();
	return (
		<>
			{/* JSON.stringify doesn't escape "<", so a "</script>" in a value could end the tag early (Next.js JSON-LD guide). */}
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{ __html: JSON.stringify(studioStructuredData()).replace(/</g, "\\u003c") }}
			/>
			<PageHeader
				eyebrow="Contact"
				title="Write to the studio"
				lead="Questions about a class, a nervous dog or a very large one. We read everything."
			/>
			<div className="mx-auto grid w-full max-w-6xl items-start gap-12 px-5 pb-16 md:grid-cols-2">
				<div className="min-w-0">
					{user ? (
						<ContactForm initialEmail={user.email ?? ""} />
					) : (
						<AlertBanner tone="info" title="Sign in to use the contact form." live={false}>
							<p>In this demo, messages go to your demo inbox, which needs a demo session. Signing in is one click.</p>
							<p className="pt-2">
								<ButtonLink href={signInReturnPath(CONTACT_PATH)}>Sign in</ButtonLink>
							</p>
						</AlertBanner>
					)}
				</div>
				<StudioDetails />
			</div>
		</>
	);
}
