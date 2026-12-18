"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CredentialsSignin } from "next-auth";
import { err, errForm, okPayload, type ActionPayloadResponse, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { signIn, signOut } from "@/auth";
import { roleHome, safeNextPath } from "@/lib/auth/landing";
import { TOO_MANY_ATTEMPTS_CODE } from "@/lib/auth/errors";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";
import { isSignInThrottled } from "@/lib/auth/login-throttle";
import {
	SERVER_ERROR_MESSAGE,
	SIGN_IN_FAILED_MESSAGE,
	STUDIO_FULL_MESSAGE,
	TOO_MANY_ATTEMPTS_MESSAGE,
	demoRateLimitMessage,
} from "@/lib/auth/messages";
import { signInFormSchema, type SignInFormResponse } from "@/lib/auth/sign-in-form";
import { createDemoSession, type CreateDemoSessionResult, type DemoCredentials } from "@/lib/demo/create-demo-session";
import { isDalError, requireUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("authActions");

// Never log emails, passwords or IPs; log ids only.

/** Public by nature: it is the sign-in, so there is nothing to authorize first. */
export async function signInWithPassword(_prev: SignInFormResponse | undefined, formData: FormData): Promise<SignInFormResponse> {
	const parsed = signInFormSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
	if (!parsed.success) {
		log.warn("Rejected sign-in, invalid fields");
		return errForm("Fix the problems with this form.", parsed.error, "VALIDATION");
	}
	try {
		await signIn("credentials", { email: parsed.data.email, password: parsed.data.password, redirect: false });
	} catch (error) {
		if (error instanceof CredentialsSignin && error.code === TOO_MANY_ATTEMPTS_CODE) {
			log.warn("Refused sign-in, throttled");
			return err(TOO_MANY_ATTEMPTS_MESSAGE, "FORBIDDEN");
		}
		if (error instanceof CredentialsSignin) {
			log.warn("Refused sign-in, wrong email or password");
			return err(SIGN_IN_FAILED_MESSAGE, "NOT_AUTHORIZED");
		}
		log.error("Sign-in failed", {}, toError(error));
		return err(SERVER_ERROR_MESSAGE, "SERVER");
	}
	// signIn has set the cookie, but this request's session is still the old one, so the role comes from the database.
	const user = await prisma.user.findUnique({ where: { email: parsed.data.email }, select: { id: true, role: true } });
	if (!user) {
		log.error("Signed in but the user was not found");
		return err(SERVER_ERROR_MESSAGE, "SERVER");
	}
	log.info("Signed in", { userId: user.id });
	redirect(safeNextPath(formData.get("next"), user.role) ?? roleHome(user.role));
}

/**
 * Public on purpose: anyone may create a demo account. The per-IP limit and the live-demo cap are the guard.
 */
export async function createDemoAccount(): Promise<ActionPayloadResponse<DemoCredentials>> {
	let result: CreateDemoSessionResult;
	try {
		const ipHash = hashIp(getClientIp(await headers()));
		// The new owner is signed in straight away, through the login throttle: refuse now rather than create an account
		// the visitor can't be signed in to.
		if (await isSignInThrottled(ipHash)) {
			log.warn("Refused demo creation, IP throttled");
			return err(TOO_MANY_ATTEMPTS_MESSAGE, "FORBIDDEN");
		}
		result = await createDemoSession(ipHash);
	} catch (error) {
		log.error("Failed to create a demo session", {}, toError(error));
		return err(SERVER_ERROR_MESSAGE, "SERVER");
	}
	if (result.status === "rate-limited") {
		log.warn("Refused demo creation, hourly limit for this IP");
		return err(demoRateLimitMessage(result.retryInMinutes), "FORBIDDEN");
	}
	if (result.status === "full") {
		log.warn("Refused demo creation, live demo cap reached");
		return err(STUDIO_FULL_MESSAGE, "CONFLICT");
	}
	try {
		await signIn("credentials", { email: result.credentials.ownerEmail, password: result.credentials.password, redirect: false });
	} catch (error) {
		log.error("Created a demo session but could not sign its owner in", { demoSessionId: result.demoSessionId }, toError(error));
		return err(SERVER_ERROR_MESSAGE, "SERVER");
	}
	log.info("Created a demo session", { demoSessionId: result.demoSessionId });
	// The plain password leaves the server only here, once, in this response; it is never stored.
	return okPayload("Demo account created", result.credentials);
}

export async function switchDemoRole(): Promise<ActionResponse> {
	const session = await requireUser();
	if (isDalError(session)) {
		if (session.code === "EXPIRED") redirect("/sign-in?expired=1");
		return session;
	}
	// The target is derived again from the session cookie inside the demo-switch provider; this is only for the redirect.
	const target = session.user.role === "ADMIN" ? "OWNER" : "ADMIN";
	try {
		await signIn("demo-switch", { redirect: false });
	} catch (error) {
		if (error instanceof CredentialsSignin && error.code === TOO_MANY_ATTEMPTS_CODE) {
			log.warn("Refused role switch, throttled", { userId: session.user.id });
			return err(TOO_MANY_ATTEMPTS_MESSAGE, "FORBIDDEN");
		}
		if (error instanceof CredentialsSignin) {
			log.warn("Refused role switch", { userId: session.user.id });
			return err("You can't switch right now. Sign in again.", "FORBIDDEN");
		}
		log.error("Role switch failed", { userId: session.user.id }, toError(error));
		return err(SERVER_ERROR_MESSAGE, "SERVER");
	}
	log.info("Switched demo role", { userId: session.user.id, to: target });
	redirect(roleHome(target));
}

// Returns nothing because it is a plain <form action>, and signOut ends in a redirect.
export async function signOutAction(): Promise<void> {
	log.info("Signed out");
	await signOut({ redirectTo: "/sign-in" });
}
