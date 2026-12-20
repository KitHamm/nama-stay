# Demo auth: plan

## Approach
The scaffold already has Auth.js v5 Credentials with JWT sessions (`auth.ts`, `auth.config.ts`, `proxy.ts`,
`lib/auth/authorize.ts`, `lib/dal`). This feature puts a `DemoSession` above every `User`: one row per visitor, owning
exactly one OWNER and one ADMIN login (unique on `demoSessionId` + `role`), deleted with cascade later by the purge.
Creating a demo runs in one transaction behind a Postgres advisory lock, so the 200-live cap and the 5-per-hour-per-IP
limit hold under concurrency (standards §5). Login throttling lives in `authorize` (standards §6), recorded in a small
`LoginAttempt` table, and `authorize` throws a `CredentialsSignin` subclass with its own code so the action can show
"Too many attempts" while a direct POST to `/api/auth/callback/credentials` is refused the same way. Expiry is carried
in the JWT (`demoExpiresAt`) and checked on every request without a database call, so a demo is dead exactly at
`expiresAt`; the five-minute re-check also reads it from the database. An expired token becomes `{ demoExpired: true }`,
which the session callback (moved into `auth.config.ts` so the proxy shares it) turns into a session with no user and
`demoExpired`, and the DAL and proxy send that visitor to `/sign-in?expired=1`. The role switch is a second Credentials
provider (`demo-switch`) whose `authorize` reads the caller's own signed session cookie and picks the other login of
the same demo session from the database, never from the request body, so even a direct POST can only reach the
visitor's own other login. The show-once credentials are returned in the create action's response and rendered in
place on `/sign-in` (no URL, cookie or database row ever holds the plain password). This is the project's first
designed feature, so step 2 turns the design's `tokens.md`/`tokens.css` into the `@theme` tokens and step 3 starts the
shared UI kit in `components/ui/`.

## Changes at a glance
- Data model: new `DemoSession` (id, createdAt, expiresAt, ipHash), new `LoginAttempt` (kind, email, ipHash,
  createdAt) with enum `LoginAttemptKind`, `User` gains a required `demoSessionId` (cascade) and a unique
  (`demoSessionId`, `role`). One migration, `demo_auth`, which first deletes existing `User` rows (the seeded shared
  admin). The seed creates no users.
- Dependencies: none (`node:crypto`, `bcryptjs`, `next-auth/jwt` are already available).
- Routes, actions and components:
  - new pages `app/sign-in/page.tsx`, `app/account/page.tsx` + `layout.tsx`, `app/admin/page.tsx` + `layout.tsx`
  - new `app/sign-in/_components/` (`SignInPanel`, `CreateDemoCard`, `SignInForm`, `DemoCredentials`);
    round 5 (steps 15 and 16) adds a leave-page warning and a "Copy password" button to `DemoCredentials`
  - new actions `app/actions/auth.ts`: `signInWithPassword`, `createDemoAccount`, `switchDemoRole`, `signOutAction`
  - new `lib/auth/` modules: `messages.ts`, `errors.ts`, `client-ip.ts`, `landing.ts`, `sign-in-form.ts`,
    `sign-in-notice.ts`, `login-throttle.ts`, `authorize-switch.ts`; changed `authorize.ts`
  - new `lib/demo/create-demo-session.ts`
  - changed `auth.ts`, `auth.config.ts`, `types/next-auth.d.ts`, `lib/dal/index.ts`, `lib/prisma.ts`,
    `prisma/schema.prisma`, `prisma/seed.ts`, `app/globals.css`, `app/layout.tsx`
  - new shared UI kit `components/ui/` (`button-classes.ts`, `Button`, `ButtonLink`, `Field`, `AlertBanner`,
    `ErrorSummary`, `Card`, `PageHeader`, `icons`), and `components/SiteHeader.tsx`, `components/SwitchRoleButton.tsx`
- Exceptions to the gate: none. No test file is deleted. Existing tests that change behaviour are listed under
  "Behaviour the tests must cover" for the test writer.

## Build order

**Known type errors in a test helper (read before step 1).** `tsconfig.json` type-checks `__tests__/`, and
`__tests__/utils/db.ts` (the test writer's file) creates users without a demo session. From step 1 on, `npm run checks`
reports type errors in `__tests__/utils/db.ts` and nowhere else. Do not edit that file. In step 1, log once:
`- <datetime> tests needed: __tests__/utils/db.ts createUser must create or take a DemoSession (User.demoSessionId is now required); also add a createDemoSession factory`.
In every step, "npm run checks passes" means: no errors outside `__tests__/`.

### 1. Data model, migration and seed
Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_demo_auth/migration.sql` (new),
`prisma/seed.ts` (change), `lib/prisma.ts` (change)

1. In `prisma/schema.prisma`:
   - Replace the comment above `enum Role` with: `// Closed set of roles. Every demo session has exactly one of each: the visitor's dog owner and studio admin logins.`
   - Add to `User`, after `role`:
     ```prisma
       // Every login belongs to one demo session (no account exists outside one). Deleting the demo session
       // deletes its logins, and later its dogs, bookings and timetable.
       demoSessionId String
       demoSession   DemoSession @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
     ```
     and at the end of the model: `@@unique([demoSessionId, role])` with the comment
     `// One owner and one admin per demo session: the role switch relies on there being exactly one "other" login.`
   - Add:
     ```prisma
     // A visitor's private slice of the database: created from /sign-in, dead at expiresAt, deleted by the
     // demo-maintenance purge. Every studio row later features add carries a demoSessionId too.
     model DemoSession {
       id        String   @id @default(cuid())
       createdAt DateTime @default(now())
       expiresAt DateTime
       // HMAC of the creating IP (lib/auth/client-ip.ts). Never the plain IP.
       ipHash    String
       users     User[]

       // The hourly per-IP creation limit and the live-demo cap.
       @@index([ipHash, createdAt])
       @@index([expiresAt])
     }

     enum LoginAttemptKind {
       FAILED_SIGN_IN
       SWITCH
     }

     // Throttle records (lib/auth/login-throttle.ts): failed sign-ins and role switches in the last 15 minutes.
     // Rows older than that are pruned on each write, so the table stays small without a job.
     model LoginAttempt {
       id        String           @id @default(cuid())
       kind      LoginAttemptKind
       // Normalised (trimmed, lower-case) email the attempt was for.
       email     String
       ipHash    String
       createdAt DateTime         @default(now())

       @@index([email, createdAt])
       @@index([ipHash, createdAt])
       @@index([createdAt])
     }
     ```
   - Run `npx prisma format`.
2. Start the databases if needed (`docker compose --env-file .env.local up -d --wait postgres postgres_test`), then
   run `npx prisma migrate dev --create-only --name demo_auth`. Open the new `migration.sql` and add these lines at the
   very top, above the first statement:
   ```sql
   -- Every login now belongs to a demo session. Users from before this (the seeded shared admin) can't have one,
   -- so they are removed rather than given a fake session.
   DELETE FROM "User";

   ```
   The generated SQL below that line should match this (if Prisma refuses to create the file, write it by hand
   with exactly the DELETE above followed by this):
   ```sql
   -- CreateEnum
   CREATE TYPE "LoginAttemptKind" AS ENUM ('FAILED_SIGN_IN', 'SWITCH');

   -- AlterTable
   ALTER TABLE "User" ADD COLUMN     "demoSessionId" TEXT NOT NULL;

   -- CreateTable
   CREATE TABLE "DemoSession" (
       "id" TEXT NOT NULL,
       "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
       "expiresAt" TIMESTAMP(3) NOT NULL,
       "ipHash" TEXT NOT NULL,

       CONSTRAINT "DemoSession_pkey" PRIMARY KEY ("id")
   );

   -- CreateTable
   CREATE TABLE "LoginAttempt" (
       "id" TEXT NOT NULL,
       "kind" "LoginAttemptKind" NOT NULL,
       "email" TEXT NOT NULL,
       "ipHash" TEXT NOT NULL,
       "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

       CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
   );

   -- CreateIndex
   CREATE INDEX "DemoSession_ipHash_createdAt_idx" ON "DemoSession"("ipHash", "createdAt");

   -- CreateIndex
   CREATE INDEX "DemoSession_expiresAt_idx" ON "DemoSession"("expiresAt");

   -- CreateIndex
   CREATE INDEX "LoginAttempt_email_createdAt_idx" ON "LoginAttempt"("email", "createdAt");

   -- CreateIndex
   CREATE INDEX "LoginAttempt_ipHash_createdAt_idx" ON "LoginAttempt"("ipHash", "createdAt");

   -- CreateIndex
   CREATE INDEX "LoginAttempt_createdAt_idx" ON "LoginAttempt"("createdAt");

   -- CreateIndex
   CREATE UNIQUE INDEX "User_demoSessionId_role_key" ON "User"("demoSessionId", "role");

   -- AddForeignKey
   ALTER TABLE "User" ADD CONSTRAINT "User_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
   ```
   Then run `npx prisma migrate dev` (applies it; it must not create a second migration) and `npm run generate`.
3. `lib/prisma.ts`: change the enum re-export to `export { LoginAttemptKind, Role } from "@/generated/client/enums";`.
4. `prisma/seed.ts`: the seed no longer creates users. Replace the whole file with:
   ```ts
   // Every login belongs to a demo session created from /sign-in (demo-auth), so there are no users to seed.
   // studio-schema adds the template timetable here.
   async function main() {
   	console.log("Nothing to seed yet.");
   }

   main().catch((error) => {
   	console.error(error);
   	process.exitCode = 1;
   });
   ```
5. Log the `tests needed` line from the note above.

Done when: the migration is applied to the dev database, `npm run generate` succeeded, `npm run db:seed` prints
"Nothing to seed yet.", and `npm run checks` passes (errors only in `__tests__/utils/db.ts`).

### 2. Design tokens and fonts
Files: `app/globals.css` (change), `app/layout.tsx` (change)

1. Replace `app/globals.css` with the design's tokens, named by role (they come from
   `docs/design/nama-stay/tokens.css`, already role-named; copy the values from there):
   ```css
   @import "tailwindcss";

   /* Design tokens from docs/design/nama-stay, named by role (standards §11). From here on the built app, not the
      design, is the reference. All text pairs meet WCAG 2.2 AA; border-strong and focus meet 3:1 against surface. */
   @theme {
   	--color-surface: #f7f3ec; /* page background */
   	--color-surface-raised: #fffefb; /* cards, inputs */
   	--color-surface-sunken: #efe9dd; /* quiet panels, disabled controls */
   	--color-ink: #222b26;
   	--color-ink-muted: #56635b;
   	--color-brand: #3e5c4c; /* primary actions, links */
   	--color-brand-hover: #324b3e;
   	--color-brand-contrast: #fbf8f2; /* text on brand */
   	--color-brand-soft: #dde7dd;
   	--color-accent: #8f4a33; /* eyebrows */
   	--color-accent-soft: #f1ddd2;
   	--color-border: #ddd5c5; /* decorative dividers */
   	--color-border-strong: #857f6d; /* input and control edges */
   	--color-focus: #2b5d8e;
   	--color-success: #2c6445;
   	--color-success-soft: #dcebdd;
   	--color-warning: #6e4a00;
   	--color-warning-soft: #f8e8c4;
   	--color-danger: #a03526;
   	--color-danger-soft: #f6dcd6;
   	--color-info: #24527a;
   	--color-info-soft: #dce8f2;

   	/* Soft serif for display (20px and up), humanist sans for reading. The first var is set by next/font in app/layout.tsx. */
   	--font-display: var(--font-cormorant), "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
   	--font-sans: var(--font-figtree), "Avenir Next", Seravek, "Gill Sans", "Trebuchet MS", system-ui, sans-serif;

   	--text-xs: 0.8125rem;
   	--text-xs--line-height: 1.5;
   	--text-sm: 0.9375rem;
   	--text-sm--line-height: 1.55;
   	--text-base: 1.0625rem;
   	--text-base--line-height: 1.65;
   	--text-lg: 1.25rem;
   	--text-lg--line-height: 1.5;
   	--text-xl: 1.5rem;
   	--text-xl--line-height: 1.35;
   	--text-2xl: 1.875rem;
   	--text-2xl--line-height: 1.2;
   	--text-3xl: 2.5rem;
   	--text-3xl--line-height: 1.12;
   	--text-4xl: 3.25rem;
   	--text-4xl--line-height: 1.05;
   	--text-5xl: 4.25rem;
   	--text-5xl--line-height: 1;
   	--tracking-eyebrow: 0.14em;

   	/* Soft, never sharp. Controls (buttons, inputs) use radius-sm. */
   	--radius-sm: 0.5rem;
   	--radius-md: 0.875rem;
   	--radius-lg: 1.25rem;
   	--radius-xl: 1.75rem;
   	--radius-full: 9999px;

   	--shadow-soft: 0 1px 2px rgb(34 43 38 / 0.04), 0 6px 20px rgb(34 43 38 / 0.06);
   	--shadow-raised: 0 2px 4px rgb(34 43 38 / 0.05), 0 12px 32px rgb(34 43 38 / 0.09);
   	--shadow-overlay: 0 8px 16px rgb(34 43 38 / 0.08), 0 28px 64px rgb(34 43 38 / 0.18);

   	--ease-calm: cubic-bezier(0.25, 0.6, 0.3, 1);

   	/* The design's narrow reading column (sign-in and other single-column pages). */
   	--container-narrow: 46rem;
   }

   @layer base {
   	body {
   		background: var(--color-surface);
   		color: var(--color-ink);
   		font-family: var(--font-sans);
   		font-size: var(--text-base);
   		line-height: var(--text-base--line-height);
   		-webkit-font-smoothing: antialiased;
   	}
   	h1,
   	h2,
   	h3 {
   		font-family: var(--font-display);
   		font-weight: 500;
   		letter-spacing: -0.005em;
   		text-wrap: balance;
   	}
   	a {
   		color: var(--color-brand);
   		text-underline-offset: 0.2em;
   		text-decoration-thickness: 1px;
   	}
   	a:hover {
   		color: var(--color-brand-hover);
   		text-decoration-thickness: 2px;
   	}
   	:focus-visible {
   		outline: 3px solid var(--color-focus);
   		outline-offset: 3px;
   	}
   	[tabindex="-1"]:focus {
   		outline: none;
   	}
   	@media (prefers-reduced-motion: reduce) {
   		*,
   		*::before,
   		*::after {
   			animation-duration: 0.001ms !important;
   			transition-duration: 0.001ms !important;
   			scroll-behavior: auto !important;
   		}
   	}
   }
   ```
   (`globals.css` holds `@theme`, so the `ui tokens` check skips it; hex and `rgb()` belong only here.)
2. `app/layout.tsx`: replace the Geist fonts with
   ```ts
   import { Cormorant_Garamond, Figtree } from "next/font/google";

   const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
   const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600"] });
   ```
   Set `metadata.title` to `{ default: "Nama-Stay", template: "%s · Nama-Stay" }` (keep the description). Render
   `<html lang="en-GB" className={`${figtree.variable} ${cormorant.variable} h-full`}>` and
   `<body className="flex min-h-full flex-col">{children}</body>`.

Done when: `npm run checks` passes and `npm run dev` shows the home page in Figtree on the warm off-white surface.

### 3. Shared UI kit
Files (all new): `components/ui/button-classes.ts`, `components/ui/Button.tsx`, `components/ui/ButtonLink.tsx`,
`components/ui/Field.tsx`, `components/ui/AlertBanner.tsx`, `components/ui/ErrorSummary.tsx`, `components/ui/Card.tsx`,
`components/ui/PageHeader.tsx`, `components/ui/icons.tsx`

The design's 1.5px control borders map to `border-2` (Tailwind has no 1.5px width; rounding up keeps control edges
clearly visible). Only token utilities, no arbitrary values, no inline styles. Each component is a named export.

- `icons.tsx`: four 24px line icons, `InfoIcon`, `SuccessIcon`, `WarningIcon`, `ErrorIcon`, each
  `({ className }: { className?: string })` returning
  `<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">`
  with these children: info `<circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />`; success
  `<circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" />`; warning `<path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4M12 17h.01" />`;
  error `<circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16h.01" />`.
- `button-classes.ts` (pure, shared by `Button` and `ButtonLink`):
  ```ts
  export type ButtonVariant = "primary" | "secondary" | "quiet";
  export type ButtonSize = "sm" | "md" | "lg";
  export type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; className?: string };

  const BASE =
  	"inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-sm border-2 font-semibold leading-tight no-underline transition-colors duration-360 ease-calm disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted aria-busy:cursor-progress";
  const VARIANTS: Record<ButtonVariant, string> = {
  	primary: "border-brand bg-brand text-brand-contrast hover:border-brand-hover hover:bg-brand-hover hover:text-brand-contrast hover:shadow-soft",
  	secondary: "border-border-strong bg-surface-raised text-brand hover:border-brand hover:bg-brand-soft hover:text-ink",
  	quiet: "border-transparent bg-transparent text-brand hover:bg-brand-soft hover:text-ink",
  };
  const SIZES: Record<ButtonSize, string> = {
  	sm: "px-4 py-1.5 text-sm",
  	md: "px-5.5 py-2 text-base",
  	lg: "min-h-13 px-7.5 py-3 text-lg",
  };

  export function buttonClasses({ variant = "primary", size = "md", block = false, className }: ButtonStyle = {}): string {
  	return [BASE, VARIANTS[variant], SIZES[size], block ? "flex w-full" : "", className ?? ""].filter(Boolean).join(" ");
  }
  ```
- `Button.tsx`: `type ButtonProps = ComponentProps<"button"> & ButtonStyle & { pending?: boolean }`. Renders
  `<button type={type ?? "button"} disabled={disabled || pending} aria-busy={pending || undefined} className={buttonClasses({ variant, size, block, className })} {...rest}>`.
  The caller changes the label while pending.
- `ButtonLink.tsx`: `ComponentProps<typeof Link> & ButtonStyle`, renders `next/link` `Link` with `buttonClasses(...)`.
- `Field.tsx`: a labelled text input.
  `type FieldProps = Omit<ComponentProps<"input">, "id"> & { id: string; label: string; hint?: string; error?: string; required?: boolean }`.
  Markup: wrapper `grid gap-1.5`; `<label htmlFor={id} className="text-sm font-semibold text-ink">`; hint (if any)
  `<span id={`${id}-hint`} className="text-sm text-ink-muted">`; `<input id={id} aria-required={required || undefined} aria-invalid={error ? true : undefined} aria-describedby={<hint id and error id that exist, space-separated, or undefined>} className="min-h-12 w-full rounded-sm border-2 border-border-strong bg-surface-raised px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-ink-muted hover:border-ink-muted focus-visible:border-focus aria-invalid:border-danger disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted" {...rest} />`
  (do not pass `required` on to the input: forms use `noValidate` and the server validates); error (if any)
  `<span id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-danger"><ErrorIcon className="mt-0.5 size-4.5 shrink-0" /><span>{error}</span></span>`.
- `AlertBanner.tsx`:
  ```ts
  type AlertTone = "info" | "success" | "warning" | "error";
  type AlertBannerProps = {
  	tone: AlertTone;
  	title: string;
  	children?: ReactNode;
  	id?: string;
  	ref?: Ref<HTMLDivElement>;
  	/** Adds tabIndex -1 so a form can move focus to it. */
  	focusable?: boolean;
  	/** false: no live role (for notices present on page load). */
  	live?: boolean;
  	className?: string;
  };
  ```
  Tones (static class strings so Tailwind sees them): info `border-info bg-info-soft` / icon `text-info` / `InfoIcon`;
  success `border-success bg-success-soft` / `text-success` / `SuccessIcon`; warning `border-warning bg-warning-soft`
  / `text-warning` / `WarningIcon`; error `border-danger bg-danger-soft` / `text-danger` / `ErrorIcon`. Markup:
  `<div ref={ref} id={id} tabIndex={focusable ? -1 : undefined} role={live === false ? undefined : tone === "error" || tone === "warning" ? "alert" : "status"} className={`flex items-start gap-3 rounded-md border-2 px-4.5 py-4 text-base text-ink ${toneBox} ${className ?? ""}`}>`,
  then the icon `className={`mt-0.5 size-5.5 shrink-0 ${toneIcon}`}`, then
  `<div className="min-w-0 flex-1 space-y-1.5"><p className="font-semibold">{title}</p>{children}</div>`.
- `ErrorSummary.tsx` (`"use client"`): props `{ errors: { fieldId: string; message: string }[]; ref?: Ref<HTMLDivElement> }`.
  Renders `AlertBanner` tone `error`, `id="error-summary"`, `focusable`, title `There is 1 problem with this form.` or
  `There are ${n} problems with this form.`, children
  `<ul className="list-disc space-y-1 pl-5">` with one `<li><a href={`#${fieldId}`} className="font-semibold text-ink" onClick={...}>{message}</a></li>`
  per error; the click handler calls `event.preventDefault()` and `document.getElementById(fieldId)?.focus()`.
- `Card.tsx`: props `ComponentProps<"div"> & { emphasis?: boolean }`. Classes
  `rounded-lg bg-surface-raised p-6 shadow-soft` plus `border-2 border-brand` when `emphasis`, otherwise
  `border border-border`, plus `className`.
- `PageHeader.tsx`: props `{ eyebrow?: string; title: string; lead?: ReactNode }`. Markup (the design's page head, in
  the wide container): `<header className="mx-auto w-full max-w-6xl px-5 pt-12 pb-8">`, eyebrow
  `<p className="text-xs font-semibold tracking-eyebrow text-accent uppercase">`, `<h1 className="mt-2 text-3xl sm:text-4xl">`,
  lead `<p className="mt-4 max-w-2xl text-lg">`.

Done when: `npm run checks` passes and `node scripts/check-ui-tokens.mjs --base dev` reports no problems.

### 4. Auth helpers: messages, errors, client IP, landing paths, form schema, notices
Files (all new): `lib/auth/messages.ts`, `lib/auth/errors.ts`, `lib/auth/client-ip.ts`, `lib/auth/landing.ts`,
`lib/auth/sign-in-form.ts`, `lib/auth/sign-in-notice.ts`

- `messages.ts`: the user-facing strings, in one place so pages, actions and the DAL say the same thing:
  ```ts
  export const SIGN_IN_FAILED_MESSAGE = "That email and password don't match a demo account. Check them, or create a new demo account.";
  export const TOO_MANY_ATTEMPTS_MESSAGE = "Too many attempts, try again in a few minutes.";
  export const DEMO_EXPIRED_MESSAGE = "Your demo account has expired. Create a new one.";
  export const STUDIO_FULL_MESSAGE = "The studio is fully booked with demo visitors right now. Try again soon.";
  export const SERVER_ERROR_MESSAGE = "Something went wrong. Try again.";
  export function demoRateLimitMessage(minutes: number): string {
  	return `You've created several demo accounts recently. Try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}, or sign in with one you already have.`;
  }
  ```
- `errors.ts`:
  ```ts
  import { CredentialsSignin } from "next-auth";

  // Auth.js puts `code` in the error redirect (?error=CredentialsSignin&code=...) and on the error thrown to signIn(),
  // so the sign-in action and page can tell a throttled attempt from a wrong password.
  export const TOO_MANY_ATTEMPTS_CODE = "too_many_attempts";

  export class TooManyAttempts extends CredentialsSignin {
  	code = TOO_MANY_ATTEMPTS_CODE;
  }
  ```
- `client-ip.ts`:
  ```ts
  import { createHmac } from "node:crypto";

  /**
   * The visitor's IP as nginx saw it: X-Real-IP, or the last X-Forwarded-For entry (the one nginx appended). Never the
   * first entry, which the client controls. "unknown" when neither is present (only outside nginx).
   */
  export function getClientIp(headers: Pick<Headers, "get"> | null | undefined): string {
  	const real = headers?.get("x-real-ip")?.trim();
  	if (real) return real;
  	const forwarded = headers
  		?.get("x-forwarded-for")
  		?.split(",")
  		.map((part) => part.trim())
  		.filter(Boolean);
  	return forwarded?.at(-1) ?? "unknown";
  }

  /**
   * IPs are stored only as this keyed hash. AUTH_SECRET is the key (domain-separated by the "ip:" prefix), so no new
   * secret is needed and the hash can't be reversed by trying every IPv4 address without it.
   */
  export function hashIp(ip: string): string {
  	const secret = process.env.AUTH_SECRET;
  	if (!secret) throw new Error("AUTH_SECRET is not set");
  	return createHmac("sha256", secret).update(`ip:${ip}`).digest("hex");
  }
  ```
- `landing.ts` (pure: imported by `auth.config.ts`, so it must not import Prisma, bcrypt or `node:crypto`):
  ```ts
  import type { Role } from "@/lib/prisma";

  const MAX_NEXT_LENGTH = 2048;
  const SAME_SITE = "http://same-site.invalid";

  export function roleHome(role: Role): "/admin" | "/account" {
  	return role === "ADMIN" ? "/admin" : "/account";
  }

  /** The role a protected path needs, or null for a public path. */
  export function requiredRole(pathname: string): Role | null {
  	if (/^\/admin(\/|$)/.test(pathname)) return "ADMIN";
  	if (/^\/account(\/|$)/.test(pathname)) return "OWNER";
  	return null;
  }

  /** Where a page that needs `role` sends a visitor without it: the notice, and the way back afterwards. */
  export function signInPath(role: Role, next: string): string {
  	return `/sign-in?${new URLSearchParams({ need: role === "ADMIN" ? "admin" : "owner", next })}`;
  }

  function hasControlCharacters(value: string): boolean {
  	for (let i = 0; i < value.length; i++) {
  		const code = value.charCodeAt(i);
  		if (code < 0x20 || code === 0x7f) return true;
  	}
  	return false;
  }

  /**
   * `next` when it is a same-site path the role may open, normalised; otherwise null. Refuses absolute URLs, "//host",
   * backslashes and control characters (URL parsers drop tabs and newlines, which can turn "/\t/host" into "//host").
   */
  export function safeNextPath(next: unknown, role: Role): string | null {
  	if (typeof next !== "string" || next.length === 0 || next.length > MAX_NEXT_LENGTH) return null;
  	if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || hasControlCharacters(next)) return null;
  	let url: URL;
  	try {
  		url = new URL(next, SAME_SITE);
  	} catch {
  		return null;
  	}
  	if (url.origin !== SAME_SITE) return null;
  	if (url.pathname === "/sign-in" || url.pathname.startsWith("/sign-in/") || url.pathname.startsWith("/api/")) return null;
  	const needed = requiredRole(url.pathname);
  	if (needed && needed !== role) return null;
  	return `${url.pathname}${url.search}${url.hash}`;
  }
  ```
- `sign-in-form.ts` (the form's own schema with the design's messages; `abort` stops a later check overwriting an
  earlier message, since `errForm` keeps one message per field):
  ```ts
  import { z } from "zod";
  import type { ActionFormResponse } from "@kithamm/action-response";

  const EMAIL_FORMAT = "Enter an email address in the form name@example.com.";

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
  ```
- `sign-in-notice.ts`: what the sign-in page says on arrival, from its search params.
  ```ts
  import { DEMO_EXPIRED_MESSAGE, SIGN_IN_FAILED_MESSAGE, TOO_MANY_ATTEMPTS_MESSAGE } from "@/lib/auth/messages";
  import { TOO_MANY_ATTEMPTS_CODE } from "@/lib/auth/errors";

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
  ```
  (`errors.ts` imports `next-auth`; that is fine here, this module is only used by the server-rendered page.)

Done when: `npm run checks` passes.

### 5. Login throttle
Files: `lib/auth/login-throttle.ts` (new)

```ts
import { prisma, type LoginAttemptKind } from "@/lib/prisma";

export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILED_SIGN_INS = 5;
// The switch is "rate limited like sign-in": same window and message, a higher limit because a visitor exploring
// both roles switches back and forth legitimately.
export const MAX_ROLE_SWITCHES = 10;

const windowStart = () => new Date(Date.now() - THROTTLE_WINDOW_MS);

/** True when the IP, or the email if given, has MAX_FAILED_SIGN_INS failed sign-ins in the window. */
export async function isSignInThrottled(ipHash: string, email?: string): Promise<boolean> {
	const since = windowStart();
	const [byIp, byEmail] = await Promise.all([
		prisma.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN", ipHash, createdAt: { gt: since } } }),
		email ? prisma.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN", email, createdAt: { gt: since } } }) : 0,
	]);
	return byIp >= MAX_FAILED_SIGN_INS || byEmail >= MAX_FAILED_SIGN_INS;
}

/** True when this IP or either login of the demo session has MAX_ROLE_SWITCHES switches in the window. */
export async function isSwitchThrottled(ipHash: string, emails: string[]): Promise<boolean> {
	const count = await prisma.loginAttempt.count({
		where: { kind: "SWITCH", createdAt: { gt: windowStart() }, OR: [{ ipHash }, { email: { in: emails } }] },
	});
	return count >= MAX_ROLE_SWITCHES;
}

export const recordFailedSignIn = (email: string, ipHash: string) => record("FAILED_SIGN_IN", email, ipHash);
export const recordSwitch = (email: string, ipHash: string) => record("SWITCH", email, ipHash);

// Rows older than the window are never read again, so every write prunes them: the table stays small without a job.
async function record(kind: LoginAttemptKind, email: string, ipHash: string): Promise<void> {
	await prisma.$transaction([
		prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: windowStart() } } }),
		prisma.loginAttempt.create({ data: { kind, email, ipHash } }),
	]);
}
```
Only failures and switches are recorded. A refused (throttled) attempt is not recorded, and a successful sign-in
doesn't clear earlier failures.

Done when: `npm run checks` passes.

### 6. Credentials sign-in: authorize, token and session
Files: `types/next-auth.d.ts` (change), `lib/auth/authorize.ts` (change), `auth.ts` (change), `auth.config.ts` (change)

1. `types/next-auth.d.ts`:
   ```ts
   declare module "next-auth" {
   	interface User {
   		role?: Role;
   		demoSessionId?: string;
   		/** The demo session's expiresAt, in epoch milliseconds. */
   		demoExpiresAt?: number;
   	}
   	interface Session {
   		user: { id: string; role: Role; demoSessionId: string } & DefaultSession["user"];
   		/** Set (with no user) when the visitor's demo session has expired, so pages can say why they are signed out. */
   		demoExpired?: boolean;
   	}
   }

   declare module "@auth/core/jwt" {
   	interface JWT {
   		userId?: string;
   		role?: Role;
   		demoSessionId?: string;
   		demoExpiresAt?: number;
   		demoExpired?: boolean;
   		checkedAt?: number;
   	}
   }
   ```
2. `lib/auth/authorize.ts`: keep `credentialsSchema` and `DUMMY_HASH`. Replace `authorize` with:
   ```ts
   /**
    * Credentials provider's authorize: the user to sign in, or null for bad input, a wrong login or an expired demo
    * session. Throws TooManyAttempts when the email or IP is throttled. The throttle lives here, not in the sign-in
    * action, because Auth.js also serves /api/auth/callback/credentials directly (standards §6). `request` is optional
    * only so it can be called without one; Auth.js always passes it.
    */
   export async function authorize(raw: unknown, request?: Request) {
   	const parsed = credentialsSchema.safeParse(raw);
   	if (!parsed.success) return null;
   	const { email, password } = parsed.data;
   	const ipHash = hashIp(getClientIp(request?.headers));
   	if (await isSignInThrottled(ipHash, email)) throw new TooManyAttempts();
   	const user = await prisma.user.findUnique({
   		where: { email },
   		select: { id: true, email: true, name: true, role: true, passwordHash: true, demoSession: { select: { id: true, expiresAt: true } } },
   	});
   	const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
   	// A demo session is dead at expiresAt, even before the purge deletes it: the same generic failure as a wrong password.
   	if (!user || !valid || user.demoSession.expiresAt.getTime() <= Date.now()) {
   		await recordFailedSignIn(email, ipHash);
   		return null;
   	}
   	return {
   		id: user.id,
   		email: user.email,
   		name: user.name,
   		role: user.role,
   		demoSessionId: user.demoSession.id,
   		demoExpiresAt: user.demoSession.expiresAt.getTime(),
   	};
   }
   ```
   Imports: `getClientIp`, `hashIp` from `@/lib/auth/client-ip`; `TooManyAttempts` from `@/lib/auth/errors`;
   `isSignInThrottled`, `recordFailedSignIn` from `@/lib/auth/login-throttle`.
3. `auth.config.ts`: add the `session` callback (moved here from `auth.ts`, so `proxy.ts` sees the same session: it
   needs no database) and make `authorized` send expired and signed-out visitors to the right sign-in URL:
   ```ts
   import type { NextAuthConfig } from "next-auth";
   import { requiredRole, signInPath } from "@/lib/auth/landing";

   export const authConfig = {
   	pages: { signIn: "/sign-in" },
   	trustHost: true,
   	session: { strategy: "jwt", maxAge: 60 * 60 * 24 },
   	providers: [],
   	callbacks: {
   		// Here rather than in auth.ts so proxy.ts shares it. A demo session is dead at expiresAt, even before the jwt
   		// callback has rewritten the cookie. Fail closed without throwing: no identity means no user.
   		session({ session, token }) {
   			if (token.demoExpired || (token.demoExpiresAt !== undefined && token.demoExpiresAt <= Date.now())) {
   				return { expires: session.expires, demoExpired: true };
   			}
   			if (!token.userId || !token.role || !token.demoSessionId) return { expires: session.expires };
   			session.user.id = token.userId;
   			session.user.role = token.role;
   			session.user.demoSessionId = token.demoSessionId;
   			return session;
   		},
   		// Safety net only: every page and action re-checks through the DAL, including the role. Public pages stay open.
   		authorized({ auth, request }) {
   			const { pathname, search } = request.nextUrl;
   			const role = requiredRole(pathname);
   			if (!role) return true;
   			if (auth?.demoExpired) return Response.redirect(new URL("/sign-in?expired=1", request.url));
   			if (auth?.user) return true;
   			return Response.redirect(new URL(signInPath(role, `${pathname}${search}`), request.url));
   		},
   	},
   } satisfies NextAuthConfig;
   ```
   Keep the existing comments on `trustHost` and the provider-free split.
4. `auth.ts`: remove the `session` callback (now in `authConfig.callbacks`, still spread in). Replace the `jwt`
   callback with:
   ```ts
   async jwt({ token, user }) {
   	if (user) {
   		// authorize always returns these; anything else is not a login of ours.
   		if (!user.id || !user.role || !user.demoSessionId || !user.demoExpiresAt) return null;
   		token.userId = user.id;
   		token.role = user.role;
   		token.demoSessionId = user.demoSessionId;
   		token.demoExpiresAt = user.demoExpiresAt;
   		token.checkedAt = Date.now();
   		return token;
   	}
   	// Signed out because the demo expired: it stays that way until the next sign-in, so pages can say why.
   	if (token.demoExpired) return token;
   	// No identity left in the token: sign out. Returning null makes Auth.js clear the session.
   	if (!token.userId || !token.role || !token.demoSessionId || !token.demoExpiresAt) return null;
   	// Checked on every request from the token alone, so the demo is dead at expiresAt, not up to RECHECK_MS later.
   	if (token.demoExpiresAt <= Date.now()) return { demoExpired: true };
   	if (Date.now() - (token.checkedAt ?? 0) < RECHECK_MS) return token;
   	const current = await prisma.user.findUnique({
   		where: { id: token.userId },
   		select: { role: true, demoSession: { select: { expiresAt: true } } },
   	});
   	// The account was deleted: sign out.
   	if (!current) return null;
   	if (current.demoSession.expiresAt.getTime() <= Date.now()) return { demoExpired: true };
   	token.role = current.role;
   	token.demoExpiresAt = current.demoSession.expiresAt.getTime();
   	token.checkedAt = Date.now();
   	return token;
   },
   ```
   Update the comment on `RECHECK_MS` to mention the demo session's expiry, and replace the "Scaffold only" comment
   with: `// Credentials sign-in (email and password) and the demo role switch. Every login belongs to a demo session.`

Done when: `npm run checks` passes, and in `npm run dev` visiting `/account` signed out redirects to
`/sign-in?need=owner&next=%2Faccount` (the page itself is a 404 until step 11).

### 7. Role switch provider
Files: `lib/auth/authorize-switch.ts` (new), `auth.ts` (change)

1. `lib/auth/authorize-switch.ts`:
   ```ts
   import { getToken } from "next-auth/jwt";
   import { getClientIp, hashIp } from "@/lib/auth/client-ip";
   import { TooManyAttempts } from "@/lib/auth/errors";
   import { isSwitchThrottled, recordSwitch } from "@/lib/auth/login-throttle";
   import { prisma } from "@/lib/prisma";

   /**
    * The "demo-switch" provider's authorize: signs the visitor in as the other login of their own demo session, with no
    * password. Who they are comes from their signed session cookie and the target from the database, never from the
    * request body, so even a direct POST to /api/auth/callback/demo-switch can only reach the caller's own other login.
    * Rate limited like sign-in.
    */
   export async function authorizeSwitch(_raw: unknown, request?: Request) {
   	if (!request) return null;
   	const secret = process.env.AUTH_SECRET;
   	if (!secret) throw new Error("AUTH_SECRET is not set");
   	// Auth.js names the cookie with a __Secure- prefix on https, so the decoder has to know which one to read.
   	const token = await getToken({ req: request, secret, secureCookie: new URL(request.url).protocol === "https:" });
   	if (!token?.userId) return null;
   	const current = await prisma.user.findUnique({
   		where: { id: token.userId },
   		select: {
   			email: true,
   			role: true,
   			demoSession: { select: { id: true, expiresAt: true, users: { select: { id: true, email: true, name: true, role: true } } } },
   		},
   	});
   	if (!current || current.demoSession.expiresAt.getTime() <= Date.now()) return null;
   	const target = current.demoSession.users.find((user) => user.role !== current.role);
   	if (!target) return null;
   	const ipHash = hashIp(getClientIp(request.headers));
   	if (await isSwitchThrottled(ipHash, [current.email, target.email])) throw new TooManyAttempts();
   	await recordSwitch(target.email, ipHash);
   	return {
   		id: target.id,
   		email: target.email,
   		name: target.name,
   		role: target.role,
   		demoSessionId: current.demoSession.id,
   		demoExpiresAt: current.demoSession.expiresAt.getTime(),
   	};
   }
   ```
2. `auth.ts`: `providers: [Credentials({ authorize }), Credentials({ id: "demo-switch", name: "Demo role switch", authorize: authorizeSwitch })]`.

Done when: `npm run checks` passes.

### 8. Demo session creation
Files: `lib/demo/create-demo-session.ts` (new)

The one create-a-demo step; studio-schema extends it with the timetable cloning inside the same transaction.
```ts
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const DEMO_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_LIVE_DEMO_SESSIONS = 200;
export const MAX_DEMO_SESSIONS_PER_IP_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;
const DEMO_EMAIL_DOMAIN = "nama-stay.demo";
const BCRYPT_COST = 12;
// Serialises demo creation so the cap and the hourly limit can't be overshot by concurrent requests (standards §5).
const CREATE_LOCK_KEY = 4826001;

export type DemoCredentials = { ownerEmail: string; adminEmail: string; password: string };

export type CreateDemoSessionResult =
	| { status: "created"; demoSessionId: string; credentials: DemoCredentials }
	| { status: "rate-limited"; retryInMinutes: number }
	| { status: "full" };

/**
 * Creates a demo session with its owner and admin logins: two emails, one random password shared by both (less to
 * forget), stored only as a bcrypt hash. Refuses when this IP created MAX_DEMO_SESSIONS_PER_IP_PER_HOUR in the last
 * hour, or MAX_LIVE_DEMO_SESSIONS are live. The plain password is returned once, for the visitor to save.
 */
export async function createDemoSession(ipHash: string, now: Date = new Date()): Promise<CreateDemoSessionResult> {
	const code = randomBytes(5).toString("hex");
	const ownerEmail = `owner.${code}@${DEMO_EMAIL_DOMAIN}`;
	const adminEmail = `admin.${code}@${DEMO_EMAIL_DOMAIN}`;
	const password = randomBytes(12).toString("base64url");
	// Hashed before the transaction, so the lock is held only for the checks and inserts.
	const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

	return prisma.$transaction(async (tx) => {
		await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CREATE_LOCK_KEY}::bigint)`;
		const recent = await tx.demoSession.findMany({
			where: { ipHash, createdAt: { gt: new Date(now.getTime() - HOUR_MS) } },
			orderBy: { createdAt: "asc" },
			select: { createdAt: true },
			take: MAX_DEMO_SESSIONS_PER_IP_PER_HOUR,
		});
		if (recent.length >= MAX_DEMO_SESSIONS_PER_IP_PER_HOUR) {
			// The limit frees up when the oldest of those leaves the hour.
			const freesAt = recent[0].createdAt.getTime() + HOUR_MS;
			return { status: "rate-limited", retryInMinutes: Math.max(1, Math.ceil((freesAt - now.getTime()) / 60_000)) };
		}
		const live = await tx.demoSession.count({ where: { expiresAt: { gt: now } } });
		if (live >= MAX_LIVE_DEMO_SESSIONS) return { status: "full" };
		const demoSession = await tx.demoSession.create({
			data: {
				ipHash,
				createdAt: now,
				expiresAt: new Date(now.getTime() + DEMO_LIFETIME_MS),
				users: {
					create: [
						{ email: ownerEmail, name: "Demo dog owner", role: "OWNER", passwordHash },
						{ email: adminEmail, name: "Demo studio admin", role: "ADMIN", passwordHash },
					],
				},
			},
			select: { id: true },
		});
		// studio-schema clones the template timetable into demoSession.id here, inside this transaction.
		return { status: "created", demoSessionId: demoSession.id, credentials: { ownerEmail, adminEmail, password } };
	});
}
```
If TypeScript widens the returned `status` literals inside the callback, annotate the callback's return type as
`Promise<CreateDemoSessionResult>` (`async (tx): Promise<CreateDemoSessionResult> => { ... }`).

Done when: `npm run checks` passes.

### 9. DAL: expiry, role pages and the signed-in user
Files: `lib/dal/index.ts` (change)

```ts
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { err, type ResponseError } from "@kithamm/action-response";
import { auth } from "@/auth";
import { signInPath } from "@/lib/auth/landing";
import { DEMO_EXPIRED_MESSAGE } from "@/lib/auth/messages";
import type { Role } from "@/lib/prisma";

// One auth() lookup per request, however many helpers call it.
const getSession = cache(() => auth());

const EXPIRED_SIGN_IN = "/sign-in?expired=1";

export function isDalError(...)  // unchanged

async function requireRole(role: Role | null) {
	const session = await getSession();
	if (session?.demoExpired) return err(DEMO_EXPIRED_MESSAGE, "EXPIRED");
	if (!session?.user) return err("You must be signed in.", "NOT_AUTHORIZED");
	if (role && session.user.role !== role) return err("You don't have access to that.", "FORBIDDEN");
	return session;
}

/** For Server Actions: returns the session, or an ActionResponse error to return directly. Scope every query by
 * session.user.demoSessionId. */
export const requireUser = () => requireRole(null);
export const requireAdmin = () => requireRole("ADMIN");
export const requireOwner = () => requireRole("OWNER");

/** For pages and layouts: redirects to sign-in instead of returning an error. */
export async function requireUserPage() {
	const session = await requireUser();
	if (isDalError(session)) redirect(session.code === "EXPIRED" ? EXPIRED_SIGN_IN : "/sign-in");
	return session;
}

/** For a page that needs `role`: signed out or the wrong role goes to sign-in with the notice and a way back to `path`. */
async function requireRolePage(role: Role, path: string) {
	const session = await requireRole(role);
	if (!isDalError(session)) return session;
	if (session.code === "EXPIRED") redirect(EXPIRED_SIGN_IN);
	redirect(signInPath(role, path));
}

export const requireOwnerPage = (path: string) => requireRolePage("OWNER", path);
export const requireAdminPage = (path: string) => requireRolePage("ADMIN", path);

/** For shared UI such as the header: who is signed in, or null. Never redirects. */
export async function getSignedInUser() {
	const session = await getSession();
	return session?.user ?? null;
}
```

Done when: `npm run checks` passes.

### 10. Auth server actions
Files: `app/actions/auth.ts` (new)

`"use server"`, `const log = createLogger("authActions")`. Never log emails, passwords or IPs; log ids only. Imports:
`redirect` from `next/navigation`, `headers` from `next/headers`, `CredentialsSignin` from `next-auth`,
`err`, `errForm`, `okPayload` and the response types from `@kithamm/action-response`, `createLogger`, `signIn` and
`signOut` from `@/auth`, `isDalError`, `requireUser` from `@/lib/dal`, `prisma` and `type Role` from `@/lib/prisma`,
`toError`, and the `lib/auth` and `lib/demo` helpers above.

1. `signInWithPassword(_prev: SignInFormResponse | undefined, formData: FormData): Promise<SignInFormResponse>`.
   Public by nature (it is the sign-in), so there is nothing to authorize first; say so in a one-line comment.
   ```ts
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
   ```
2. `createDemoAccount(): Promise<ActionPayloadResponse<DemoCredentials>>`. Public on purpose (comment: anyone may
   create a demo account; the per-IP limit and the cap are the guard).
   ```ts
   const ipHash = hashIp(getClientIp(await headers()));
   // The new owner is signed in straight away, through the login throttle: refuse now rather than create an account
   // the visitor can't be signed in to.
   if (await isSignInThrottled(ipHash)) {
   	log.warn("Refused demo creation, IP throttled");
   	return err(TOO_MANY_ATTEMPTS_MESSAGE, "FORBIDDEN");
   }
   let result: CreateDemoSessionResult;
   try {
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
   ```
3. `switchDemoRole(): Promise<ActionResponse>`:
   ```ts
   const session = await requireUser();
   if (isDalError(session)) {
   	if (session.code === "EXPIRED") redirect("/sign-in?expired=1");
   	return session;
   }
   // The target is derived again from the session cookie inside the demo-switch provider; this is only for the redirect.
   const target: Role = session.user.role === "ADMIN" ? "OWNER" : "ADMIN";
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
   ```
4. `signOutAction(): Promise<void>`: comment that it returns nothing because it is a plain `<form action>` and
   `signOut` ends in a redirect. Body: `log.info("Signed out");` then `await signOut({ redirectTo: "/sign-in" });`.

Every `redirect()` is outside any `try/catch`.

Done when: `npm run checks` passes.

### 11. Sign-in page
Files: `app/sign-in/page.tsx` (new), `app/sign-in/_components/SignInPanel.tsx`, `CreateDemoCard.tsx`, `SignInForm.tsx`,
`DemoCredentials.tsx` (new)

Builds the design's Sign in screen (`docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html`, `SCREENS.signin`),
with its "Differs from the design" changes: the two "Try as..." cards become one create-demo card; no demo hint under
the password; no minimum password length; added states (too many attempts, creation limit, studio full, expired,
wrong email or password); the `need` notice text below.

- `page.tsx` (Server Component): `export const metadata: Metadata = { title: "Sign in" };`
  `export default async function SignInPage({ searchParams }: PageProps<"/sign-in">)`. Await `searchParams`; compute
  `notice = signInNotice(params)` and `next = typeof params.next === "string" ? params.next : undefined`. Render:
  ```tsx
  <main className="flex-1">
  	<PageHeader
  		eyebrow="Sign in"
  		title="Try the demo"
  		lead="This is a demo with no registration. Create your own demo account, which lasts 24 hours, or sign in with one you already have."
  	/>
  	<div className="mx-auto w-full max-w-narrow px-5 pb-16">
  		<SignInPanel next={next} notice={notice} />
  	</div>
  </main>
  ```
  The page never redirects a signed-in visitor (the credentials view must survive the re-render after the create
  action sets the session cookie).
- `SignInPanel.tsx` (`"use client"`): props `{ next?: string; notice: SignInNotice | null }`.
  `const [demo, createAction, creating] = useActionState<ActionPayloadResponse<DemoCredentials> | undefined>(createDemoAccount, undefined);`
  (`DemoCredentials` with `import type`). If `demo?.ok`, return `<DemoCredentials credentials={demo.payload} />`.
  Otherwise render, in order: the notice (if any) as `<AlertBanner tone={notice.tone} title={notice.title} live={false} className="mb-6" />`;
  `<CreateDemoCard action={createAction} pending={creating} error={demo && !demo.ok ? demo.message : undefined} />`;
  the divider
  `<div className="my-8 flex items-center gap-4 text-sm text-ink-muted"><span aria-hidden="true" className="h-px flex-1 bg-border" />or sign in with email and password<span aria-hidden="true" className="h-px flex-1 bg-border" /></div>`;
  `<SignInForm next={next} />`.
- `CreateDemoCard.tsx`: props `{ action: () => void; pending: boolean; error?: string }`. Takes the place of the
  design's two one-click cards: `<Card emphasis>`, eyebrow `<p className="text-xs font-semibold tracking-eyebrow text-accent uppercase">No registration</p>`,
  `<h2 className="mt-2 text-2xl">Get your own demo account</h2>`,
  `<p className="mt-3 text-ink-muted">You get a dog owner login and a studio admin login that only you can use. Nobody else sees what you do, and everything is deleted after 24 hours.</p>`,
  the error (if any) as `<AlertBanner tone="warning" title={error} className="mt-5" />` (the creation limit, studio
  full, too many attempts or server error: nothing was created and the page stays usable),
  `<form action={action} className="mt-6"><Button type="submit" size="lg" pending={pending} className="w-full sm:w-auto">{pending ? "Creating your demo account…" : "Create a 24-hour demo account"}</Button></form>`.
- `SignInForm.tsx` (`"use client"`): props `{ next?: string }`.
  ```ts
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
  ```
  Render: if `fieldErrors.length > 0`, `<ErrorSummary ref={alertRef} errors={fieldErrors} />` in a `div.mb-6`; else if
  `state && !state.ok`, `<AlertBanner ref={alertRef} focusable tone="error" title={state.message} className="mb-6" />`.
  Then `<form action={formAction} noValidate>`: `{next ? <input type="hidden" name="next" value={next} /> : null}`;
  `<div className="space-y-5">` with
  `<Field id="sign-in-email" name="email" label="Email address" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(event) => setEmail(event.target.value)} error={fields?.email} />`
  and `<Field id="sign-in-password" name="password" label="Password" type="password" autoComplete="current-password" required error={fields?.password} />`;
  then `<div className="mt-6"><Button type="submit" variant="secondary" pending={pending}>{pending ? "Signing in…" : "Sign in"}</Button></div>`.
  On success the action redirects, so there is no success state.
- `DemoCredentials.tsx` (`"use client"`): props `{ credentials: DemoCredentials }` (type import). Focus its heading on
  mount (`useRef<HTMLHeadingElement>` + `useEffect(() => { headingRef.current?.focus(); }, [])`). Render
  `<div className="space-y-6">`:
  `<AlertBanner tone="success" title="Your demo account is ready."><p>You are signed in as the dog owner.</p></AlertBanner>`,
  then `<Card>` with `<h2 ref={headingRef} tabIndex={-1} className="text-2xl">Save these details now</h2>`,
  `<p className="mt-3">They are shown only this once. Both logins use the same password. If you lose it, create a new demo account.</p>`,
  a `<dl className="mt-5 space-y-4">` of three `<div>`s, each `<dt className="text-sm text-ink-muted">` +
  `<dd className="font-semibold break-all">`: "Dog owner email" / `ownerEmail`, "Studio admin email" / `adminEmail`,
  "Password (both logins)" / `password` (its `dd` also `font-mono`),
  `<p className="mt-5 text-sm text-ink-muted">Switch between the two from the header at any time. The account and everything in it is deleted 24 hours after it was created.</p>`,
  and `<ButtonLink href="/account" className="mt-6">Continue to my account</ButtonLink>`.
- Layout: one narrow column at every width (`max-w-narrow` centred, `px-5`), the page head in the wide container as in
  the design; nothing needs a breakpoint except the create button, full width below `sm`. Works at 375px.

Done when: `npm run checks` and `node scripts/check-ui-tokens.mjs --base dev` pass, and in `npm run dev`: pressing
"Create a 24-hour demo account" shows the two emails and the password; signing out and back in with them lands on
`/account` (a 404 until step 12); empty fields show the error summary with focus on it.

### 12. Account and admin landing pages
Files: `app/account/layout.tsx`, `app/account/page.tsx`, `app/admin/layout.tsx`, `app/admin/page.tsx` (all new)

No design: they follow the sign-in page's `PageHeader` and tokens.
- `app/account/layout.tsx`: `export default async function AccountLayout({ children }: LayoutProps<"/account">) { await requireOwnerPage("/account"); return children; }`
  with a comment that it is the belt-and-braces check; the page checks too.
- `app/account/page.tsx`: `metadata.title = "Your account"`. `const session = await requireOwnerPage("/account");`
  ```tsx
  <main className="flex-1">
  	<PageHeader eyebrow="Dog owner" title="Your account" lead={<>Signed in as {session.user.name} ({session.user.email}).</>} />
  	<div className="mx-auto w-full max-w-6xl px-5 pb-16">
  		<p className="max-w-2xl text-ink-muted">This demo account and everything in it is deleted 24 hours after it was created.</p>
  	</div>
  </main>
  ```
- `app/admin/layout.tsx` and `app/admin/page.tsx`: the same with `requireAdminPage("/admin")`, `LayoutProps<"/admin">`,
  title "Studio admin", eyebrow "Studio", heading "Studio admin".

Done when: `npm run checks` passes; signed in as the owner, `/account` shows the owner's name and email and `/admin`
redirects to `/sign-in?need=admin&next=%2Fadmin` with the "Sign in as a studio admin to see that page." notice.

### 13. Temporary site header
Files: `components/SiteHeader.tsx` (new), `components/SwitchRoleButton.tsx` (new), `app/layout.tsx` (change)

Temporary until public-pages replaces it with the designed topbar and drawer; say so in a comment at the top of
`SiteHeader.tsx`.
- `SwitchRoleButton.tsx` (`"use client"`): props `{ currentRole: Role }` (`import type { Role } from "@/lib/prisma"`).
  `const [state, formAction, pending] = useActionState<ActionResponse | undefined>(switchDemoRole, undefined);`
  Label `currentRole === "ADMIN" ? "Switch to dog owner" : "Switch to studio admin"`. Render
  `<form action={formAction} className="flex flex-col items-end gap-1"><Button type="submit" variant="quiet" size="sm" pending={pending}>{pending ? "Switching…" : label}</Button>{state && !state.ok ? <p role="alert" className="text-sm font-medium text-danger">{state.message}</p> : null}</form>`.
- `SiteHeader.tsx` (async Server Component): `const user = await getSignedInUser();`
  ```tsx
  <header className="border-b border-border bg-surface">
  	<div className="mx-auto flex min-h-18 w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2">
  		<Link href="/" className="mr-auto">
  			<Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay" width={151} height={32} priority />
  		</Link>
  		{user ? (
  			<div className="flex flex-wrap items-center justify-end gap-2">
  				<span className="text-sm text-ink-muted">Signed in as {user.role === "ADMIN" ? "studio admin" : "dog owner"}</span>
  				<SwitchRoleButton currentRole={user.role} />
  				<form action={signOutAction}>
  					<Button type="submit" variant="secondary" size="sm">Sign out</Button>
  				</form>
  			</div>
  		) : (
  			<ButtonLink href="/sign-in" size="sm">Sign in</ButtonLink>
  		)}
  	</div>
  </header>
  ```
- `app/layout.tsx`: render `<SiteHeader />` before `{children}` in `<body>`. Reading the session here makes every
  page render per request; that is accepted until public-pages (comment it).

Done when: `npm run checks` and the ui tokens check pass; in `npm run dev`, after creating a demo the header shows
"Signed in as dog owner"; "Switch to studio admin" lands on `/admin` and "Switch to dog owner" back on `/account`;
"Sign out" lands on `/sign-in`.

### 14. Docs
Files: `CLAUDE.md`, `docs/data-model.md` (new), `docs/README.md`, `docs/engineering-conventions.md`,
`docs/feature-list.md`, `docs/project-description.md` (all changes except the new one)

- `docs/data-model.md`: a short note: `DemoSession` owns everything a visitor makes; `User` (one OWNER and one ADMIN
  per demo session, unique on `demoSessionId` + `role`); `LoginAttempt` (failed sign-ins and role switches, 15-minute
  window, pruned on write). The rule for later features: every model holding visitor or studio data has a required
  `demoSessionId` with `onDelete: Cascade` and an index, and every DAL read and write filters by
  `session.user.demoSessionId`. Expiry: dead at `expiresAt` (sign-in refused, session ends), rows deleted later by
  demo-maintenance. Link it from `docs/README.md`.
- `CLAUDE.md`: replace the Auth bullet's second sentence onwards with: no registration; `/sign-in` creates a 24-hour
  demo session with its own owner and admin logins (one shared password, shown once); login throttling in
  `lib/auth/authorize.ts`; the role switch is the `demo-switch` Credentials provider. Change the `db:seed` row to
  "Create and apply a migration / run the seed (creates no users)". Add a convention bullet: every model holding
  visitor or studio data carries a required `demoSessionId`, and DAL queries filter by it (see `docs/data-model.md`).
- `docs/engineering-conventions.md`: add bullets for the client IP rule (X-Real-IP, else the last X-Forwarded-For
  entry; stored only as an HMAC keyed with `AUTH_SECRET`), the session callback living in `auth.config.ts` so the proxy
  shares it, and `TooManyAttempts` carrying its own `CredentialsSignin` code.
- `docs/feature-list.md`: demo-auth row: "Credentials auth (bcrypt, JWT sessions, role checks, login throttling); no
  registration: visitors create a 24-hour demo session with its own owner and admin logins, behind a cap and a rate
  limit; role switch". demo-maintenance row: drop "reseed the shared admin data" (purge demo sessions past their
  expiry, regenerate upcoming sessions).
- `docs/project-description.md`: under Demo accounts, replace both bullets with one saying each visitor creates a
  private 24-hour demo session holding its own owner and admin logins (no shared admin); under Technical setup, Auth:
  "real credentials auth (hashed passwords, sessions, role checks, throttling); 24-hour demo accounts created from the
  sign-in page; no registration flow"; under Hosting and care, the scheduled job no longer reseeds a shared admin.
- Run `npx prettier --write CLAUDE.md` and then `npm run format:check`; if it lists any other file this feature
  changed, run `npx prettier --write` on those files and include them in the commit.

Done when: `npm run checks` passes and `npm run format:check` lists no file this feature changed.

### 15. Leave-page warning on the credentials view
Files: `app/sign-in/_components/DemoCredentials.tsx` (change)

Added for Kit's review request (feedback.md #10). The show-once password is lost for good if the visitor leaves the
view, so ask before the browser unloads the page, and say so on the page.
- Add a second `useEffect` after the heading-focus one:
  ```tsx
  // While the show-once password is on screen, ask before a reload, a closed tab or a full-page navigation discards it.
  // Client-side navigations ("Continue to my account", the header's Server Action buttons) don't fire beforeunload.
  useEffect(() => {
  	function warnBeforeLeaving(event: BeforeUnloadEvent) {
  		event.preventDefault();
  		// Older browsers show the prompt only when returnValue is set as well.
  		event.returnValue = "";
  	}
  	window.addEventListener("beforeunload", warnBeforeLeaving);
  	return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, []);
  ```
- Directly after the "They are shown only this once..." paragraph, add the note:
  `<p className="mt-3 font-semibold">Don't leave this page until you've saved these.</p>`.
- Nothing else changes (`SignInPanel.tsx` is untouched: the listener lives and dies with `DemoCredentials`).

Done when: `npm run checks` and `node scripts/check-ui-tokens.mjs --base dev` pass; in `npm run dev`, after creating a
demo, reloading the page shows the browser's "Leave site?" prompt, and after "Continue to my account" a reload of
`/account` shows none.

### 16. Copy-password button on the credentials view
Files: `app/sign-in/_components/DemoCredentials.tsx` (change)

Added for Kit's review request (feedback.md #11).
- Imports: `useState` from `react` alongside `useEffect` and `useRef`; `Button` from `@/components/ui/Button`.
- In the component:
  ```tsx
  // Empty until the first copy; the status region stays mounted so screen readers announce the change politely.
  const [copyStatus, setCopyStatus] = useState("");
  async function copyPassword() {
  	try {
  		await navigator.clipboard.writeText(credentials.password);
  		setCopyStatus("Password copied.");
  	} catch {
  		// Any failure means the same to the visitor (permission refused, no clipboard API outside a secure context):
  		// the value is still selectable by hand.
  		setCopyStatus("Couldn't copy the password. Select it and copy it yourself.");
  	}
  }
  ```
- Add `select-all` to the className of each of the three `<dd>`s (so one click or tap selects the whole value):
  `font-semibold break-all select-all`, and the password's `font-semibold break-all select-all font-mono`.
- Directly after the `</dl>`, add:
  ```tsx
  <div className="mt-4 flex flex-wrap items-center gap-3">
  	<Button
  		variant="secondary"
  		size="sm"
  		onClick={() => {
  			void copyPassword();
  		}}
  	>
  		Copy password
  	</Button>
  	<p role="status" className="text-sm text-ink-muted">
  		{copyStatus}
  	</p>
  </div>
  ```
  (`Button` defaults to `type="button"`.)

Done when: `npm run checks` and `node scripts/check-ui-tokens.mjs --base dev` pass; in `npm run dev`, after creating a
demo, "Copy password" puts the password on the clipboard and shows "Password copied.", and clicking a value selects
all of it.

## Behaviour the tests must cover

Existing tests that change because the plan changes the behaviour (the test writer updates them; none is deleted):
- `__tests__/utils/db.ts`: `createUser` must create or take a demo session; add a `createDemoSession` factory
  (and one for login attempts if useful). `__tests__/integration/prisma.test.ts` keeps working through it.
- `__tests__/unit/auth.test.ts`: the jwt re-check now selects the demo session's `expiresAt`; the sign-in branch
  needs `demoSessionId` and `demoExpiresAt`; the `session` callback now lives in `authConfig.callbacks` (still reached
  through the config passed to `NextAuth`) and needs `demoSessionId` to produce a user.
- `__tests__/unit/lib/auth/authorize.test.ts`: `authorize` now throttles, hashes the IP and selects the demo session,
  so the `findUnique` call shape and the returned user change, and its mocks need the throttle and `AUTH_SECRET`.

Rules to prove:
- Sign-in (`authorize`): right login returns the user with `demoSessionId` and `demoExpiresAt` and no password hash;
  unknown email and wrong password both return null with a bcrypt compare each (dummy hash for unknown); a login whose
  demo session is past `expiresAt` returns null even with the right password; each of those failures records one
  `FAILED_SIGN_IN` attempt; bad input touches nothing.
- Throttle: after 5 failed attempts in 15 minutes for one email (from any IPs), or from one IP (for any emails), the
  next call to `authorize` throws the `too_many_attempts` error, before any password check, even with the right
  password; attempts older than 15 minutes don't count; a throttled attempt is not recorded. Proved by calling
  `authorize` directly (standards §6), and through `signInWithPassword` (shows "Too many attempts, try again in a few
  minutes."). Old rows are pruned when a new one is written.
- Client IP: `X-Real-IP` wins; otherwise the last `X-Forwarded-For` entry, never the first; "unknown" with neither;
  `hashIp` is stable for one IP, differs between IPs, never contains the IP, and throws without `AUTH_SECRET`.
- Landing (`safeNextPath`, `roleHome`, `requiredRole`, `signInPath`): owner home `/account`, admin home `/admin`; a
  same-site path the role may open is returned (normalised); `/admin...` refused for an owner and `/account...` for an
  admin; refused: absolute URLs, `//host`, `/\host`, `/%09/host`-style and raw tab/newline tricks, `javascript:`, empty,
  non-strings, over 2048 characters, `/sign-in` and `/api/` paths.
- `signInWithPassword`: field errors with the design's messages (empty email, malformed email, empty password; a
  1-character password is accepted); one generic message for unknown email and wrong password; redirect to a safe
  `next` or the role home; email trimmed and lower-cased.
- Demo creation (`createDemoSession`, integration): creates one demo session expiring 24 hours later, an OWNER and an
  ADMIN with distinct `@nama-stay.demo` emails, both storing the same bcrypt hash of the returned password, and the
  plain password stored nowhere; the 6th creation from one IP hash within an hour is refused with `retryInMinutes`
  from the oldest one (a different IP is not affected; an older-than-an-hour one doesn't count); with 200 live demo
  sessions the next is refused (expired ones don't count); nothing is created when refused; concurrent creations
  can't exceed the cap or the hourly limit.
- `createDemoAccount`: returns the credentials and signs the owner in; the limit and full messages exactly as in the
  description, with N minutes; refused with "Too many attempts" when the IP is sign-in throttled; nothing created then.
- Expiry: the jwt callback turns a token past `demoExpiresAt` into `{ demoExpired: true }` without a database call;
  the re-check after 5 minutes does the same when the database says the demo expired; the session callback gives no
  user and `demoExpired: true` for an expired token (also for a stale token whose `demoExpiresAt` has passed); the DAL
  returns `EXPIRED` for actions and page helpers redirect to `/sign-in?expired=1`; the sign-in page then shows "Your
  demo account has expired. Create a new one."
- DAL: missing session rejected before any Prisma call (all helpers); `requireOwnerPage` / `requireAdminPage` redirect
  signed-out and wrong-role visitors to `/sign-in?need=owner|admin&next=<path>`; `getSignedInUser` returns null for an
  expired or missing session. The proxy's `authorized` sends a signed-out visitor on `/account` or `/admin/...` to the
  same URLs, an expired one to `/sign-in?expired=1`, and leaves public paths alone.
- Role switch (`authorizeSwitch`, integration with a real encoded JWT via `encode` from `next-auth/jwt`): returns the
  other login of the caller's own demo session; ignores anything in the body; null without a valid cookie, for an
  expired demo session, or for a user whose demo session has no other login; throws `too_many_attempts` after 10
  switches in 15 minutes from one IP or for one demo session; each switch records a `SWITCH` attempt.
  `switchDemoRole` redirects to the other role's home, returns "Too many attempts" when throttled, and redirects an
  expired visitor to `/sign-in?expired=1`.
- Isolation: two demo sessions' logins can't reach each other: the switch only ever returns a login of the same demo
  session, and an owner session can't pass `requireAdmin`/`requireAdminPage`.
- Sign-in page (unit, jsdom): the notice for each search param (`expired`, `error`+`code`, `need=admin|owner`); the
  error summary lists each field error, links to its field, and receives focus; the generic and throttle messages show
  in an alert that receives focus; the create card shows the pending label and the limit/full messages; after a
  successful create the credentials view shows both emails and the password once and links to `/account`.
- Credentials view, leave-page warning (feedback #10): while `DemoCredentials` is mounted, a `beforeunload` event is
  cancelled (`defaultPrevented` true); after it unmounts, the listener is gone (the event is not cancelled); the note
  "Don't leave this page until you've saved these." is shown.
- Credentials view, copy (feedback #11): "Copy password" writes exactly the password to the clipboard and the status
  region (role status, present before the click) then says "Password copied."; when `writeText` rejects, or the
  clipboard API is missing, it says "Couldn't copy the password. Select it and copy it yourself." and nothing throws;
  the three values carry `select-all`.
- Header: signed out shows "Sign in"; signed in as owner shows "Switch to studio admin" and "Sign out"; as admin
  "Switch to dog owner".
- Migration and seed: the seed creates no users.

## Out of scope
- The purge of expired demo sessions and their rows (demo-maintenance); this feature records `expiresAt` only.
- Studio data and its cloning per demo session (studio-schema extends `createDemoSession`); dogs, bookings, inbox.
- The designed topbar, drawer, demo banner and footer (public-pages); the header here is temporary.
- Password reset, registration, email verification.
- Guarding client-side navigations away from the credentials view (the header's switch and sign-out buttons, the
  in-app back button): `beforeunload` does not fire for them (see Assumptions).
- noindex and other SEO metadata (public-pages).

## Assumptions
- The role switch limit is 10 switches per 15 minutes from one IP or for one demo session, with the sign-in throttle's
  window and message ("rate limited like sign-in", without making visitors who explore both roles hit it quickly).
- IPs are hashed with HMAC-SHA256 keyed by `AUTH_SECRET` (domain-separated), so no new env var or server change.
- The show-once credentials page is a view of `/sign-in` rendered from the create action's response, not its own URL,
  so the plain password never sits in a URL, cookie or database row; a reload loses it, which is "shown once".
- Generated logins: `owner.<10 hex>@nama-stay.demo` and `admin.<same>@nama-stay.demo`, named "Demo dog owner" and
  "Demo studio admin"; the password is 16 random URL-safe characters.
- A signed-in visitor opening the other role's page is sent to `/sign-in` with the "Sign in as ... to see that page"
  notice (the header's switch button is right there), rather than to their own home.
- The generic failure message is "That email and password don't match a demo account. Check them, or create a new
  demo account."; the sign-in page's lead is rewritten for the create button.
- A successful sign-in doesn't clear earlier failed attempts, and refused (throttled) attempts aren't recorded.
- Creating a demo is refused with "Too many attempts" while the visitor's IP is sign-in throttled, since the new owner
  could not be signed in.
- Sign out lands on `/sign-in`.
- The migration deletes existing `User` rows (only the seeded shared admin exists).
- Reading the session in the root layout makes every page dynamic until public-pages revisits the header.
- The leave-page warning (step 15) is the browser's own `beforeunload` prompt, so it covers a reload, closing the tab,
  typing a new address and a back press that leaves the app. Client-side navigations don't fire `beforeunload`: the
  header's "Switch to studio admin" and "Sign out" (Server Action forms) and an in-app back press still leave without a
  prompt; the on-page note "Don't leave this page until you've saved these." covers those. "Continue to my account"
  deliberately leaves without a prompt.
- Copy messages: "Password copied." and "Couldn't copy the password. Select it and copy it yourself." Only the password
  gets a copy button (the emails are easy to retype and are selectable with `select-all`).
