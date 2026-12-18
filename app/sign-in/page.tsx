import type { Metadata } from "next";
import { SignInPanel } from "@/app/sign-in/_components/SignInPanel";
import { signInNotice } from "@/lib/auth/sign-in-notice";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Sign in" };

// Never redirects a signed-in visitor: the credentials view must survive the re-render after the create action sets
// the session cookie.
export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
	const params = await searchParams;
	const notice = signInNotice(params);
	const next = typeof params.next === "string" ? params.next : undefined;
	return (
		<main className="flex-1">
			<PageHeader
				eyebrow="Sign in"
				title="Try the demo"
				lead="This is a demo with no registration. Create your own demo account, which lasts 24 hours, or sign in with one you already have."
			/>
			<div className="mx-auto w-full max-w-narrow px-5 pb-16">
				<SignInPanel next={next} notice={notice} />
			</div>
		</main>
	);
}
