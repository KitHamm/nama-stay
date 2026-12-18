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
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.email ? { fieldId: "sign-in-email", message: fields.email } : null,
		fields?.password ? { fieldId: "sign-in-password", message: fields.password } : null,
	].filter((entry) => entry !== null);
	const hasFieldErrors = fieldErrors.length > 0;
	// A generic failure (unknown email or wrong password) has no field errors: its message is the password's description.
	const genericFailure = state !== undefined && !state.ok && !hasFieldErrors;
	// Field errors focus the error summary. A generic failure focuses the cleared password field instead, so keyboard
	// users don't need a Tab press; the message stays in an alert and is linked to the password field.
	useEffect(() => {
		if (!state || state.ok) return;
		if (hasFieldErrors) alertRef.current?.focus();
		else document.getElementById("sign-in-password")?.focus();
	}, [state, hasFieldErrors]);

	return (
		<>
			{hasFieldErrors ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : state && !state.ok ? (
				<AlertBanner id="sign-in-error" tone="error" title={state.message} className="mb-6" />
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
						{...(genericFailure ? { "aria-describedby": "sign-in-error" } : {})}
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
