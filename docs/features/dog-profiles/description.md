# Dog profiles

## Purpose
Owner adds, edits and removes their dogs (name, breed, age, notes, avatar), so class-booking can book them in a click.

## Users and access
- Dog owner (OWNER login of a demo session): sees and manages only their own dogs, in their own demo session.
- Studio admin: no dog screens in this feature. Opening /dogs as the admin behaves as /account does for the admin
  (the owner-page gate: sign-in notice with a way back). admin-timetable shows dogs per session later.
- Signed-out visitors: redirected to /sign-in with a return path to the page they asked for, as /account does.

## Scope
### In
- My dogs list (/dogs), Add a dog (/dogs/new), Edit a dog (/dogs/[id]/edit), Remove a dog (from the edit page, with a
  confirm dialog).
- "My dogs" link in the owner nav, after Timetable (`lib/site/navigation.ts`). "My account" stays.
- Two starter dogs created with every new demo session.
- The Dog model, shaped so class-booking's studio regulars (owners with no login) fit it too.

### Out
- Photo uploads (illustrated avatars only, per the feature list).
- Booking, the booking picker and creating the regulars' dogs (class-booking).
- Any admin view of dogs (admin-timetable).
- A write rate limit (see Security).

## User journeys
Owner:
1. Opens My dogs from the nav. Sees a card per dog (avatar, name, "Beagle, 6 years" or "under 1 year", notes or
   "No notes.", an Edit button) and an "Add a dog" button under the page header.
2. Add: "Add a dog" opens the form with the first avatar selected. On a valid submit they return to My dogs with the flash
   "Biscuit has been added." Invalid input re-shows the form with the error summary and per-field errors, values kept.
3. Edit: Edit on a card opens the form filled in, titled "Edit Biscuit". "Save changes" returns to My dogs with
   "Biscuit has been updated." "Cancel" returns to My dogs unchanged.
4. Remove: "Remove dog" on the edit page opens the confirm dialog. "Keep dog" closes it; "Remove dog" removes the dog
   and returns to My dogs with "Biscuit has been removed."
5. With no dogs: the empty state "No dogs yet" / "Add your first dog to start booking. It takes a minute." with an
   "Add a dog" button.
6. With 10 dogs: the "Add a dog" button is replaced by the note "You have 10 dogs, the most one account can hold.
   Remove one to add another." Opening /dogs/new directly shows the same note instead of the form.

When something goes wrong:
- The list can't load: error alert "We could not load your dogs." / "Try again in a moment." with "Try again".
- The dog was removed in another tab (save or remove): error alert "This dog is no longer on your account." with a
  link to My dogs; typed values kept.
- The demo expired while the form was open: the existing expired message and a link to start a new demo, as other
  actions show it; typed values kept.
- Any other failure: "We could not save your dog. Try again in a moment."; typed values kept.
- Opening the edit page of a removed, missing or someone else's dog: 404.

## Rules and edge cases
- Fields, all trimmed (whitespace-only counts as empty), validated on the server (the client may check too, but the
  server decides):
  - Name: required, 1 to 30 characters. Errors: "Enter your dog's name." / "Use 30 characters or fewer."
  - Breed: required, 1 to 60 characters. Hint: "A cross or 'not sure' is fine." Error: "Enter a breed. 'Not sure' is
    fine." / "Use 60 characters or fewer."
  - Age in years: required, whole number 0 to 30; 0 means under one year. Hint: "Enter 0 for under one year." Errors:
    "Enter an age. Use 0 for under one year." / "Enter a whole number from 0 to 30."
  - Notes: optional, up to 500 characters. Hint: "Anything the instructor should know: nerves, joints, favourite
    corner." Error: "Use 500 characters or fewer."
  - Avatar: one of the 8 illustrations (0 to 7), required, the first selected by default. Hint: "Pick one. There is no
    photo upload." Any other value is rejected.
- Cap: at most 10 live (not removed) dogs per owner. A save past the cap fails with "You can have up to 10 dogs.
  Remove one to add another." The check runs in the same transaction as the insert, so two quick submits can't both
  pass it.
- Removing a dog: if no booking references it, the row is deleted. If bookings reference it (once class-booking
  exists), it is soft-deleted instead (removedAt set): it disappears from My dogs and the booking picker, can't be
  edited, and class-booking cancels its upcoming bookings while past ones keep pointing at it. This keeps rows bounded
  by the cap plus dogs with bookings, so add-and-remove loops can't grow the table.
- Removing an already-removed dog is treated as "no longer on your account", never as a second removal.
- Double-submitting the add form can at most create two dogs (both inside the cap); the submit button shows a busy
  state while saving to make that unlikely.

## Data
- New `Dog` model: required `demoSessionId` (cascade, indexed), optional `ownerUserId` (the visitor's owner login; empty
  for class-booking's regulars), `ownerName` for owners with no login (regulars), name, breed, age, notes, avatar index,
  `removedAt`, timestamps.
- The owner pages show only dogs whose `ownerUserId` is the signed-in owner, in their demo session, not removed;
  oldest first.
- Starter dogs: every new demo session's owner gets two dogs, defined in the studio template in code and created inside
  the demo-creation transaction:
  - Biscuit, Beagle, 6, "Prefers the corner mat. Food-motivated, so keep snacks out of sight.", avatar 0.
  - Juniper, Border Collie, 1, "Keen. Rolls over early and often.", avatar 3.
- Existing demo sessions (created before this ships) get no starter dogs; they expire within 24 hours.
- Deleting the demo session deletes its dogs; `docs/data-model.md` gains a Dog section.

## Security and privacy
- Every read and write goes through the DAL: `requireOwner` (actions) or the owner-page gate (pages), and every query
  filters by `session.user.demoSessionId` and `ownerUserId = session.user.id`. A dog id from another demo or another
  owner behaves exactly like a missing dog (404 or "no longer on your account"), so ids can't be probed.
- The dog id in a form is never trusted on its own: ownership is re-checked on the server in the write itself.
- No extra rate limit: the 10-dog cap, hard delete, owner-only access and the existing demo-creation limits (200 live,
  5 per hour per IP) bound what a script can do.
- Logged: errors only, without dog names, breeds or notes. Notes are free text a visitor types; the demo notice already
  asks for no real personal details, and everything is deleted with the demo after 24 hours.
- Output is escaped as React does by default; notes are shown as plain text.

## UI and content
- Page header: eyebrow "My dogs", title "Your dogs", lead "Tell us about each dog once. You can then book any of them in
  a click."
- Form pages: breadcrumb back to "My dogs"; titles "Add a dog" and "Edit Biscuit"; buttons "Add dog" or "Save
  changes", "Cancel" (quiet), and on edit "Remove dog" (danger-quiet, at the end of the row).
- Avatar picker: 8 illustrated dog faces as a radio group with legend "Avatar", each labelled "Avatar 1" to "Avatar 8";
  the avatar on cards is decorative (the name is next to it).
- Remove confirmation, as the design: "Remove Biscuit?" / "Upcoming bookings for this dog will be cancelled. Past
  bookings stay in your history." / "Remove dog" (danger) and "Keep dog". Focus moves into the dialog and back on
  close; Escape keeps the dog.
- Flashes are announced through the layout's live region, as the timetable's announcement is.
- Built from the existing UI kit (PageHeader, Card, Field, ErrorSummary, EmptyState, AlertBanner, Button).

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (#/dogs with its empty, error and flash states,
#/dogs/new, #/dogs/[id]/edit, and the remove-dog confirm dialog)
Differs from the design:
- At 10 dogs the "Add a dog" button becomes a note (the design has no cap).
- Breed and notes have length limits and errors the design doesn't show.
- The design's script fakes saving in sessionStorage; here it is a real server write.

## Done when
- A fresh demo's owner sees Biscuit and Juniper on My dogs, reached from "My dogs" in the nav.
- Kit can add a dog, see the flash and the new card; edit it and see the change; remove it through the dialog and see
  it gone.
- Empty fields, a 31-character name, age 31 or "two", and a tampered avatar value all show the right errors with
  values kept.
- With 10 dogs, the button becomes the note and /dogs/new shows it too; two quick saves at 9 dogs end with 10, not 11.
- Signed out, /dogs goes to sign-in and back; as admin it shows the owner-page notice; another demo's dog id is a 404.
- Unit, integration and a11y tests pass in the gate.

## Open questions
- None.
