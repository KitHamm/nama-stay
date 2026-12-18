"use client";

import { useActionState } from "react";
import { createDemoAccount } from "@/app/actions/auth";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { ActionPayloadResponse } from "@kithamm/action-response";
import type { DemoCredentials as DemoCredentialsValues } from "@/lib/demo/create-demo-session";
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
	if (demo?.ok) return <DemoCredentials credentials={demo.payload} />;
	return (
		<>
			{notice ? <AlertBanner tone={notice.tone} title={notice.title} live={false} className="mb-6" /> : null}
			<CreateDemoCard action={createAction} pending={creating} error={demo && !demo.ok ? demo.message : undefined} />
			<div className="my-8 flex items-center gap-4 text-sm text-ink-muted">
				<span aria-hidden="true" className="h-px flex-1 bg-border" />
				or sign in with email and password
				<span aria-hidden="true" className="h-px flex-1 bg-border" />
			</div>
			<SignInForm next={next} />
		</>
	);
}
