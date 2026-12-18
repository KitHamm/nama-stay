import { TOO_MANY_ATTEMPTS_CODE } from "@/lib/auth/errors";
import { DEMO_EXPIRED_MESSAGE, SIGN_IN_FAILED_MESSAGE, TOO_MANY_ATTEMPTS_MESSAGE } from "@/lib/auth/messages";

export type SignInNotice = { tone: "info" | "warning" | "error"; title: string };
type SearchParams = Record<string, string | string[] | undefined>;

/** Expired wins over an Auth.js error redirect (a direct POST to the callback), which wins over the need notice. */
export function signInNotice(params: SearchParams): SignInNotice | null {
	if (params.expired === "1") return { tone: "warning", title: DEMO_EXPIRED_MESSAGE };
	if (params.error === "CredentialsSignin") {
		return { tone: "error", title: params.code === TOO_MANY_ATTEMPTS_CODE ? TOO_MANY_ATTEMPTS_MESSAGE : SIGN_IN_FAILED_MESSAGE };
	}
	if (params.need === "admin") return { tone: "info", title: "Sign in as a studio admin to see that page." };
	if (params.need === "owner") return { tone: "info", title: "Sign in as a dog owner to see that page." };
	return null;
}
