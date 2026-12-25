# Server Actions and API routes

## Server Actions first

**Prefer Server Actions for everything the app's own UI calls: mutations, form submissions and on-demand
reads from a client component (e.g. an availability check).** Use a route handler (`route.ts`) only when
something other than the app's own UI has to call it, or when a GET has a real advantage over an action. The
legitimate route handlers are:

- the sign-in library's handler (`app/api/auth/[...]/route.ts`);
- machine-to-machine endpoints with their own auth (bearer-token ingestion/sync, MCP/OAuth endpoints, a
  cross-app `revalidate` webhook, payment-provider webhooks that need the raw body);
- the health page, `app/api/health/route.ts` (`deployment.md`);
- tiny polling endpoints a client component must fetch (e.g. unread counts);
- a client-side read where a GET genuinely beats an action. The advantages are parallel requests, cancelling
  stale ones with `AbortController`, and HTTP/CDN caching. One client's actions run one at a time, so a read
  that fires rapidly (typeahead, a dragged range) can justify a GET. A deliberate or debounced check does not.

Reads for rendering a page are neither: pages are Server Components that call the DAL directly (`nextjs.md`). If the
input can live in the URL search params, prefer that over either option. A read Server Action follows the same
shape as any other (authorize, validate, work, return an `ActionResponse`).

File uploads are **not** an API-route case — use a Server Action (`uploads.md`), unless the project's own requirements
(for example upload progress or very large files) call for something different. Record any such exception in
the project's `CLAUDE.md`.

## Shape of a Server Action

Server Actions live in `app/actions/<domain>.ts` (one file per domain). When a domain outgrows one file it
becomes a folder: `app/actions/<domain>/<thing>.ts`. Every file starts with `"use server"` and follows this order:

1. **Authorize** via the DAL — first line, before any Prisma call (`auth.md`).
2. **Validate** input (Zod `safeParse`, or small readers for `FormData`).
3. **Do the work** with Prisma; map known errors; log.
4. **Revalidate** the affected paths; `redirect` if creating.
5. **Return** an `ActionResponse`.

```ts
"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isPrismaError, prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";
import { isDalError, requireAdmin } from "@/lib/dal";

const log = createLogger("productActions");

export async function updateProduct(id: string, _prev: ActionResponse | undefined, formData: FormData): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;

	const fields = readProductFields(formData);
	if (!fields) {
		log.warn("Rejected product update — invalid fields", { productId: id });
		return err("Fill in every required field with valid values.", "VALIDATION");
	}

	try {
		await prisma.product.update({ where: { id }, data: fields });
	} catch (error) {
		if (isPrismaError(error, "P2002")) return err("A product with that code already exists.", "CONFLICT");
		log.error("Failed to update product", { productId: id }, toError(error));
		return err("Something went wrong. Try again.", "SERVER");
	}

	log.info("Updated product", { productId: id });
	revalidatePath("/products");
	return ok("Product updated");
}
```

- **Every Server Action returns an `ActionResponse`** (`ok`, `okPayload`, `err`, `errForm` from
  `@kithamm/action-response`). Codes: `NOT_FOUND`, `SERVER` (not `SERVER_ERROR`), `NOT_AUTHORIZED`,
  `VALIDATION`, `CONFLICT`, `FORBIDDEN`, `EXPIRED`. Use `errForm(message, zodError, code)` to map Zod errors
  onto form fields. The only exceptions are functions that aren't really actions or whose return shape is
  fixed by something else (sign-in callbacks, route handlers).
- Every project with Server Actions uses both `@kithamm/action-response` and `@kithamm/logger`. (A project
  with no Server Actions, such as a content site with no database, doesn't need them.)
- **Every Server Action logs** through `@kithamm/logger`: one module-scoped `createLogger("<module>")` per
  file; `log.info` on success, `log.warn` for expected rejections (validation, not found, conflict),
  `log.error(msg, ctx, error)` for unexpected failures.
- Forms: default to a native `<form action={...}>` with `FormData` and `useActionState` for pending/error
  state. `react-hook-form` + `zodResolver` is acceptable for genuinely complex client-side forms. Never
  reimplement validation only on the client — the action validates regardless.
- Never trust ids or scopes sent by the client. Re-derive ownership from the session inside the action.
