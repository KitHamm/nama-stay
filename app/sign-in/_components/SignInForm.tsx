"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { signInWithPassword } from "@/app/actions/auth";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import type { SignInFormResponse } from "@/lib/auth/sign-in-form";

type SignInFormProps = { next?: string };

export function SignInForm({ next }: SignInFormProps) {
	const [state, formAction, pending] = useActionState<SignInFormResponse | undefined, FormData>(signInWithPassword, undefined);
	// Controlled so the email survives React resetting the form after the action; the password is cleared, as in the design.
	const [email, setEmail] = useState("");
	const alertRef = useRef<HTMLDivElement>(null);
	// Focus the error summary (or the failure message) whenever a submit comes back with an error.
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.email ? { fieldId: "sign-in-email", message: fields.email } : null,
		fields?.password ? { fieldId: "sign-in-password", message: fields.password } : null,
	].filter((entry) => entry !== null);

	return (
		<>
			{fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : state && !state.ok ? (
				<AlertBanner ref={alertRef} focusable tone="error" title={state.message} className="mb-6" />
			) : null}
			<form action={formAction} noValidate>
				{next ? <input type="hidden" name="next" value={next} /> : null}
				<div className="space-y-5">
					<Field
						id="sign-in-email"
						name="email"
						label="Email address"
						type="email"
						autoComplete="email"
						inputMode="email"
						required
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						error={fields?.email}
					/>
					<Field
						id="sign-in-password"
						name="password"
						label="Password"
						type="password"
						autoComplete="current-password"
						required
						error={fields?.password}
					/>
				</div>
				<div className="mt-6">
					<Button type="submit" variant="secondary" pending={pending}>
						{pending ? "Signing in…" : "Sign in"}
					</Button>
				</div>
			</form>
		</>
	);
}
