"use client";

import { useActionState } from "react";
import { createDemoAccount } from "@/app/actions/auth";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Divider } from "@/components/ui/Divider";
import type { ActionPayloadResponse } from "@kithamm/action-response";
import type { DemoCredentials as DemoCredentialsValues } from "@/lib/demo/create-demo-session";
import { safeNextPath } from "@/lib/auth/landing";
import type { SignInNotice } from "@/lib/auth/sign-in-notice";
import { CreateDemoCard } from "@/app/sign-in/_components/CreateDemoCard";
import { DemoCredentials } from "@/app/sign-in/_components/DemoCredentials";
import { SignInForm } from "@/app/sign-in/_components/SignInForm";

type SignInPanelProps = { next?: string; notice: SignInNotice | null };

export function SignInPanel({ next, notice }: SignInPanelProps) {
	const [demo, createAction, creating] = useActionState<ActionPayloadResponse<DemoCredentialsValues> | undefined>(
		createDemoAccount,
		undefined,
	);
	// Once created, the show-once credentials replace the page's form and cards.
	// The new owner is signed in by the create action, so the owner check is the right one for the return path.
	const ownerReturn = safeNextPath(next, "OWNER");
	if (demo?.ok) return <DemoCredentials credentials={demo.payload} continueHref={ownerReturn ?? undefined} />;
	return (
		<>
			{notice ? <AlertBanner tone={notice.tone} title={notice.title} live={false} className="mb-6" /> : null}
			<CreateDemoCard action={createAction} pending={creating} error={demo && !demo.ok ? demo.message : undefined} />
			<Divider>or sign in with email and password</Divider>
			<SignInForm next={next} />
		</>
	);
}
