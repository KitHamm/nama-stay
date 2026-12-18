import { CredentialsSignin } from "next-auth";

// Auth.js puts `code` in the error redirect (?error=CredentialsSignin&code=...) and on the error thrown to signIn(),
// so the sign-in action and page can tell a throttled attempt from a wrong password.
export const TOO_MANY_ATTEMPTS_CODE = "too_many_attempts";

export class TooManyAttempts extends CredentialsSignin {
	code = TOO_MANY_ATTEMPTS_CODE;
}
