// Caught values are `unknown`; this gives logging a real Error without casting.
export function toError(error: unknown): Error {
	return error instanceof Error ? error : new Error(String(error));
}
