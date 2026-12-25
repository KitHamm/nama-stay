# Gallery page

## Purpose
Kit's idea (feature list, v1): a full gallery page with an accessible lightbox. The home page only has a five-image
strip; this page shows the studio's photos properly and lets a visitor look at each one larger.

## Users and access
- Everyone (signed out, dog owners, studio admins) can read the page. It is static content and writes nothing.

## Scope
### In
- A public Gallery page at `/gallery` with a grid of 12 photos: the five on the home strip and 7 new ones Kit generates.
- A lightbox that opens any photo larger, with a caption and Previous, Next and Close.
- Home strip: a visible "Gallery" heading and a "See the full gallery" link to the page.
- Links to the page in the signed-out header and drawer (after Instructors) and in the full footer's Studio column (after
  Instructors).

### Out
- Photo uploads (feature list, Not planned).
- Links to a single photo: the address stays `/gallery`.
- Swipe between photos, zoom controls, slideshow, download and share buttons, filters and albums.
- Opening the lightbox from the home strip.
- A Gallery link in the owner or admin header. Owners reach the page from the footer and the home page.

## User journeys
- **Visitor finds the page** from the header, the drawer on a phone, the footer or the home strip's link.
- **Visitor browses** the grid of 12 photos. Captions show in the lightbox only, so the grid stays quiet.
- **Visitor opens a photo** by click, tap, Enter or Space. The photo opens large over the page, with its caption and its
  position ("3 of 12").
- **Visitor moves on** with Previous and Next, or the left and right arrow keys. After the last photo comes the first, and
  before the first comes the last.
- **Visitor closes it** with Close, Escape or a click on the backdrop. The page is where they left it, and focus is on the
  photo they opened. The browser's Back button leaves the page, as on any other page.
- **Slow or failed connection:** the grid version of the photo shows enlarged straight away and the large file replaces it
  once loaded. If the large file fails, the grid version stays. There is no spinner and no error message.
- **Without JavaScript** the 12 photos still show in the grid; they just don't open.

## Rules and edge cases
- **Photos are required for the build.** If any large file is missing or the wrong size when the builder needs it, it
  stops and asks Kit. No placeholders and no scraped photos.
- A large file loads only when its photo is shown in the lightbox, never with the page.
- One typed list holds all 12 photos in order, with alt text and caption. The home strip shows the original five from the
  same content, so nothing is written twice.
- **Accessibility (WCAG 2.2 AA):**
  - The lightbox is a native modal `<dialog>` with an accessible name. Focus moves into it, stays in it and returns to the
    photo that opened it.
  - Each photo in the grid is a button whose name says what it opens, using the photo's alt text.
  - Moving to another photo is announced to screen readers (position and photo), and focus stays on the button used.
  - Previous, Next and Close are real buttons with names, a visible focus ring and touch targets of at least 44px.
  - Any opening animation stops under `prefers-reduced-motion`.
- The whole photo is always visible in the lightbox, never cropped, with the controls and caption on screen at 375px wide
  and on a phone held sideways.
- The page behind doesn't scroll while the lightbox is open.

## Data
- No models, migrations or writes. Photos, alt text and captions are static content in the repo, the same for everyone.
- Every photo has two webp files: 600x800 for the grid and 1200x1600 for the lightbox. Kit supplies the 1200x1600 files
  (7 new, and larger versions of the original five); the build makes the 600x800 files for the new ones from them. The
  original five keep their existing 600x800 files.
- Kit puts the large files in `public/images/gallery/` as `<name>-large.webp`, using the names in the table below.

## Security and privacy
- Read-only static page: no forms, endpoints, personal data, cookies or third-party scripts.
- No real people or dogs: the photos are AI-generated.

## UI and content
- Page head: eyebrow "Gallery", heading "The studio, mostly still", lead "Photographs from ordinary classes. Nobody was
  asked to pose. Several did."
- Page title "Gallery" with its own description, canonical address and Open Graph basics, and noindex like every page.
- Home strip: eyebrow "Gallery", heading "The studio, mostly still", link "See the full gallery".

All photos are 3:4 portrait in the existing look: pale wooden floor, plain plaster walls, sage mats, soft natural light.
In page order (new photos are marked):

| # | Name | Photo (alt text) | Caption |
| --- | --- | --- | --- |
| 1 | rolled-mats | Existing `gallery-1` | Before class. This is as tidy as it gets. |
| 2 | beagle-stretch | Existing `gallery-2` | Downward Dog, performed by the original rights holder. |
| 3 | dachshund-mat (new) | A long-haired dachshund lying full length on a sage mat, seen from the side. | Full extension. It did not take long. |
| 4 | paws | Existing `gallery-3` | Good placement. We said nothing, so as not to spoil it. |
| 5 | greyhound-blanket (new) | A greyhound asleep under a folded oatmeal blanket, only its nose and one ear showing. | Advanced student. Please do not applaud. |
| 6 | entrance | Existing `gallery-4` | The entrance. Shoes off. Paws as they are. |
| 7 | terrier-facing-wall (new) | A small terrier sitting on a mat with its back to the camera, facing a plain wall. | He prefers to work alone. |
| 8 | water-bowls (new) | Three ceramic water bowls in a row on the wooden floor, one with a small splash beside it. | Refreshments. |
| 9 | owner-and-dog | Existing `gallery-5` | After class. Neither has mentioned it since. |
| 10 | two-dogs-one-mat (new) | A Labrador and a small spaniel lying close together on one sage mat, an empty mat beside them. | A second mat was available. |
| 11 | poodle-upright (new) | A standard poodle sitting very upright on a mat, eyes half closed, in window light. | Has completed the course. Attends anyway. |
| 12 | empty-studio (new) | The empty studio at dusk, one mat left on the floor and a tennis ball beside it. | Closing time. The ball has not been claimed. |

## Design
Screens: None (follows Instructors for the page head and photo grid, Home for the strip, and the existing dialogs for the
lightbox's surface, backdrop and buttons). The design's own "gallery" screen is a prototype viewer, not this page.
Differs from the design: the home strip gets a visible heading and a link; the design hides its heading.

## Done when
- `/gallery` shows 12 photos signed out, as an owner and as an admin, two or more across on a phone and more on desktop.
- Every photo opens, moves both ways past the ends, and closes by Close, Escape and the backdrop, by mouse and by keyboard
  alone, with focus back on the photo that opened it.
- The network panel shows no large file until a photo is opened.
- At 375px wide, and on a phone held sideways, the whole photo, caption and controls are on screen.
- The Gallery link shows in the signed-out header and drawer and in the full footer, not in the owner or admin header, and
  the header doesn't wrap at any width where it shows its links.
- The home strip links to the page.
- The accessibility check covers `/gallery` with the lightbox closed and open, on desktop and phone, with no violations.
- Lighthouse on `/gallery` scores 90+ in every category except SEO (which noindex lowers by design).

## Open questions
- Are the 7 new photos, the captions and the page copy right?
