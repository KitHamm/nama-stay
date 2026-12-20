import { z } from "zod";
import type { ActionFormResponse } from "@kithamm/action-response";

const EMAIL_FORMAT = "Enter an email address in the form name@example.com.";

// abort stops a later check overwriting an earlier message, since errForm keeps one message per field.
export const signInFormSchema = z.object({
	email: z
		.string({ error: "Enter your email address." })
		.trim()
		.toLowerCase()
		.min(1, { error: "Enter your email address.", abort: true })
		.max(254, { error: EMAIL_FORMAT, abort: true })
		.email({ error: EMAIL_FORMAT }),
	// No minimum length on sign-in: only that one is entered (the design's 8-character rule was a mock-up fake).
	password: z.string({ error: "Enter your password." }).min(1, { error: "Enter your password." }),
});

export type SignInFormResponse = ActionFormResponse<typeof signInFormSchema.shape>;
