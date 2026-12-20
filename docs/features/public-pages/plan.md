# Public pages: plan

## Approach

The public site is built from Server Components on the existing tokens (`app/globals.css` already holds the design's
colours, type scale and radii) and the `components/ui` kit, with three new kit pieces (`Badge`, `Eyebrow`, an icon
button style). The root layout gets the site chrome: a skip link, the demo banner, the rewritten `SiteHeader` (same
file, designed topbar plus a native `<dialog>` drawer), one `<main id="main">` for every page, and a footer that picks
the full or compact variant from the path. The header's look and links come from the signed-in role (one link list per
role in `lib/site/navigation.ts`); only the current-link marking and the drawer need client code. Studio content comes
through the existing DAL (`listClassTypes`, `listInstructors`), so signed-out visitors get the template without a
database read and signed-in visitors see their own demo session. Static copy lives in typed constants (`lib/content/`)
and in [copy.md](copy.md). The FAQ uses native `<details>` disclosures, so it needs no JavaScript. noindex is set twice
(robots metadata and an `X-Robots-Tag` header from `next.config.ts`); errors are logged server-side through
`instrumentation.ts`'s `onRequestError` with `@kithamm/logger`, and the error pages show no details. The accessibility
check is Playwright with axe, run against a production build on port 3100 backed by its own throwaway database on
`postgres_test` (`nama_stay_a11y_test`), so it never touches the dev data or the integration tests' clones.

General rules for every step: follow `docs/project-standards.md` (tabs, double quotes, `@/` imports, no hex, no inline
styles, no arbitrary Tailwind values: every class below is a token or a default Tailwind utility). Every `<button>` gets
`cursor-pointer`. Run `npm run format` before each commit. Where a step names copy, take it word for word from
[copy.md](copy.md).

## Changes at a glance

- Data model: none
- Dependencies: `@playwright/test` and `@axe-core/playwright` (devDependencies) for the accessibility check the
  description asks for; Chromium for Playwright installed once with `npx playwright install chromium`
- Routes, actions and components:
  - new pages: `app/classes/page.tsx`, `app/instructors/page.tsx`, `app/faq/page.tsx`, `app/demo-notice/page.tsx`,
    `app/accessibility/page.tsx`, `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`, `app/robots.ts`
  - changed pages: `app/page.tsx` (Home), `app/layout.tsx`, `app/account/page.tsx`, `app/admin/page.tsx`,
    `app/sign-in/page.tsx` (their own `<main>` moves to the layout)
  - new: `app/fonts.ts`, `app/_components/ClassCard.tsx`, `instrumentation.ts`
  - components: `components/SiteHeader.tsx` (rewritten), new `components/DemoBanner.tsx`, `components/NavLinks.tsx`,
    `components/MobileMenu.tsx`, `components/SiteFooter.tsx`, `components/FooterByPath.tsx`,
    `components/StatusScreen.tsx`, `components/ui/Badge.tsx`, `components/ui/Eyebrow.tsx`; changed
    `components/ui/icons.tsx`, `components/ui/button-classes.ts`, `components/ui/PageHeader.tsx`,
    `components/SwitchRoleButton.tsx`
  - lib: `lib/site/navigation.ts`, `lib/site/site-url.ts`, `lib/site/source-code.ts`, `lib/site/metadata.ts`,
    `lib/studio/class-facts.ts`, `lib/content/image-sizes.ts`, `lib/content/home.ts`, `lib/content/faq.tsx`
  - config and tooling: `next.config.ts` (headers), `playwright.config.ts`, `scripts/a11y-server.mjs`, `package.json`
    (`test:a11y`), `.env.example` (`SOURCE_CODE_URL`), `.gitignore`
  - static: `public/brand/nama-stay-lockup-on-dark.svg`, `public/images/**` (Kit's images)
  - no server actions are added or changed
- Exceptions to the gate (`allowed-changes`):
  - `config playwright.config.ts`: the new accessibility check needs a Playwright config (a test config the gate
    watches)
  - `config scripts/pr-gate.config.sh`: `checks.json` already lists "accessibility", so `STEPS_CHECKS` needs a matching
    entry. The hook lets only Kit edit that file: **Kit adds `"accessibility|npm run test:a11y"` as the last
    `STEPS_CHECKS` entry by hand before the first `/gate`.** The builder never touches it.
  - `scripts package.json`: adds the `test:a11y` script the new check runs
  - No test file is deleted: `components/SiteHeader.tsx` keeps its path and export, so
    `__tests__/unit/components/SiteHeader.test.tsx` still compiles; the test writer rewrites it for the new header.

## Build order

### 1. Check the images
Files: none changed.

The pages need Kit's images. Run `ls -la public/images/classes public/images/instructors public/images/home` and
`file` on each file. These must all exist, as webp, at exactly these sizes:

| Files | Size (width × height) |
| --- | --- |
| `public/images/classes/puppy-flow.webp`, `senior-dog-gentle-stretch.webp`, `anxious-dog-calm-class.webp`, `doga.webp` | 1200 × 750 |
| `public/images/instructors/imogen-aldous.webp`, `tomas-varga.webp`, `ines-okafor-reid.webp`, `ravi-menon.webp` | 800 × 1000 |
| `public/images/home/hero.webp` | 1200 × 960 |
| `public/images/home/gallery-1.webp` to `gallery-5.webp` | 600 × 800 |

If any file is missing or a size differs, stop: log `- <datetime> plan problem: step 1, images missing or wrong size:
<which>` and ask Kit to add them. Do not create placeholder images. Do not commit anything in this step if they are
not there; if they are present but uncommitted, commit them as `feat(public-pages): add studio images`.

Done when: all 13 files exist at the sizes above and are committed.

### 2. Tokens, fonts and base styles
Files: `app/globals.css` (change), `app/fonts.ts` (new), `app/layout.tsx` (change)

In `app/globals.css`, inside `@theme`:
- after `--color-info-soft`, add the one new colour role (the design's two near-identical light greys on ink, `#cfd9cf`
  and `#d9e1d8`, merged):
  ```css
  --color-on-ink-muted: #d9e1d8; /* secondary text and headings on ink (footer) */
  ```
- after `--ease-calm`, add the two animations:
  ```css
  /* The drawer slides in from the left; the hero image breathes very slowly. Both stop under prefers-reduced-motion. */
  --animate-drawer: drawer 360ms var(--ease-calm);
  --animate-breathe: breathe 14s ease-in-out infinite;
  @keyframes drawer {
  	from {
  		transform: translateX(-100%);
  	}
  	to {
  		transform: none;
  	}
  }
  @keyframes breathe {
  	0%,
  	100% {
  		transform: scale(1);
  	}
  	50% {
  		transform: scale(1.04);
  	}
  }
  ```
In `@layer base`, after the `[tabindex="-1"]:focus` rule, add (the FAQ's `<summary>` draws its own plus icon):
```css
summary {
	list-style: none;
}
summary::-webkit-details-marker {
	display: none;
}
```

Create `app/fonts.ts`, moving the two font loaders out of the layout so `app/global-error.tsx` can use them too. The
404 code uses weight 300 and the hero tagline is italic:
```ts
import { Cormorant_Garamond, Figtree } from "next/font/google";

// Shared by the root layout and global-error, which renders its own <html> and so needs the fonts again.
export const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
export const cormorant = Cormorant_Garamond({
	variable: "--font-cormorant",
	subsets: ["latin"],
	weight: ["300", "400", "500", "600"],
	style: ["normal", "italic"],
});
export const fontVariables = `${figtree.variable} ${cormorant.variable}`;
```
In `app/layout.tsx`, remove the `next/font/google` import and the two loaders, import `fontVariables` from
`@/app/fonts`, and use `className={`${fontVariables} h-full`}` on `<html>`. Nothing else changes yet.

Done when: `npm run checks` passes and the dev server renders the current pages in the same fonts.

### 3. UI kit additions
Files: `components/ui/Badge.tsx` (new), `components/ui/Eyebrow.tsx` (new), `components/ui/PageHeader.tsx` (change),
`components/ui/icons.tsx` (change), `components/ui/button-classes.ts` (change), `components/SwitchRoleButton.tsx`
(change)

`components/ui/Badge.tsx`:
```tsx
import type { ReactNode } from "react";

export type BadgeTone = "brand" | "info" | "accent";

// Static class strings, so Tailwind sees every class. Each pair meets AA for small bold text.
const TONES: Record<BadgeTone, string> = {
	brand: "bg-brand-soft text-ink",
	info: "bg-info-soft text-info",
	accent: "bg-accent-soft text-accent",
};

/** A small label: a class's duration (info), capacity (brand) or "Owner joins" (accent). */
export function Badge({ tone = "brand", children }: { tone?: BadgeTone; children: ReactNode }) {
	return (
		<span className={`inline-flex max-w-full items-center gap-1.5 rounded-sm px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
			{children}
		</span>
	);
}
```

`components/ui/Eyebrow.tsx`: `export function Eyebrow({ children, className }: { children: ReactNode; className?: string })`
returning `<p className={`text-xs font-semibold tracking-eyebrow text-accent uppercase ${className ?? ""}`}>`. Change
`PageHeader` to render `<Eyebrow>{eyebrow}</Eyebrow>` instead of its own `<p>` (same classes, same output).

`components/ui/icons.tsx`: add a private helper and four icons (paths from the design's icon set). Leave the existing
four icons as they are.
```tsx
function LineIcon({ className, children }: { className?: string; children: ReactNode }) {
	return (
		<svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
			strokeLinejoin="round" aria-hidden="true" focusable="false">
			{children}
		</svg>
	);
}
export const MenuIcon = ({ className }: { className?: string }) => <LineIcon className={className}><path d="M4 7h16M4 12h16M4 17h16" /></LineIcon>;
export const CloseIcon = ... <path d="M6 6l12 12M18 6L6 18" />
export const ArrowIcon = ... <path d="M5 12h14M13 6l6 6-6 6" />
export const PlusIcon = ... <path d="M12 5v14M5 12h14" />
```
(Write them as `export function` declarations like the existing icons; `import type { ReactNode } from "react"`.)

`components/ui/button-classes.ts`: add, below `buttonClasses`:
```ts
/** The round icon-only button (menu, close). Its accessible name comes from aria-label. */
export const ICON_BUTTON_CLASSES =
	"inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-2 border-border-strong bg-surface-raised text-ink transition-colors duration-360 ease-calm hover:bg-brand-soft";
```

`components/SwitchRoleButton.tsx`: add an optional `block?: boolean` prop. With `block`, the form is
`className="grid gap-1"` and the `Button` gets `block`; without it, keep today's `flex flex-col items-start gap-1` and
no `block`. Used full width in the drawer.

Done when: `npm run checks` passes and the sign-in, account and admin pages look unchanged.

### 4. Site helpers and content
Files: `lib/site/navigation.ts`, `lib/site/site-url.ts`, `lib/site/source-code.ts`, `lib/site/metadata.ts`,
`lib/studio/class-facts.ts`, `lib/content/image-sizes.ts`, `lib/content/home.ts`, `lib/content/faq.tsx` (all new),
`.env.example` (change)

All pure (no `server-only`, no Prisma at runtime), so client components can import `navigation.ts`.

`lib/site/navigation.ts`, the one list per role:
```ts
// Only pages that exist are linked (description: "Only link what exists"). Each later feature adds its own links here.
import type { Role } from "@/lib/prisma";

export type NavLink = { label: string; href: string };

const CLASSES: NavLink = { label: "Classes", href: "/classes" };
const INSTRUCTORS: NavLink = { label: "Instructors", href: "/instructors" };
const FAQ: NavLink = { label: "FAQ", href: "/faq" };

export const GUEST_NAV: readonly NavLink[] = [CLASSES, INSTRUCTORS, FAQ];
export const OWNER_NAV: readonly NavLink[] = [CLASSES, INSTRUCTORS, FAQ, { label: "My account", href: "/account" }];
export const ADMIN_NAV: readonly NavLink[] = [
	{ label: "Studio admin", href: "/admin" },
	{ label: "Public site", href: "/" },
];
export const FOOTER_STUDIO_LINKS: readonly NavLink[] = [CLASSES, INSTRUCTORS, FAQ];

/** The header and drawer links for a role; null is a signed-out visitor. */
export function navFor(role: Role | null): readonly NavLink[] { /* ADMIN -> ADMIN_NAV, OWNER -> OWNER_NAV, null -> GUEST_NAV */ }

/** The footer's Account column: where this visitor signs in or goes back to, then the demo notice and accessibility. */
export function footerAccountLinks(role: Role | null): readonly NavLink[] {
	// first item: null -> { "Sign in", "/sign-in" }, OWNER -> { "My account", "/account" }, ADMIN -> { "Studio admin", "/admin" }
	// then { "Demo notice and privacy", "/demo-notice" }, { "Accessibility", "/accessibility" }
}

/** True when `href` is the page at `pathname` or a parent of it. "/" matches only itself. */
export function isCurrentPath(pathname: string | null, href: string): boolean {
	if (!pathname) return false;
	if (href === "/") return pathname === "/";
	return pathname === href || pathname.startsWith(`${href}/`);
}
```

`lib/site/site-url.ts`:
```ts
// The public hostname. metadataBase uses NEXT_PUBLIC_SITE_URL (baked in at build, standards §4) and falls back to it.
export const PUBLIC_SITE_URL = "https://nama-stay.kitmakesthings.com";

export function siteUrl(): URL {
	const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
	if (raw) {
		try {
			return new URL(raw);
		} catch {
			// A malformed value falls back rather than failing every page's metadata.
		}
	}
	return new URL(PUBLIC_SITE_URL);
}
```

`lib/site/source-code.ts` (read at the point of use, so the setting changes without a rebuild):
```ts
/**
 * The public source repository from SOURCE_CODE_URL, without a trailing slash, or null when unset or not an https URL.
 * Source links render only when this is set, so nothing points at the repository while it is private.
 */
export function sourceCodeUrl(): string | null {
	const raw = process.env.SOURCE_CODE_URL?.trim();
	if (!raw) return null;
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return null;
	}
	if (url.protocol !== "https:") return null;
	return url.toString().replace(/\/+$/, "");
}

/** Where to report a problem: the repository's issues page, or null without a source URL. */
export function sourceIssuesUrl(): string | null {
	const base = sourceCodeUrl();
	return base ? `${base}/issues` : null;
}
```

`lib/site/metadata.ts`:
```ts
import type { Metadata } from "next";

export const SITE_NAME = "Nama-Stay";

type PageMeta = { title: string; description: string; path: string; absoluteTitle?: boolean };

/** Title, description, canonical URL and Open Graph basics for a public page. Relative URLs resolve on metadataBase. */
export function pageMetadata({ title, description, path, absoluteTitle = false }: PageMeta): Metadata {
	return {
		title: absoluteTitle ? { absolute: title } : title,
		description,
		alternates: { canonical: path },
		// A page's openGraph replaces the layout's, so the shared fields are repeated here.
		openGraph: {
			type: "website",
			siteName: SITE_NAME,
			locale: "en_GB",
			url: path,
			title: absoluteTitle ? title : `${title} · ${SITE_NAME}`,
			description,
		},
	};
}
```

`lib/studio/class-facts.ts` (the Classes page's facts and the Home card's short text):
```ts
import type { StudioClassType } from "@/lib/studio/template";

/** The text up to and including the first ". ", or all of it: the Home card shows one sentence of the blurb. */
export function firstSentence(text: string): string {
	const end = text.indexOf(". ");
	return end === -1 ? text : text.slice(0, end + 1);
}

/** "8 dogs", or "6 dog and owner pairs" for a class the owner joins. Singular for 1. */
export function capacityLabel({ capacity, ownerAttends }: Pick<StudioClassType, "capacity" | "ownerAttends">): string {
	if (ownerAttends) return `${capacity} dog and owner ${capacity === 1 ? "pair" : "pairs"}`;
	return `${capacity} ${capacity === 1 ? "dog" : "dogs"}`;
}

/** "Joins in on the mat" when the owner attends, otherwise "Does not take part." and the owner note. */
export function ownerLabel({ ownerAttends, ownerNote }: Pick<StudioClassType, "ownerAttends" | "ownerNote">): string {
	return ownerAttends ? "Joins in on the mat" : `Does not take part. ${ownerNote}`.trim();
}
```

`lib/content/image-sizes.ts`:
```ts
// Images are shipped pre-sized as webp and the optimizer is off (standards §4), so these match the files in
// public/images and give every <Image> its real width and height (no layout shift).
export const CLASS_IMAGE_SIZE = { width: 1200, height: 750 } as const;
export const INSTRUCTOR_IMAGE_SIZE = { width: 800, height: 1000 } as const;
export const HERO_IMAGE_SIZE = { width: 1200, height: 960 } as const;
export const GALLERY_IMAGE_SIZE = { width: 600, height: 800 } as const;
```

`lib/content/home.ts`: types `ContentImage = { src: string; alt: string }` and
`Testimonial = { quote: string; by: string }`, and:
- `HERO_IMAGE: ContentImage = { src: "/images/home/hero.webp", alt: "Soft morning light on a pale wooden floor. A
  beagle in a long, relaxed downward stretch on a sage mat. Studio window out of focus behind." }`
- `GALLERY_IMAGES: readonly ContentImage[]`, `src` `/images/home/gallery-1.webp` to `gallery-5.webp`, alts in order:
  1. "Soft light across a pale floor, a row of rolled mats. Empty, quiet."
  2. "A beagle mid-stretch, front paws forward, back end high. Side-on, low angle."
  3. "Close on a dog’s paws and the edge of a sage mat. Shallow focus."
  4. "The studio entrance: a wooden bench, folded blankets, a water bowl."
  5. "An owner and dog resting side by side after class, backs to the camera."
- `TESTIMONIALS: readonly Testimonial[]`: the two from copy.md (`quote` with its curly quotes, `by` the attribution).
  A comment says they are invented quotes on a clearly fictional site, and no review structured data is emitted.

`lib/content/faq.tsx`:
```tsx
import Link from "next/link";
import type { ReactNode } from "react";

/** One FAQ entry. `id` is stable for tests and anchors; the answer may hold a link. */
export type FaqItem = { id: string; question: string; answer: ReactNode };

// The design's answers that are true today. "Can I cancel a booking?" arrives with class-booking, the contact card with
// contact-form.
export const FAQ_ITEMS: readonly FaqItem[] = [ /* the 7 items from copy.md, in order */ ];
```
Item 7's answer is a fragment: the text, then `<Link href="/demo-notice">Read the demo notice</Link>.`

`.env.example`: after `NEXT_PUBLIC_SITE_URL`, add:
```
# Optional. The public source repository (https), linked from the footer, the demo notice and the accessibility
# statement. Leave it empty while the repository is private: the links are hidden. Read per request, so no rebuild.
SOURCE_CODE_URL=
```

Done when: `npm run checks` passes.

### 5. Site header, drawer and layout
Files: `components/DemoBanner.tsx` (new), `components/NavLinks.tsx` (new), `components/MobileMenu.tsx` (new),
`components/SiteHeader.tsx` (rewrite), `app/layout.tsx` (change), `app/account/page.tsx`, `app/admin/page.tsx`,
`app/sign-in/page.tsx` (change)

`components/DemoBanner.tsx` (no hooks, no server imports: `global-error` uses it too):
```tsx
<div role="region" aria-label="Demo notice" className="bg-ink px-5 py-2 text-center text-sm text-surface">
	Nama-Stay is a fictional demo. There are no real classes, dogs or emails.{" "}
	<Link href="/demo-notice" className="font-semibold text-surface hover:text-surface-raised">Read the demo notice</Link>
</div>
```
Every link on an ink background sets `text-surface hover:text-surface-raised` itself: the base `a:hover` colour is
`brand-hover`, which would vanish on ink.

`components/NavLinks.tsx` (`"use client"`; it needs the path for `aria-current`):
```tsx
type NavLinksProps = { links: readonly NavLink[]; label: string; variant: "bar" | "drawer" };
```
Reads `usePathname()`. Renders `<nav aria-label={label}>` with one `next/link` per link, `aria-current="page"` when
`isCurrentPath(pathname, link.href)`, else `undefined`.
- `bar`: nav `hidden items-center gap-1 lg:flex`; link `inline-flex min-h-11 items-center border-b-2 px-3 text-sm
  font-medium text-ink no-underline transition-colors hover:bg-brand-soft hover:text-ink`, plus
  `border-accent font-bold` when current, `rounded-full border-transparent` otherwise.
- `drawer`: nav `grid p-3`; link `flex min-h-12 items-center rounded-md px-4 font-medium text-ink no-underline
  hover:bg-brand-soft hover:text-ink`, plus `bg-brand-soft font-bold` when current.

`components/MobileMenu.tsx` (`"use client"`), the menu button and the drawer:
```tsx
type MobileMenuProps = { children: ReactNode };

/**
 * The drawer below lg: a native modal <dialog>, so the page behind is inert, Tab stays inside and Escape closes it.
 * Focus goes back to the menu button on close.
 */
export function MobileMenu({ children }: MobileMenuProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	// A click on the backdrop lands on the dialog itself; a click on a link inside navigates, and the drawer must not stay
	// open over the next page (the layout, and this component, persist across navigation).
	function handleClick(event: MouseEvent<HTMLDialogElement>) {
		const onLink = event.target instanceof Element && event.target.closest("a") !== null;
		if (event.target === event.currentTarget || onLink) event.currentTarget.close();
	}
	return (
		<>
			<button ref={buttonRef} type="button" aria-label="Open menu" aria-haspopup="dialog"
				onClick={() => dialogRef.current?.showModal()} className={`${ICON_BUTTON_CLASSES} lg:hidden`}>
				<MenuIcon className="size-5.5" />
			</button>
			<dialog ref={dialogRef} aria-label="Menu" onClick={handleClick} onClose={() => buttonRef.current?.focus()}
				className="m-0 h-dvh max-h-dvh w-full max-w-84 bg-surface p-0 text-ink shadow-overlay backdrop:bg-ink/45 open:animate-drawer">
				<div className="flex h-full flex-col">
					<div className="flex items-center justify-between border-b border-border py-3 pr-4 pl-5">
						<Link href="/"><Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay, home" width={151} height={32} /></Link>
						<button type="button" aria-label="Close menu" autoFocus onClick={() => dialogRef.current?.close()}
							className={ICON_BUTTON_CLASSES}>
							<CloseIcon className="size-5.5" />
						</button>
					</div>
					{children}
				</div>
			</dialog>
		</>
	);
}
```
Never put a `display` utility (`flex`, `grid`, `block`) on the `<dialog>` itself: it would override the browser's
`display: none` for a closed dialog. Layout goes on the inner `div`.

`components/SiteHeader.tsx`: replace the whole file (keep the path and the `SiteHeader` export; drop the "Temporary
header" comment):
```tsx
export async function SiteHeader() {
	const user = await getSignedInUser();
	const role = user?.role ?? null;
	const links = navFor(role);
	// The design names the person; a demo login always has a name, the role is a fallback.
	const name = user ? (user.name ?? (role === "ADMIN" ? "Studio admin" : "Dog owner")) : null;
	return (
		<header className={`border-b border-border ${role === "ADMIN" ? "bg-surface-raised" : "bg-surface"}`}>
			<div className="mx-auto flex min-h-18 w-full max-w-6xl items-center gap-6 px-5">
				<Link href="/" className="mr-auto">
					<Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay, home" width={151} height={32} />
				</Link>
				<NavLinks links={links} label="Main" variant="bar" />
				<div className="hidden items-center gap-2 lg:flex">{/* desktop actions, below */}</div>
				{/* Remounts when the visitor changes (sign out, role switch), so an open drawer never shows the old login. */}
				<MobileMenu key={user?.id ?? "signed-out"}>
					<NavLinks links={links} label="Menu" variant="drawer" />
					<div className="mt-auto grid gap-3 border-t border-border px-5 py-4">{/* drawer actions, below */}</div>
				</MobileMenu>
			</div>
		</header>
	);
}
```
- Desktop actions, signed in: `<span className="pr-2 text-sm text-ink-muted">{name}</span>`,
  `<SwitchRoleButton currentRole={user.role} />`, and
  `<form action={signOutAction}><Button type="submit" variant="secondary" size="sm">Sign out</Button></form>`.
  Signed out: `<ButtonLink href="/sign-in" size="sm">Sign in</ButtonLink>`.
- Drawer actions, signed in: `<p className="text-sm text-ink-muted">Signed in as {name}</p>`,
  `<SwitchRoleButton currentRole={user.role} block />`, and the sign-out form with
  `<Button type="submit" variant="secondary" block>Sign out</Button>`. Signed out:
  `<ButtonLink href="/sign-in" block>Sign in</ButtonLink>`.
- No `priority` or `preload` on the header logo: the hero image is the page's LCP image.

`app/layout.tsx`: replace the body with the chrome. The footer is added in step 6.
```tsx
<body className="flex min-h-full flex-col">
	<a href="#main" className="sr-only rounded-sm bg-ink px-4 py-3 font-semibold text-surface hover:text-surface focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50">
		Skip to main content
	</a>
	<DemoBanner />
	<SiteHeader />
	<main id="main" tabIndex={-1} className="flex-1">
		{children}
	</main>
</body>
```
Replace the old "accepted until public-pages" comment with: `{/* The header reads the session, so every page renders
per request. Signed out, nothing reads the database. */}`.

`app/account/page.tsx`, `app/admin/page.tsx`, `app/sign-in/page.tsx`: replace each page's outer
`<main className="flex-1">` ... `</main>` with a fragment `<>` ... `</>` (the layout now owns the one `<main>`).

Done when: `npm run checks` passes; signed out, the header shows Classes, Instructors, FAQ and Sign in at 1280px, and
at 375px the menu button opens the drawer, Escape closes it and focus returns to the menu button; signed in as owner
the nav adds My account and shows the name, role switch and Sign out; as admin the topbar is the raised surface with
Studio admin and Public site.

### 6. Footer
Files: `public/brand/nama-stay-lockup-on-dark.svg` (new), `components/FooterByPath.tsx` (new),
`components/SiteFooter.tsx` (new), `app/layout.tsx` (change)

`public/brand/nama-stay-lockup-on-dark.svg`: a copy of `nama-stay-lockup.svg` with exactly two values changed:
`stroke="#3e5c4c"` becomes `stroke="#dde7dd"` (brand-soft) and `fill="#222b26"` becomes `fill="#f7f3ec"` (surface), so
the logo reads on the ink footer. Make the copy with the Write tool (read the original first).

`components/FooterByPath.tsx` (`"use client"`):
```tsx
/** The compact footer on admin pages, the full one everywhere else. Both are rendered on the server and passed in. */
export function FooterByPath({ full, compact }: { full: ReactNode; compact: ReactNode }) {
	const pathname = usePathname();
	return requiredRole(pathname ?? "/") === "ADMIN" ? compact : full;
}
```
(`requiredRole` from `@/lib/auth/landing`, which is pure.)

`components/SiteFooter.tsx` (server): `export async function SiteFooter()` reads `getSignedInUser()` and
`sourceCodeUrl()`, and returns `<FooterByPath full={<FullFooter role={...} source={...} />} compact={<CompactFooter
source={...} />} />`. `FullFooter` and `CompactFooter` are plain functions in the same file. Copy from copy.md. Every
link inside uses `text-surface hover:text-surface-raised`; the source link is a plain `<a href={source} rel="noopener">`,
the others `next/link`.
- `FullFooter`: `<footer className="mt-16 bg-ink pt-12 pb-8 text-surface">`, inner
  `mx-auto w-full max-w-6xl px-5`. A grid `grid gap-8 md:grid-cols-4`:
  1. `grid content-start gap-4`: the logo link (`/`, `<Image src="/brand/nama-stay-lockup-on-dark.svg" alt="Nama-Stay,
     home" width={151} height={32} />`), then the two lines as `<p className="text-sm text-on-ink-muted">`
  2. and 3. each a `<div>` with `<h2 className="mb-3 font-sans text-xs font-semibold tracking-eyebrow text-on-ink-muted
     uppercase">` ("Studio" with `FOOTER_STUDIO_LINKS`, "Account" with `footerAccountLinks(role)`) and a
     `<ul className="grid gap-0.5">` whose links are `inline-flex min-h-10 items-center`
  4. heading "Find us (not really)" in the same style, then the address paragraph `text-sm text-on-ink-muted`
  Then the legal line: `<div className="mt-10 border-t border-surface/20 pt-5"><p className="text-sm
  text-on-ink-muted">`, with `<strong className="text-surface">`.
- `CompactFooter`: `<footer className="mt-12 bg-ink py-6 text-surface">`, the same inner container, one
  `<p className="text-sm text-on-ink-muted">` with the compact copy.

`app/layout.tsx`: add `<SiteFooter />` after `</main>`.

Done when: `npm run checks` passes; every non-admin page ends with the full footer, `/admin` with the compact one; the
source links are absent with `SOURCE_CODE_URL` empty and appear when it is set to an https URL.

### 7. Metadata, robots and noindex
Files: `app/layout.tsx` (change), `app/robots.ts` (new), `next.config.ts` (change)

Root `metadata` in `app/layout.tsx`:
```ts
export const metadata: Metadata = {
	metadataBase: siteUrl(),
	title: { default: "Nama-Stay · Sit. Stay. Stretch.", template: "%s · Nama-Stay" },
	description: "Sit. Stay. Stretch. A fictional yoga studio for dogs, built as a portfolio demo.",
	// A fictional demo must never be indexed. The X-Robots-Tag header (next.config.ts) covers non-HTML responses too.
	robots: { index: false, follow: false },
	openGraph: { type: "website", siteName: "Nama-Stay", locale: "en_GB" },
};
```

`app/robots.ts`:
```ts
import type { MetadataRoute } from "next";

// Crawling is allowed so crawlers can read the noindex; there is no sitemap on purpose (the site is not to be indexed).
export default function robots(): MetadataRoute.Robots {
	return { rules: { userAgent: "*", allow: "/" } };
}
```

`next.config.ts`: add to the config object
```ts
	// Every response, HTML or not, says noindex (the robots metadata only reaches HTML pages).
	async headers() {
		return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
	},
```

Done when: `npm run checks` passes; view source on `/` shows `<meta name="robots" content="noindex, nofollow">`;
`curl -sI http://localhost:3000/` and `curl -sI http://localhost:3000/robots.txt` both show
`X-Robots-Tag: noindex, nofollow`; `/robots.txt` reads `User-Agent: *` and `Allow: /` with no `Sitemap` line.

### 8. Home
Files: `app/page.tsx` (rewrite), `app/_components/ClassCard.tsx` (new)

`app/_components/ClassCard.tsx` (used only by Home):
```tsx
type ClassCardProps = { classType: StudioClassType };
```
A `next/link` to `` `/classes#${classType.slug}` `` with `className="flex flex-col gap-3 rounded-lg border border-border
bg-surface-raised p-6 text-ink no-underline shadow-soft transition duration-360 ease-calm hover:-translate-y-0.5
hover:text-ink hover:shadow-raised"`; inside: `<h3 className="text-xl">{name}</h3>`, `<p>{firstSentence(blurb)}</p>`,
and `<div className="mt-auto flex flex-wrap gap-1.5">` with `<Badge tone="info">{durationMinutes} min</Badge>`,
`<Badge>Up to {capacity}</Badge>` and, when `ownerAttends`, `<Badge tone="accent">Owner joins</Badge>`.

`app/page.tsx`: `export const metadata = pageMetadata({ title: "Nama-Stay · Sit. Stay. Stretch.", description:
"Downward Dog, but for actual dogs. A fictional yoga studio for dogs: small classes, soft mats and a very low bar for
success.", path: "/", absoluteTitle: true });`. `export default async function HomePage()` awaits `listClassTypes()`
and renders a fragment of six sections. The container below is `mx-auto w-full max-w-6xl px-5`; copy from copy.md.

1. Hero: `<section aria-labelledby="home-title" className="mx-auto w-full max-w-6xl px-5 pt-10 pb-12">`, a grid
   `grid items-center gap-8 lg:grid-cols-2 lg:gap-14`.
   - Left: `<h1 id="home-title"><Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay" width={452} height={96}
     loading="eager" className="h-12 w-auto sm:h-16 lg:h-20" /></h1>`; the tagline
     `<p className="mt-5 font-display text-2xl text-brand italic sm:text-3xl">`; the lead `<p className="mt-5 max-w-lg
     text-lg">`; then `<div className="mt-8 flex flex-wrap gap-3">` with `<ButtonLink href="/classes" size="lg">See the
     classes <ArrowIcon className="size-4.5" /></ButtonLink>` and `<ButtonLink href="/sign-in" variant="secondary"
     size="lg">Try the demo</ButtonLink>`.
   - Right: `<Image src={HERO_IMAGE.src} alt={HERO_IMAGE.alt} {...HERO_IMAGE_SIZE} loading="eager" fetchPriority="high"
     className="h-auto w-full rounded-lg border border-border object-cover motion-safe:animate-breathe" />` (the LCP
     image; `priority` is deprecated in Next 16).
2. Intro: `<section aria-labelledby="intro-title" className="bg-surface-sunken py-14">`, inner
   `mx-auto w-full max-w-narrow px-5 text-center`: `<Eyebrow>`, `<h2 id="intro-title" className="mt-2 mb-5 text-2xl
   sm:text-3xl">`, `<p className="text-lg">`.
3. Classes: `<section aria-labelledby="classes-title" className="py-14">`, container; a header row
   `mb-8 flex flex-wrap items-end justify-between gap-3` with `<div><Eyebrow /><h2 id="classes-title" className="mt-2
   text-2xl sm:text-3xl" /></div>` and `<ButtonLink href="/classes" variant="quiet">All class details <ArrowIcon
   className="size-4.5" /></ButtonLink>`; then `<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">` with one
   `ClassCard` per class type (`key={slug}`).
4. Gallery: `<section aria-labelledby="gallery-title" className="pb-14">`, container, `<h2 id="gallery-title"
   className="sr-only">Gallery</h2>`, then `<ul aria-label="Studio gallery" tabIndex={0} className="-mx-1 flex snap-x
   snap-mandatory gap-4 overflow-x-auto px-1 pt-1 pb-4 md:grid md:grid-cols-5 md:overflow-visible">` (focusable so
   keyboard users can scroll it on phones). Each `<li className="w-7/10 shrink-0 snap-start md:w-auto">` holds
   `<Image src alt {...GALLERY_IMAGE_SIZE} className="aspect-3/4 h-auto w-full rounded-lg border border-border
   object-cover" />`.
5. Testimonials: `<section aria-labelledby="testimonials-title" className="bg-surface-sunken py-14">`, container,
   `<h2 id="testimonials-title" className="sr-only">`, `<div className="grid gap-5 sm:grid-cols-2">` with one
   `<figure className="rounded-lg border border-border bg-surface-raised p-6">` per testimonial:
   `<blockquote className="font-display text-xl">{quote}</blockquote>` and
   `<figcaption className="mt-4 text-sm text-ink-muted">{by}</figcaption>`.
6. Closing card: `<section aria-labelledby="cta-title" className="pt-14">`, container, `<div className="grid
   justify-items-center gap-5 rounded-xl bg-brand-soft px-6 py-14 text-center">` with `<Eyebrow>`, `<h2
   id="cta-title" className="text-2xl sm:text-3xl">`, `<p className="max-w-lg">`, and `<ButtonLink href="/sign-in"
   size="lg">Try the demo</ButtonLink>`.

Done when: `npm run checks` passes; Home shows the six sections at 375px and 1280px with the real images; each class
card goes to its section on `/classes`; the gallery scrolls sideways at 375px and is five columns from 48rem.

### 9. Classes and Instructors
Files: `app/classes/page.tsx` (new), `app/instructors/page.tsx` (new)

`app/classes/page.tsx`: `export const metadata = pageMetadata({ title: "Classes", description: "Four small, slow
classes for dogs: Puppy Flow, Senior Dog Gentle Stretch, Anxious Dog Calm Class and Doga.", path: "/classes" });`.
`export default async function ClassesPage()` awaits `listClassTypes()`. Renders `PageHeader` (eyebrow, title, lead
from copy.md), then `<div className="mx-auto grid w-full max-w-6xl gap-6 px-5 pb-16">` with one article per class:
```tsx
<article key={c.slug} id={c.slug} aria-labelledby={`${c.slug}-title`}
	className="grid gap-5 rounded-lg border border-border bg-surface-raised p-6 shadow-soft md:grid-cols-2 md:items-start">
	<div className="grid content-start gap-4">
		<h2 id={`${c.slug}-title`} className="text-2xl">{c.name}</h2>
		<p>{c.blurb}</p>
		<dl className="grid gap-1.5 text-sm">{/* four facts */}</dl>
		<div className="flex flex-wrap gap-1.5">{/* badges */}</div>
	</div>
	<Image src={c.imagePath} alt={c.imageAlt} {...CLASS_IMAGE_SIZE}
		className="aspect-16/10 h-auto w-full rounded-sm border border-border object-cover" />
</article>
```
Each fact is `<div className="flex gap-4"><dt className="w-20 shrink-0 text-ink-muted">For</dt><dd className="font-medium">
{c.whoFor}</dd></div>`; the four are For (`whoFor`), Duration (`` `${c.durationMinutes} minutes` ``), Capacity
(`capacityLabel(c)`) and Owner (`ownerLabel(c)`). Badges: `<Badge tone="accent">Owner joins</Badge>` when
`ownerAttends`, then `<Badge tone="info">{c.durationMinutes} min</Badge>`. No "See sessions" button (timetable adds it).

`app/instructors/page.tsx`: `pageMetadata({ title: "Instructors", description: "Meet the four instructors at
Nama-Stay, a fictional yoga studio for dogs. None of them hurry.", path: "/instructors" })`. Awaits
`listInstructors()`. `PageHeader` from copy.md, then `<div className="mx-auto grid w-full max-w-6xl gap-5 px-5 pb-16
sm:grid-cols-2 lg:grid-cols-4">` with one `<article key={slug}>` per instructor: `<Image src={imagePath}
alt={imageAlt} {...INSTRUCTOR_IMAGE_SIZE} className="aspect-4/5 h-auto w-full rounded-lg border border-border
object-cover" />`, `<h2 className="mt-4 text-xl">{name}</h2>`, `<p className="mt-0.5 mb-2 text-sm font-semibold
text-accent">{role}</p>`, `<p>{bio}</p>`.

Done when: `npm run checks` passes; `/classes#doga` scrolls to Doga, whose capacity reads "6 dog and owner pairs" and
owner "Joins in on the mat"; `/instructors` shows four portraits; signed in, a class type renamed directly in the
database for that demo session shows the new name on that visitor's `/classes` and Home, and not signed out.

### 10. FAQ
Files: `app/faq/page.tsx` (new)

`pageMetadata({ title: "FAQ", description: "Questions about Nama-Stay's dog yoga classes, answered plainly: poses,
experience, what to bring, treats and vaccinations.", path: "/faq" })`. A plain (non-async) Server Component.
`PageHeader` with eyebrow and title, no lead. Then `<div className="mx-auto w-full max-w-narrow px-5 pb-16"><div
className="border-t border-border">` and, for each of `FAQ_ITEMS`:
```tsx
<details key={item.id} id={item.id} className="group border-b border-border">
	<summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-1 py-3 font-display text-lg font-semibold text-ink hover:text-brand">
		<span>{item.question}</span>
		<PlusIcon className="size-5.5 shrink-0 transition-transform duration-360 ease-calm group-open:rotate-45" />
	</summary>
	<div className="max-w-2xl px-1 pb-5">
		<p>{item.answer}</p>
	</div>
</details>
```
Native disclosures: keyboard (Enter and Space on the summary), screen reader state and no-JavaScript use come from the
browser, and several answers can be open at once.

Done when: `npm run checks` passes; `/faq` lists the seven questions, each opens and closes by mouse and keyboard, and
the last answer links to `/demo-notice`.

### 11. Demo notice and Accessibility statement
Files: `app/demo-notice/page.tsx` (new), `app/accessibility/page.tsx` (new)

Both pages: `PageHeader` with eyebrow and title from copy.md (no lead), then `<div className="mx-auto w-full max-w-6xl
px-5 pb-16"><div className="grid max-w-2xl gap-4">` holding the prose. Prose classes: lead paragraph `text-lg`, each
`<h2 className="mt-6 text-2xl">`, each list `<ul className="grid list-disc gap-1.5 pl-5">`. External links are plain
`<a href rel="noopener">`; internal ones `next/link`. Both read their setting at render, so they stay dynamic.

`app/demo-notice/page.tsx`: `pageMetadata({ title: "Demo notice and privacy", description: "Nama-Stay is a fictional
demo. What this site stores, what it does not, and how to start fresh.", path: "/demo-notice" })`. Calls
`sourceCodeUrl()`; renders the "Source code" heading and paragraph only when it returns a URL. No reset button.

`app/accessibility/page.tsx`: `pageMetadata({ title: "Accessibility statement", description: "How Nama-Stay aims to
meet WCAG 2.2 AA, how it is tested, and how to report a problem.", path: "/accessibility" })`. Calls
`sourceIssuesUrl()`: "Report a problem" links the issues page when set, otherwise `https://kitmakesthings.com`.

Done when: `npm run checks` passes; both pages read as copy.md; with `SOURCE_CODE_URL` empty there is no source link
on either, and with it set the demo notice links the repository and the statement links `<url>/issues`.

### 12. 404, error pages and server-side error logging
Files: `components/StatusScreen.tsx` (new), `app/not-found.tsx` (new), `app/error.tsx` (new), `app/global-error.tsx`
(new), `instrumentation.ts` (new)

`components/StatusScreen.tsx` (no hooks, no server imports: the error pages are client components):
```tsx
type StatusScreenProps = { code: "404" | "500"; title: string; lead: string; children: ReactNode };

/** The 404 and error layout: a large decorative code, the h1, a lead and the actions. */
export function StatusScreen({ code, title, lead, children }: StatusScreenProps) {
	return (
		<div className="mx-auto grid w-full max-w-6xl justify-items-center gap-5 px-5 py-20 text-center">
			<span aria-hidden="true" className="font-display text-8xl leading-none font-light text-brand sm:text-9xl">{code}</span>
			<h1 className="text-3xl">{title}</h1>
			<p className="max-w-md text-lg">{lead}</p>
			<div className="flex flex-wrap justify-center gap-3">{children}</div>
		</div>
	);
}
```

`app/not-found.tsx`: `export const metadata: Metadata = { title: "Page not found" };` and a component rendering
`StatusScreen` with code 404, the copy, `<ButtonLink href="/">Go to the home page</ButtonLink>` and `<ButtonLink
href="/classes" variant="secondary">See the classes</ButtonLink>`. It renders inside the root layout, so it has the
banner, header and footer.

`app/error.tsx`:
```tsx
"use client";

// Next sends Server Component errors here without their message in production; nothing about the error is shown.
// The details are logged on the server by instrumentation.ts.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
	return (
		<StatusScreen code="500" title="Something went wrong on our side." lead="The page could not be loaded. Nothing you did caused this. Try again in a moment.">
			<Button onClick={() => retry()}>Try again</Button>
			<ButtonLink href="/" variant="secondary">Go to the home page</ButtonLink>
		</StatusScreen>
	);
}
```
Never read or render `error` (no message, digest or stack), and no `console.error`.

`app/global-error.tsx` (replaces the root layout when the layout itself fails, so it brings its own document, styles and
fonts):
```tsx
"use client";

import "./globals.css";
import { fontVariables } from "@/app/fonts";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<html lang="en-GB" className={`${fontVariables} h-full`}>
			<body className="flex min-h-full flex-col">
				<title>Something went wrong · Nama-Stay</title>
				<DemoBanner />
				<main id="main" className="flex-1">
					<StatusScreen code="500" ...same copy and buttons as app/error.tsx />
				</main>
			</body>
		</html>
	);
}
```

`instrumentation.ts` (project root):
```ts
import type { Instrumentation } from "next";
import { createLogger } from "@kithamm/logger";
import { toError } from "@/lib/to-error";

const log = createLogger("requestError");

/**
 * Every server error (render, route handler, action, proxy) is logged here with the project logger, so the error pages
 * can show visitors nothing. Logs the path and route only: headers carry the session cookie and are never logged.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
	const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
	log.error(
		"Request failed",
		{ path: request.path, method: request.method, routePath: context.routePath, routeType: context.routeType, digest },
		toError(error),
	);
};
```

Done when: `npm run checks` passes; `/no-such-page` returns 404 with the designed page; temporarily throwing in a page
(not committed) shows the error page with no message and logs "Request failed" with the stack in the server output.

### 13. Accessibility check tooling
Files: `package.json`, `package-lock.json` (change), `playwright.config.ts` (new), `scripts/a11y-server.mjs` (new),
`.gitignore` (change)

1. `npm install -D @playwright/test @axe-core/playwright`, then `npx playwright install chromium` (one-off, on this
   machine).
2. `package.json` scripts: add `"test:a11y": "playwright test"` after `test:integration:silent`.
3. `.gitignore`: add a `# Playwright` block with `/test-results/`, `/playwright-report/`, `/blob-report/` and
   `/playwright/.cache/`.
4. `scripts/a11y-server.mjs`:
```js
// Starts the app for the accessibility check (playwright.config.ts runs it as its webServer). It gets a database of its
// own on postgres_test, recreated and migrated on every run, so the dev data and the integration tests' clones of
// nama_stay_test are never touched. A production build is served, so axe sees what visitors get, on port 3100, clear
// of the dev server on 3000.
import { execSync, spawn } from "node:child_process";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });

const PORT = "3100";
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];

const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error("TEST_DATABASE_URL is not set (see .env.example).");
const baseUrl = new URL(base);
// The database is dropped on every run, so only ever a local one.
if (!LOCAL_HOSTS.includes(baseUrl.hostname)) throw new Error("Refusing to use a non-local database for the accessibility check.");
const name = `${baseUrl.pathname.replace(/^\//, "").replace(/[_-]test$/, "")}_a11y_test`;
const databaseUrl = new URL(base);
databaseUrl.pathname = `/${name}`;
const adminUrl = new URL(base);
adminUrl.pathname = "/postgres";

const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${name}"`);
await admin.end();

const env = { ...process.env, DATABASE_URL: databaseUrl.toString() };
execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
execSync("npx next build", { env, stdio: "inherit" });
// next start warns that standalone output prefers server.js; it still serves the build, which is all the check needs.
const server = spawn("npx", ["next", "start", "-p", PORT], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
```
5. `playwright.config.ts`:
```ts
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

// The accessibility check (description: axe on every public page at desktop and 375px, Chromium only). The test writer
// adds the specs in __tests__/a11y/.
export default defineConfig({
	testDir: "./__tests__/a11y",
	testMatch: "**/*.spec.ts",
	fullyParallel: true,
	forbidOnly: true,
	retries: 0,
	workers: 2,
	// list, not the default html reporter, which opens a browser on failure.
	reporter: "list",
	use: {
		baseURL: `http://localhost:${PORT}`,
		// The drawer and hero animations finish at once, so axe never measures a half-faded colour.
		reducedMotion: "reduce",
	},
	projects: [
		{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
		{
			name: "phone",
			use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
		},
	],
	webServer: {
		command: "node scripts/a11y-server.mjs",
		url: `http://localhost:${PORT}`,
		reuseExistingServer: false,
		// A production build runs first.
		timeout: 300_000,
		stdout: "ignore",
		stderr: "pipe",
	},
});
```

Done when: `npm run checks` passes and `npx playwright test --list` loads the config without errors (it lists no tests
until the test writer adds them). Do not run `npm run test:a11y` to completion here: with no specs it fails, which is
expected until the tests exist.

### 14. Docs
Files: `CLAUDE.md`, `docs/engineering-conventions.md`, `docs/deployment.md` (change)

- `CLAUDE.md`, Commands table: add a row `npm run test:a11y` | "Accessibility check: Playwright and axe against a
  production build on port 3100 (needs `postgres_test`; once: `npx playwright install chromium`)". Under "Conventions
  specific to this project", add: "The public site's links come from `lib/site/navigation.ts` (one list per role): add
  a page's link there only once the page exists."
- `docs/engineering-conventions.md`: add bullets for (a) the accessibility check: `scripts/a11y-server.mjs` recreates
  `nama_stay_a11y_test` on `postgres_test`, builds and serves on 3100, and `playwright.config.ts` runs desktop and
  375px projects in Chromium with reduced motion; (b) noindex is set in two places (root `robots` metadata and the
  `X-Robots-Tag` header in `next.config.ts`); (c) server errors are logged by `instrumentation.ts` (`onRequestError`),
  and the error pages never show details; (d) `SOURCE_CODE_URL` is read per request, and source links are hidden while
  it is empty.
- `docs/deployment.md`: in the production env list, add `SOURCE_CODE_URL` (optional, `env_production`; set it once the
  repository is public).

Done when: the three docs describe the new check, noindex, error logging and `SOURCE_CODE_URL`.

## Behaviour the tests must cover

Unit (Vitest, jsdom; mock `next/navigation`'s `usePathname`, `@/lib/dal`, `@/app/actions/auth` and `next/image` as the
existing tests do; jsdom has no `HTMLDialogElement.showModal`/`close`, so mock them):
- `lib/site/navigation.ts`: guest, owner and admin lists are exactly those in the description (no Timetable, Contact,
  My dogs, Inbox or admin schedule links); `footerAccountLinks` per role; `isCurrentPath` (exact, child path, "/" only
  exact, null pathname).
- `lib/studio/class-facts.ts`: `firstSentence` with and without ". "; `capacityLabel` for dogs, owner pairs and
  capacity 1; `ownerLabel` for both cases and an empty owner note.
- `lib/site/source-code.ts`: unset, empty, whitespace, non-https, malformed, trailing slash; `sourceIssuesUrl`.
- `lib/site/site-url.ts` and `lib/site/metadata.ts`: fallback to the public hostname; canonical and Open Graph fields;
  absolute title on Home.
- `SiteHeader` (rewrite the existing `__tests__/unit/components/SiteHeader.test.tsx`): signed out shows Sign in and the
  guest links; owner shows the owner links, name, role switch and Sign out; admin shows Studio admin, Public site, the
  raised style, role switch and Sign out; never a link to an unbuilt page.
- `NavLinks`: `aria-current="page"` only on the current link (and its parent for a child path).
- `MobileMenu`: the menu button opens the dialog; the close button and a link click close it; closing returns focus to
  the menu button.
- `SiteFooter`/`FooterByPath`: full footer off admin paths, compact on `/admin`; source links absent without
  `SOURCE_CODE_URL` and present with it; no "Design system" or Contact link.
- Demo notice: "What is stored" lists the logins with the bcrypt hash, the keyed IP hash, the 15-minute throttle records,
  sandbox data and 24-hour deletion; no reset button; the source section only when configured.
- Accessibility statement: the report link is `<source>/issues` when set and kitmakesthings.com otherwise.
- FAQ: seven questions, no cancel question, no contact card; the real-studio answer links to `/demo-notice`.
- Error page: renders the copy and never the error's message or digest; Try again calls `retry`. 404 copy and buttons.
- `app/robots.ts`: allows all, no sitemap. `next.config.ts` `headers()`: `X-Robots-Tag: noindex, nofollow` on
  `/:path*`. Root metadata: robots noindex, nofollow.
- `instrumentation.ts`: `onRequestError` logs with path, route and digest and passes the error; it never logs headers.

Integration (real `postgres_test`; mock `@/auth`):
- Home and Classes data: a class type renamed in one demo session shows for that session's visitor, not for another
  demo session's visitor or the signed-out view (through `listClassTypes`, as the pages call it).

Accessibility check (Playwright and `@axe-core/playwright` in `__tests__/a11y/*.spec.ts`; WCAG 2.2 AA rule tags
`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`; any violation fails):
- every page in this feature signed out, in both projects (desktop 1280px and phone 375px): `/`, `/classes`,
  `/instructors`, `/faq` (also with an answer open), `/demo-notice`, `/accessibility`, `/sign-in`, and a 404
  (`/no-such-page`)
- Home signed in as owner and as admin, header and drawer: on the phone project with the drawer open
- `/account` as owner and `/admin` as admin (compact footer)
- the drawer by keyboard on the phone project: opens from the menu button, Tab stays inside, Escape closes it, focus
  returns to the menu button
- signing in: create a demo from `/sign-in` ("Create a 24-hour demo account"), then use the role switch for the admin.
  The app allows 5 demos per IP per hour and trusts `X-Real-IP`, so give each test that creates a demo its own
  `X-Real-IP` (`extraHTTPHeaders`), or create each role once per project. Avoid custom fixtures named `use` (the React
  hooks lint rule misreads them).
- Each run gets a fresh database, so no state carries between runs.

## Out of scope

- Timetable, Contact, Gallery page, dog, booking and inbox pages, and their links, CTAs and FAQ answers.
- The design's design-system, screen gallery and state index pages; its page-change focus management and the hero
  "rise" fade-in animation.
- A reset demo data action. A sitemap. Review or other structured data.
- Running Lighthouse automatically: the 90+ target is checked by hand on Home and Classes.
- The purge that deletes expired demos (demo-maintenance).

## Assumptions

- Image sizes are as in step 1 (hero 1200×960, classes 1200×750, instructors 800×1000, gallery 600×800, all webp).
- The FAQ accordion is native `<details>`/`<summary>` (accessible without JavaScript); questions are not headings.
- The source URL setting is a server env var, `SOURCE_CODE_URL`, read per request (not `NEXT_PUBLIC_*`, so no
  rebuild), accepted only as https; "report a problem" links `<url>/issues` (GitHub).
- Canonical and Open Graph URLs use `NEXT_PUBLIC_SITE_URL`, which is the public hostname in production, falling back to
  `https://nama-stay.kitmakesthings.com`.
- The admin nav's link back is labelled "Public site". The topbar style follows the role; the compact footer follows
  the path (`/admin`).
- The footer's Account column follows the role: Sign in, My account or Studio admin, then Demo notice and Accessibility.
- The drawer is the same list as the header nav for every role (the owner list already has Instructors and FAQ).
- The accessibility check uses its own database (`nama_stay_a11y_test` on `postgres_test`) and a production build on
  port 3100, with reduced motion.
- Copy kept from the design where nothing in the description changes it: the Classes lead's "If unsure, write to us",
  the FAQ's "Write to us first", and the closing card's eyebrow "Next class" and "Look at the week, pick a session".
- "What is not stored" says "The only cookies are the ones signing in needs", since Auth.js may set a CSRF cookie
  besides the session cookie.
