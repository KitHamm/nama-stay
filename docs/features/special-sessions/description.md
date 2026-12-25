# Special sessions

## Purpose
Kit's idea (feature list, v1 `special-sessions`): one-off dated sessions alongside the weekly schedule. Until now every
session comes from a weekly slot, so the studio can't put on a single extra class or a one-off event.

A special session is one dated session of an existing class type, with its own optional title and short note (such as
"Solstice Stretch", run as a Senior Dog Gentle Stretch). The class filter, class facts and booking work as for any session.

## Users and access

## Scope
### In
### Out

## User journeys

## Rules and edge cases
- **Length and capacity** are the special's own. The form starts with the class type's values, and the admin can change
  both, within the same limits as a class type (10 to 180 minutes in steps of 5; capacity 1 to 30; ends by 23:59).
- **Class type edits** never change a special's length or capacity, and a special never blocks a class type's new capacity
  or length. Class type text (name, description, owner-attends) still shows on it as on every session.
- Anywhere a special's length is shown, it is its own, not the class type's.

## Data

## Security and privacy

## UI and content

## Design

## Done when

## Open questions
- Is the title required? How long can the title and note be, and where does each show (cards, booking page, emails)?
- How do owners find one? The public timetable only shows the next seven days, but sessions run 28 days ahead.
- How far ahead can one be dated, and how many can a demo hold?
- Can the admin edit or delete one after adding it, and what happens when dogs are booked or waiting?
- Does an instructor clash count weekly sessions, overlaps, or only the same start?
- Does removing a class type wait for its upcoming special sessions?
- Do new demos start with a special session, and does the signed-out timetable show it?
- Where does the admin add one, and how is it marked on the timetables?
