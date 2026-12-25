# UI conventions

- Tailwind v4 with design tokens in `@theme` in `globals.css` (`--color-brand`, `--color-ink`, …). Use token
  utility classes. No hex literals and no inline `style` attributes in components.
- The PR gate's `ui tokens` step (`scripts/check-ui-tokens.mjs`) fails on colour literals, inline styles and
  arbitrary Tailwind values (`w-[37px]`, `text-[#333]`) in lines added since `dev`; existing code isn't checked. A line
  that genuinely needs one carries the comment `ui-tokens-allow`; in the workflow that counts as a suppression and
  needs an approved exception. OG images, emails and tests are skipped.
- Use the real logo from `public/` via `next/image` — never an initials/text placeholder. If an asset is
  missing, ask for it.
- Dashboards are **mobile-first usable**: every screen works at 375px (drawer nav below `lg`, tables become
  cards, modals become sheets). Shared UI kit components carry that behaviour so screens don't re-solve it.
- Admin dashboards stay minimal: no explanatory "what is this" copy. Public/customer-facing pages do explain.
- Shared UI kit components (`Button`, `Input`, `Field`, `Card`, `Modal`, `DataTable`, `Badge`, `AlertBanner`)
  live in one place; reuse and extend them rather than writing per-screen variants.
- Accessibility: semantic HTML, labelled inputs, alt text, visible focus, keyboard-operable controls; native
  `<dialog>` for modals.
