Reviewer: ui
Reviewed commit: 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Scope: full review since ba39a2657d700405655e938edf50bf110611e4c4
Blocking: 0
Advisory: 3

# UI review: contact form, round 1

## Summary

Reviewed the /contact page (`app/contact/page.tsx`, `ContactForm.tsx`, `StudioDetails.tsx`), the FAQ "Another question?" card (`app/faq/page.tsx`, `lib/content/faq.tsx`), the `Card` `as="aside"` change and the nav and footer links. The built screens follow the design's layout, states and copy, apart from the differences the description lists, and they reuse the UI kit throughout. The findings are small: a placeholder label that doesn't use the eyebrow style, a facts list spaced differently from `/classes`, and an owner nav bar that gets a ninth-width item at the `lg` breakpoint.

## Findings

### [ADVISORY] Image placeholder label doesn't match the eyebrow style

**File:** `app/contact/_components/StudioDetails.tsx:35`
**Area:** public site (`app/contact`)
**Criterion:** UI consistency
**Impact:** Tiny: one line, no behaviour change

The label "Image placeholder" is `text-xs font-bold tracking-eyebrow uppercase`. Every other small uppercase label in the kit (`components/ui/Eyebrow.tsx`, the sign-in `CreateDemoCard` line) is `text-xs font-semibold tracking-eyebrow text-accent uppercase`. The placeholder is a different weight and has no accent colour, so it reads as a third small-label style. Use the `Eyebrow` weight and colour, or `font-semibold` with `text-accent`, so the same role looks the same.

**Suggested fix:**

```tsx
// before
<span className="text-xs font-bold tracking-eyebrow uppercase">Image placeholder</span>
// after
<span className="text-xs font-semibold tracking-eyebrow text-accent uppercase">Image placeholder</span>
```

### [ADVISORY] Studio details facts are spaced differently from the /classes facts

**File:** `app/contact/_components/StudioDetails.tsx:14`
**Area:** public site (`app/contact`)
**Criterion:** UI consistency
**Impact:** Tiny: class names only, no behaviour change

The plan names the `/classes` facts as the pattern, but the values differ. `/classes` (`app/classes/page.tsx:42-56`) uses `grid gap-1.5 text-sm` with `dt` at `w-20`. This aside uses `grid gap-2 text-sm` with `dt` at `w-24`. Two lists of the same kind of facts on the same site should share the same rhythm and label width. Either match `/classes` (`gap-1.5`, `w-20`), or move both to the same values in a shared piece if the facts are meant to look alike. The width difference is visible: "Address" and "Hours" sit further from their values here than the "Duration" and "Capacity" labels do on `/classes`.

**Suggested fix:**

```tsx
// before (StudioDetails.tsx)
<dl className="grid gap-2 text-sm">
// ...each row
<dt className="w-24 shrink-0 text-ink-muted">
// after
<dl className="grid gap-1.5 text-sm">
// ...each row
<dt className="w-20 shrink-0 text-ink-muted">
```

### [ADVISORY] Owner nav bar has one more link at the lg breakpoint

**File:** `lib/site/navigation.ts:21`
**Area:** `components/SiteHeader.tsx` (shared header, used by every signed-in owner page)
**Criterion:** UX
**Impact:** Medium: needs a check at 1024px, and may need a nav change

`OWNER_NAV` now has eight links, and the bar is shown from `lg` (1024px), next to the logo and the account actions (`components/SiteHeader.tsx:49-57`, `components/NavLinks.tsx` bar variant). The contact link adds about 85px at `text-sm` with `px-3`. My rough estimate, not a rendered check, is that the bar is already close to full at 1024px before this change, so it may now wrap or overflow. Check the owner header at 1024px and 1280px before merge. If it is tight, the fix is in the shared header (for example a shorter label or the account actions moving into the drawer below `xl`), which is a change to `SiteHeader`, not to this feature's markup. The guest bar with five links is not affected.

## Working well

- The /contact page reuses the kit throughout (`PageHeader`, `Field`, `TextArea`, `ErrorSummary`, `AlertBanner`, `Button`, `ButtonLink`, `Card`): no one-off inputs or buttons, and the two-up grid with `gap-12` and `max-w-6xl` matches the design's spacing and the page header's container.
- The states follow the design and the kit's `DogForm` pattern: the error summary and field errors keep the typed values, the success alert takes focus with the secondary and quiet buttons below it, and the submit button is disabled and `aria-busy` while sending.
