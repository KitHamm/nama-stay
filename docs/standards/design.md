# Designs

- Design files (mockups, `.html`, exported designs) are **specifications, never code to copy**. Rebuild each
  screen as React + Tailwind against the tokens, with behaviour in tested TypeScript.
- Claude Design exports go in `docs/design/source/` as the exported `.html` files, as many as there are.
  `/kit:new-feature` (and `/kit:new-project`) unpacks them with the kit's `design-extract.sh` into `docs/design/<design>/`:
  one small file per screen, `tokens.md` (every colour, font, size and radius, by use) and `index.md`. Agents read
  those, never the source, which is mostly embedded fonts and runtime. A feature's `description.md` names the screens
  it builds under Design, or `None` with the existing screens it follows; most screens after the first few need no
  design. The first designed feature turns `tokens.md` into the `@theme` tokens, named by role, and from then on the
  built app, not the design, is the reference.
- Figma designs are linked in `docs/design/figma.md`, one link per line. The kit's `figma-extract.sh` turns them into
  the same `docs/design/<design>/` folder, with a picture of each screen. It needs a Figma personal access token in
  `~/.figma-token`, never in the repository. What it extracted stays as it is until someone runs it with `--refresh`.
