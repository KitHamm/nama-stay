# Dog profiles

## Purpose
Owner adds, edits and removes their dogs (name, breed, age, notes, avatar), so class-booking can book them in a click.

## Users and access
- Dog owner (OWNER login of a demo session): sees and manages only their own dogs, in their own demo session.
- Studio admin: (to be decided)
- Signed-out visitors: no access; sent to sign in.

## Scope
### In
- My dogs list, Add a dog, Edit a dog, Remove a dog (with confirmation).
- Two starter dogs created with every new demo session.
- The Dog model, shaped so class-booking's studio regulars (owners with no login) fit it too.

### Out
- Photo uploads (illustrated avatars only, per the feature list).
- Booking (class-booking), and creating the regulars' dogs (class-booking).

## User journeys

## Rules and edge cases
- Fields, all trimmed (whitespace-only counts as empty), validated on the server:
  - Name: required, 1 to 40 characters.
  - Breed: required, 1 to 60 characters. "A cross or not sure is fine."
  - Age in years: required, whole number 0 to 30; 0 means under one year (the card shows "under 1 year").
  - Notes: optional, up to 500 characters.
  - Avatar: one of the 8 illustrations (0 to 7), required, the first selected by default.
- Errors show per field and in the error summary; what was typed is kept.
- Cap: at most 10 live (not removed) dogs per owner. Adding an 11th fails with "You can have up to 10 dogs. Remove one
  to add another." The check runs in the same transaction as the insert, so two quick submits can't both pass it.
- Removing a dog: if no booking references it, the row is deleted. If bookings reference it (once class-booking
  exists), it is soft-deleted instead (removedAt set): it disappears from My dogs and the booking picker, can't be
  edited, and class-booking cancels its upcoming bookings while past ones keep pointing at it. This keeps rows bounded
  by the cap plus dogs with bookings, so add-and-remove loops can't grow the table.
- A removed (or someone else's, or missing) dog's edit page is a 404.

## Data
- New `Dog` model: required `demoSessionId` (cascade, indexed), optional `ownerUserId` (the visitor's owner login; empty
  for class-booking's regulars), `ownerName` for owners with no login (regulars), name, breed, age, notes, avatar index,
  `removedAt`, timestamps.
- The owner pages show only dogs whose `ownerUserId` is the signed-in owner and that are not removed.
- Starter dogs: every new demo session's owner gets two dogs, defined in the studio template in code and created inside
  the demo-creation transaction:
  - Biscuit, Beagle, 6, "Prefers the corner mat. Food-motivated, so keep snacks out of sight.", avatar 0.
  - Juniper, Border Collie, 1, "Keen. Rolls over early and often.", avatar 3.
- Existing demo sessions (created before this ships) get no starter dogs; they expire within 24 hours.
- Deleting the demo session deletes its dogs.

## Security and privacy

## UI and content
- Remove confirmation, as the design: "Remove Biscuit?" / "Upcoming bookings for this dog will be cancelled. Past
  bookings stay in your history." / "Remove dog" (danger) and "Keep dog". Then a flash "Biscuit has been removed."

## Design
Screens: (to be decided)
Differs from the design: (to be decided)

## Done when

## Open questions
- Where the pages live (/dogs or under /account) and the nav link.
- Does the admin see or edit dogs here?
- Security: authorization at the DAL, rate limit on writes, what is logged.
- Journeys, empty/error states and success flashes.
