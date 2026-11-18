# Set Library Sourcing — Design

**Date:** 2026-11-15
**Status:** Draft, awaiting Ben's approval
**Supersedes:** `2026-03-14-set-library-scraping-design.md` (approved, never built), and an earlier draft of this document that fetched pages through Firecrawl.

## Why

The library is the main blocker to offering this as a paid product. Every set in it was entered by pasting a checklist by hand, which does not scale past one collector's own sets.

Two routes were considered and dropped on 2026-11-15:

- **A paid catalog API.** Ben ruled out paying for data.
- **Firecrawl.** His account belongs to his employer's team, where credits and activity logs are shared, so it cannot be used for this. The source site also puts a bot check in front of automated readers.

What works instead, proven the same day with a throwaway test: **a bookmark button in Ben's own browser.** He is an ordinary visitor to the source site. The button reads the page he is already looking at and hands it to the app. It costs nothing, needs no account or key, and has nothing to block.

## What the proof showed

A throwaway build on branch `spike/browser-capture` was run against real pages of the source. Results:

- The button runs on the source site and can open the app in a new tab and pass it the page's contents.
- A set's checklist is a table of up to 100 cards per page. Page links carry a page number, and the last one gives the page count. The button can read the remaining pages itself, from inside the browser, and join them in order. A 350-card set read correctly across four pages.
- Each row marks its card number, its player and its team as three different kinds of link. Reading by link kind is reliable; counting columns is not, because the number of spacer cells varies from page to page.
- Text after the player's name is a flag (RC, RD, SP, VAR) and sometimes a description on a new line ("VAR: Traded variation").
- The page states the set's card total, which leaves out variations. The 350-card set had 350 cards plus 2 variations.
- The set's name and sport are in the page title, and the source's own number for the set is in the address.
- A product's "inserts and related sets" page lists its related sets in three sections the source provides: insert sets, parallel sets (parallels of the base set), and promo sets. For one product that was 228, 61 and 16.
- Inside the insert section, an insert's own parallels carry the insert's name plus a colour or finish, and autograph, relic and redemption sets say so in their names. Applying those two rules reduced 228 entries to about 18 real inserts.
- That page gives each set's name, address and a short description (such as "Serial numbered to 75"), but no card count.

## Scope decided by Ben

- Sports cards only. No non-sports cards.
- Makers: Topps, Panini and Upper Deck (hockey and golf), with their child brands.
- Long-term window: the last 20 years first, older sets later.
- The source must be free. Sets are added by hand, by Ben, at a slow pace.

## What launch coverage means

Those makers over 20 years come to roughly 300,000 sets. Sets added by hand, even at 50 a week, come to about 2,600 a year. So this approach builds a curated library of hundreds to a few thousand sets, and the 20-year scope is a direction, not a launch requirement.

Launch coverage is two things (agreed 2026-11-15):

- **A starting list Ben picks**, sized to what he can add before inviting testers. Suggested shape, his to change: the flagship products for each sport he switches on, for the most recent five years, base set and main inserts.
- **Demand after that.** Users ask for sets they can't find, and Ben's adding goes where the requests are.

## Goals

- Add a set to the library from its page at the source in two clicks, with no copy and paste.
- Add a product's base set and inserts in one sitting, without the clutter of parallels, autographs and relics.
- Never save a set that is missing cards without saying so.
- Keep the library usable as it grows from dozens of sets to thousands.
- Let users say which sets they want.

## Non-goals

- Anything that reads the source without Ben's browser and Ben's click. No server-side fetching, no schedule.
- User-triggered imports or user-created sets. A user can ask for a set; only an admin adds one.
- Copying card images from the source (see "Images").
- A paid data provider. Non-sports cards.

## Anti-goals

- Naming the source in the interface, in code or in documentation. The reader describes the shape of a page, never an address or a name.
- A set that looks complete in the library while cards are missing.
- A fast path that needs the keyboard. This is a point-and-click app.

## Constraints

- Existing stack: Vite, React, TypeScript, Supabase (Postgres and Auth), vitest with colocated tests. Supabase writes go through `src/data/*`. No Edge Functions and no secrets are needed for this.
- Library writes stay admin-only under existing RLS.
- Schema changes are additive migrations. Ben applies them himself with `supabase db push`, which is blocked for Claude. The redesign's migrations were pushed on 2026-11-15 and `supabase migration list` shows Local and Remote in step, so a plain push applies only what this work adds.
- The work is built on a new branch from `main`. The proof on `spike/browser-capture` is reference material to port from, not a base to build on.
- The button is code stored in a bookmark, so it is frozen at the moment it is dragged to the bookmarks bar. See "Keeping the button current".
- The app is on Supabase's free tier (500 MB database). See "Capacity".

## The design

### The button

- Admin → Set library gains an **Add from your browser** panel with a **Capture set** button to drag onto the bookmarks bar, and three lines of instruction. The button is built for the address the app is running at, so one dragged from the live site talks to the live site.
- Clicking it on a page at the source opens the app's capture screen in a new tab and passes the page across. The capture screen is admin-only. If the admin is not signed in, it asks them to sign in and try again.
- The button works out which of two kinds of page it is on, described next. On any other page it opens the capture screen with "This doesn't look like a checklist or a product's list of sets."

### Adding one set

On a set's checklist page:

1. The admin clicks **Capture set**. The button reads every page of the checklist, showing "reading page 3 of 4" in the corner of the source page, and opens the capture screen.
2. The capture screen shows:
   - **Set details**, filled in and editable: name, year, sport, brand, product line, type (base or insert), insert name. See "Working out a set's details".
   - **A count line** that checks the capture against the page's own total: "350 of 350 cards plus 2 variations · read 4 of 4 pages · complete". A shortfall, or a page that failed to load, is shown in red and blocks saving.
   - **The cards**: number, player, team, notes.
   - **Include variations**, a switch that is off by default. Variations are second versions of a card already on the checklist, and sources leave them out of a set's total. Switched on, they are saved as ordinary cards with their note.
   - **Also add to my sets**, off by default, remembering the admin's last choice.
3. **Add to library** saves the set and its cards together, or not at all.

If the set is already in the library, the screen says so, shows how many cards the library holds and how many this capture would add, and offers **Add missing cards** (cards not already on the set are added; nothing is changed or removed) and **Open in library**. "Complete" always describes the capture against the page's own total, never the library's contents.

**What makes two cards the same.** A card is identified by its number and player name, which is the rule the paste flow and the database already use. A variation with its own number, such as "US254b", is a separate card. A variation that shares both number and player with its base card cannot be stored beside it; the screen counts these and says "N variations share a number with their base card and were left out". Cards saved earlier are never removed, whatever the switches say on a later capture.

### Adding a product's sets

On a product's "inserts and related sets" page:

1. The admin clicks **Capture set**. The capture screen opens on a product view.
2. It lists the base set first, then the product's sets in groups:
   - **Inserts**: ticked by default.
   - **Insert parallels**, **Base parallels**, **Autographs and relics**, **Promos**: each behind its own switch, hidden and unticked by default.
   - Sets already in the library are marked and cannot be ticked.
   - Each row shows the set's name and the source's short description.
3. **Add N sets** shows a confirm step: how many sets, and a reminder to leave the source tab open. Then a queue runs, one set at a time: waiting, reading, saved with its card count, failed with the reason, or skipped because it is already in the library. A failure does not stop the rest, and failed rows can be retried.
4. The reading is done by the button in the source tab, since the app cannot fetch from the source. The capture screen tells that tab which set to read next, and the tab sends each set back as it finishes. There is a short pause between pages and between sets.
5. If the source tab is closed or navigates away, the queue pauses and says so. Clicking **Capture set** on the product's page again resumes it; sets already saved are skipped.
6. Each set is saved all-or-nothing with the same count check as a single set. A set whose count falls short is marked failed, not saved. The product view has its own **Include variations** and **Also add to my sets** switches, which apply to every set in the queue.
7. The queue lives in the capture screen and is not stored. The source tab only does what it is asked: read one set, send it back. If the capture screen is reloaded, the queue is gone; clicking **Capture set** on the product's page again shows the product with the sets already saved marked as in the library, which is the resume.

How entries are sorted into groups:

- The three sections come from the source's own headings.
- Within inserts, an entry whose name is another entry's name followed by more words is that entry's parallel, unless the extra words name an autograph or relic.
- An entry is an autograph or relic when its name contains a word from a list kept in one place: autograph, auto, signature, signed, relic, patch, memorabilia, material, stitches, jersey, bat, booklet, cut, medallion, coin, redemption.
- The rules are a starting sort, not a verdict. Every entry stays reachable and tickable.

### Working out a set's details

From the page title, which reads "<set name> <Sport> ...":

- **Year**: the four digits the set name starts with. A season written "2025-26" uses the first year.
- **Sport**: from the title. Golf is added to the app's list of sports.
- **Name**: the source's set name for a base set. For an insert, "<product> - <insert>", which is the naming the app already groups by.
- **Type and insert name**: base when captured as a product's own set; insert otherwise, with the insert's name. A parallel the admin chooses is saved as an insert-type set named "<product> - <insert> <parallel>" whose insert name is the insert's. No new set type.
- **Brand and product line**: the brand is the longest entry in the existing Brands list that the product name (after the year) starts with; the product line is what follows. If no brand matches, the field is left empty and must be filled before saving.
- Everything is editable before saving, and afterwards with the existing Edit set form.

### What "already in the library" means

- First by the source's own number for the set, stored when a set is captured.
- Otherwise by the existing uniqueness rule on name, year, brand, product line, type and insert name. A hand-entered set matched this way is linked on first capture: the source's number is recorded on it, and its cards are left as they are unless **Add missing cards** is chosen.
- On a product's list, each entry's number is in its address, so already-captured sets are recognised before anything is read.
- The fallback only works when a hand-entered set's details match what the capture derives. Where Ben typed a name differently, the capture creates a second set. That is accepted for now: he deletes the one he doesn't want with the existing Delete from library. No alias or merge tool is built.

### Notes on cards

Cards gain a notes field holding flags and variation descriptions (RC, RD, SP, "VAR: Traded variation"). Notes come from captures only; the paste flow is unchanged. The one checklist component, used by My Sets and the Library, shows a card's note in muted text after the player's name. Notes are display only: not editable, and not searched.

### Keeping the button current

The button carries a version number and sends it with every capture. When the app expects a newer one, the capture screen shows "Your Capture set button is out of date" with a fresh button to drag up, and does not attempt to read the capture.

### Trust between the two tabs

- The capture screen accepts a capture only from the window that opened it, and treats everything in it as untrusted text. Nothing from a capture is ever inserted as HTML. The raw page markup the proof carried is dropped from the real button.
- The button accepts instructions only from the app address it was built for, and will only read addresses on the site it is running on.
- The button is built for the address the app is running at, so a local copy and the live site each have their own.

### Later phases, each planned separately

- **The library at scale.** Each set carries its own card count, kept in step by the database. The Library and Admin set lists search and page on the server. The admin tab shows totals and space used.
- **Requesting a set.** On the Library page, **Request a set** opens a short form (year, product, set name, note). The requester sees their requests' status. Admin sees open requests, identical ones grouped and counted, and marks each added or declined.
- **Finding what's new.** There is no automatic check, because nothing reads the source without Ben. The equivalent is clicking the button on a year's listing page and seeing which products are not in the library. This needs one sample capture of that page before it can be designed.

## Before outside testers: make the repository private

The GitHub repository is public today, so the reader that describes the source's pages is readable by anyone. Before this is offered to other people, Ben switches the repository to private in GitHub's settings. Vercel deploys and the Supabase keep-alive both keep working.

## Images

Card images are not copied from the source. A checklist is a list of facts; a card scan is someone's image. Covers stay as they are today: the admin uploads one or pastes an address.

## Data changes

Additive:

- `library_sets`: `source_ref` (text, unique when present; the source's own number for the set), `source_url` (text, never shown to users), `imported_at` (timestamp).
- `library_checklist_items`: `notes` (text).
- The `sport` check on `library_sets` gains `golf`, and golf is added to the app's list of sports with its label, so it appears wherever sports are listed or filtered.
- A database function that saves a set and its cards in one transaction: it creates the set or finds it by `source_ref`, adds the cards that are not already there, optionally adds the set to the caller's own sets, and returns the set's id with how many cards were added and skipped. It runs with the caller's rights, so RLS keeps it admin-only.

## Capacity

The free tier's 500 MB holds on the order of one million checklist rows, which is several thousand sets. A hand-picked library fits inside that for a long time. The exact figure will come from the admin totals in the "library at scale" phase.

## Risks Ben has accepted, stated once

- The source has no official API, and its terms were not readable on 2026-11-15. The button is the gentlest form of what Ben already did by hand: his own browser, his own clicks, checklist facts only, a pause between pages. It does not settle what those terms say.
- If the source changes its page layout, the reader stops recognising it. The count check will catch that as a shortfall instead of saving a wrong set, and the paste flow remains as the fallback.

## Decisions made in conversation (Ben's)

- Sports only; Topps, Panini, Upper Deck and child brands; last 20 years as the long-term window.
- The source must be free, and not through his employer's Firecrawl account.
- Sets are added by hand at a slow pace; he chooses every one.
- The browser button is the approach, after trying it on real pages.
- Launch is a curated starting list plus user requests, not the whole 20-year scope.
- The repository goes private before outside testers.

## Calls made by the designer (overridable)

- Inserts are ticked by default on a product; parallels, autographs, relics and promos are hidden and unticked.
- Variations are left out by default, behind an **Include variations** switch. Included ones count as ordinary cards.
- A chosen parallel is stored as an insert-type set; no `parallel` set type.
- A hand-entered set that matches a captured one is linked, not duplicated.
- An unmatched brand must be filled in before saving.
- A capture that falls short of the page's own total cannot be saved.
- "Also add to my sets" is off by default and remembers the last choice.
- Notes are shown in the checklist after the player's name.
- Golf is added as a sport.
- No card images are taken from the source.
- This plan covers the button, adding one set and adding a product's sets. Library at scale, requests and finding what's new are planned afterwards.
- Cards are identified by number and player; a variation sharing both with its base card is left out and counted.
- A differently-named hand-entered set may be duplicated by a capture; no merge tool.
- The queue is held in the capture screen only; re-clicking the button on the product page is the resume.
- Making the repository private is a step before outside testers, not before this work merges.

## Left to the builder

- How the two tabs talk to each other, and how the button's code is packaged and versioned.
- The capture screen's layout and component structure.
- The exact migration and database function.
- Where the reader's page rules live, and how its tests use trimmed, anonymised samples. Raw captures stay in git-ignored `supabase/.temp/captures/` and are never committed.
- Timings for the pauses between pages and sets.
