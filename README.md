# Remito Daggerheart Hero Feats

A Foundry VTT **v14** module for the **Daggerheart** system that adds **Feats** — abilities untied
to any Domain — as a parallel advancement track alongside Domain cards and level-ups.

The GM decides which Daggerheart **Feature** items count as Feats and gives each one a Category, a
Level, some Types and any Requirements. Player characters earn **Feat Points** as they level and
spend them from a filterable catalog reached by a badge next to Level on their sheet.

## For the GM

Open **Feat Registry** from the module settings. To reach it in one click, turn on *Configure Feats
in the sidebar* there, which adds a button to the sidebar's Settings section:

| Tab | What it does |
|---|---|
| **Sources** | Register a compendium — every Feature inside becomes a Feat. Or drag a single Feature item anywhere onto the window. |
| **Feats** | Every **published** Feat. Revise any one of them: Level, Category, Types, Requirements. |
| **Curation** | Every Feat not yet published, one at a time, built for working through a freshly registered pack. |
| **Taxonomy** | Maintain the Category and Type lists. |
| **Points** | The Feat Point formula, with a live preview. |
| **Statistics** | How the catalog is distributed and what your table has actually taken. |

Nothing on any tab reaches your world until you press **Save** — the one exception is Curation's
**File** button, which is described below. Closing the window with unsaved changes asks first.

Feature items are **never modified** — all metadata lives in a world setting keyed by item UUID, so
locked compendia (including the Daggerheart SRD packs) work untouched.

A Feat is hidden from players until you **File** it on the Curation tab, and it cannot be filed
until it has a Category. Filing is the only thing that publishes a Feat: **Save** stores your work
without showing it to anyone. The Curation tab shows a badge with how many are still waiting. Every world has a fixed
**General** Category for feats that need to be visible without belonging anywhere in particular —
it cannot be renamed or deleted, and it always sorts first.

A fully curated Feat can also be held back with **Hide from players**, for something that should
exist in the registry before the table is allowed to find it. Hidden Feats carry a red *Hidden*
chip in your view and never appear in a player's catalog — but a character who has already been
granted one keeps seeing it under **My Feats**.

The Feats tab uses the same layout the players get — the same filter rail, the same rows — so you
curate against the view your table actually sees.

Requirements can demand any combination of:

- a **Level** (the Feat's own Level is always a requirement)
- **investment in Categories**, combined with AND / OR — rows read left to right with AND binding
  tighter, so "Alchemy ×2 AND Arcana ×1 OR Swordmaster ×3" means either both of the first two, or
  the last one alone
- minimum **Hit Points, Stress, Hope or Evasion** — compared against the character's *maximum*, not
  their current value
- minimum **Traits**
- other **Feats or Features** the character must already have — search for one by name, or drag it
  onto the block. Each one becomes a named chip you can click to open it; the raw comma-separated
  list is still there under **Edit raw list** if you want to type a plain Feature name
- a **Class or Subclass** (multiclass counts). A character whose class or subclass has been renamed
  with extra words in brackets or after a slash still qualifies: *Warlock (Dread/Splendor)* counts
  as a Warlock, and *New Name (Original Name)* as Original Name

There is also an optional advanced expression field combining atoms with `AND` / `OR`, for example
`classIs:Rogue AND tierAtLeast:2`. An expression made of only one kind of requirement is shown
with that kind, so *Instinct 1 or Knowledge 1* sits with the Traits; anything else is shown just
before the Investment requirement.

**Narrative requirements** are the exception to all of the above: conditions you state in words,
for anything no rule can measure — "is a follower of the Deity of Storms", "is a Novice in at least
one Crafting category". Each one is its own line, and each shows to players as a gold chip with a
question mark. The module never checks them: a narrative requirement can never make a Feat
ineligible and can never stop a purchase. The player is warned about it in the acquisition dialog
and told to settle it with you. That also means it can never reveal a Secret Feat — a rule that
cannot be evaluated would reveal it to everybody, always.

### Curation

Registering a pack of two hundred Features leaves you with two hundred unpublished Feats and no
obvious place to start. The **Curation** tab is that place: a queue of everything still waiting,
alphabetical, with one Feat's editor beside it holding only the fields you actually set while
sorting a catalog — Level, Category, Types, the short and full descriptions, prerequisite Feats,
Trait minimums and Category investment. Anything rarer (Hide from players, resource minimums,
Class / Subclass, the raw expression) is one click away under **More fields**, so a Feat that needs
one does not cost you a trip to another tab.

The full description is shown next to the teaser box on purpose: reading the Feature is how the
teaser gets written.

- **File** *publishes* that one Feat and moves you on. It writes straight to your world, so a long
  curation pass can never be lost — and only that Feat: sources, taxonomy and the point formula are
  still working copies and still need **Save**.
- **Save** stores everything you have done without publishing anything. A Feat you have given a
  Category to but not filed stays in the queue, and stays invisible to players, until you file it.
- **Skip** moves on without saving, and wraps around, so a Feat you passed over is reachable again.
- Choosing a Category does **not** make a Feat vanish mid-edit, and it does not publish it either.
  It stays in the queue, marked as ready to file, until you File it.
- A Feat cannot be filed until it has a Category — the button says so and stays disabled. Use
  **Skip** if you want to come back to it.
- Publishing is one-way. To pull a Feat back, either **Reset** it (which clears its metadata) or
  delete the Category it was filed under; both send it back to the queue. Characters who already
  own it keep their copy either way.

The queue is worked out from the registry each time, so there is nothing to keep in sync and
nothing to reset.

### Feat Points

The formula gives a character's **lifetime total**, recomputed whenever their level changes.
Default is `@level * 2`. Available keys: `@level`, `@tier`, `@prof`, and any `@system.*` path.

You can also give one character a bonus or penalty with the `+` / `−` stepper on their catalog's
point bar.

### Changing a Feature after people own it

An acquired Feat is a **copy** on the character, which is what makes its actions and effects work
like any other Feature. So editing the source does not reach anyone who already bought it.

Edit the Feature, then use **Re-sync** — on a single Feat's row, or **Re-sync all** in the Feats
tab rail. It tells you how many copies it is about to rewrite before it does anything. Name, image,
description, actions and effects are all replaced, so any edits made to a character's own copy are
lost. Characters keep the Feat and the Feat Point they spent; nothing is revoked.

**Telling the owners.** Changing a published Feat's Level or requirements marks it **UPDATED**, and
every character who already owns it is asked, on their sheet and in **My Feats**, whether to keep
it. A change to the Feature's own text or actions is invisible to the module, so after a Re-sync use
**Mark as UPDATED** in the Feat's expanded row to ask them too. When you Save, a short **What
changed?** dialog lists the Feats you are marking and lets you leave each one a note for its owners.
Leave it blank to say nothing. Owners are also asked about it as they open their character's sheet;
**Changed Feats** on the Automation tab turns that question off if you would rather rely on the
badge alone.

**Player refunds.** On the Automation tab, **Player refunds** lets players hand a Feat back without
you: within a number of days of taking it, and/or after you have changed it, until they press
Keep. Both are off until you switch them on. A Feat you granted for free is never refundable by a
player. Refunding a Feat also refunds any Feat that names it as a prerequisite, and if one of those
cannot be refunded, nothing is.

Editing a Feature also refreshes the catalog for anyone who has *not* bought it, with no reload.

### GM controls in the catalog

Opening a character's catalog as GM adds a **grant** button on every Feat (ignores requirements,
and asks whether to grant it for free or to charge a Feat Point) and a **revoke** button on
acquired ones (deletes the granted item and refunds the point, and is listed under Recent activity).
A free grant is chipped **Granted** rather than **Acquired**, so it is clear at a glance which Feats
were paid for.

### Icon size

Feat icons can be drawn larger. Everyone picks their own size under **Display** in the module
settings, or from the **⋮** menu of the catalog or the Feat Registry (see *For players*). As GM you
also set the **Table default**: Small, Medium, Large or a custom size. Players follow it until they
pick a size of their own. Saving the default does not change the size of a player who picked
their own. **Apply to all players now** sets every player back to following the default, including
players who picked their own size. Players who are offline get it the next time they log in, and
GMs are never affected.

### Statistics

The registry's fifth tab answers "is what I am building actually balanced?" — the question a list
of three hundred Feats cannot answer by scrolling.

- A **Category × Level grid**, shaded by how crowded each cell is, with a switch to show Types
  instead. Click any cell to jump to the Feats tab filtered to exactly it — including empty cells,
  which is usually the point.
- **Coverage gaps**: Categories and Levels you have not written for, and prerequisites pointing at
  a Feat that is no longer registered. General, and any Category you mark as *not a progression
  track* on the Taxonomy tab, is left out — an empty Level in a bucket is not something to fill.
- **Level ceilings**: while Default Investment by Level is on, how high each Category's ladder
  actually goes — whether a Feat you filed tomorrow at each Level could ever be taken, given the
  Feats already beneath it. A Category that stops at Level 4 says so, and by how many Feats.
- **Trait demand** — how many Feats gate on each Trait. A catalog that leans hard on one Trait
  leaves characters built any other way with little to buy, and that is invisible when you are
  reading Feats one at a time.
- **Table adoption**: a point ledger per character, the most-taken Feats, and **Recent activity**:
  every Feat acquired, granted, refunded or revoked, newest first, with the reason for each refund.

Everything on the tab is worked out on the spot from the registry and your characters' sheets —
nothing is stored, and the figures reflect edits you have not saved yet. It costs nothing while
you are not looking at it, and **Show the Statistics tab** in the module settings removes it
entirely if you would rather not have it.

### Export for review

**Export for review**, in the registry's footer beside Export and Import, writes one JSON file
that holds everything needed to review your Feats without Foundry. It's meant for a design review,
whether you send it to a co-designer or to an AI assistant. For each Feat it gives the name and
rules text as plain text, its Category and Type labels, its dates, whether players can see it and
why, what its prerequisites point at, which Feats build on it, and the Investment requirement
players actually face, including the one Default Investment by Level adds. The top of the file
explains how every requirement is evaluated, using your world's own curve and point formula,
explains how Feats work at the table, and lists the data problems the module can detect. Examples
are placeholder text, expression atoms that are never checked, and prerequisites that point at
nothing.

Before anything is written, a dialog lets you choose what to send: hidden, Secret and unpublished
Feats (each can be left out), Categories, Types and a Level range. A live count shows how many
Feats your choice keeps. You can also add a note for the reviewer. A Feat left out because it is
withheld appears in other Feats' references only as an ID, never by name. The file uses what is
on screen, unsaved edits included. Import does not accept it, because it may leave Feats out; use
**Export** for backups.

## For players

A badge appears next to your Level. It glows gold while you have Feat Points to spend, and purple
while a Feat you own has changed since you took it. Click it for the catalog: filter on the left,
browse on the right, click a row to read the full text, and press **+** to acquire. Acquiring costs
1 Feat Point. Unless your GM allows refunds, it cannot be undone without them.

When your GM changes a Feat you own, **My Feats** lights up and counts how many are waiting, and
opening your sheet shows what changed and asks whether to look now or later. **Look now** takes you
straight to those Feats on **My Feats**, already opened; **Ask me later** leaves you be for 5 minutes. Open the row to see when it
changed and your GM's note, then press **Keep**, or **Refund** if your GM allows it. **Newly added Feats** and **Recently updated Feats** in the filter rail show what has
arrived or changed lately.

The **My Feats** tab lists only what this character already has, so a long catalog never buries it.
The filter rail applies to whichever tab is open.

An acquired Feat is added to your character as an ordinary Feature, in the **Features** tab — its
actions, effects and resources all work exactly as they normally would.

Icons too small to make out? Open **Icon size** from the catalog's **⋮** menu (or **Display** in
the module settings). Pick Small, Medium, Large, or a custom size up to 200%, and see the result on
a sample Feat before you save. **Shuffle** shows another Feat. *Also scale the small icons* grows
the small icons in lists and prompts too. Until you pick a size, you follow your GM's table
default.

## Installation

Manifest URL:

```
https://raw.githubusercontent.com/el-remito/remito-daggerheart-hero-feats/main/module.json
```

Requires Foundry VTT v14 and the Daggerheart system (2.5.0+, verified against 2.7.1).

## Changelog

### v1.12.1
- **Fixed: the Feat Registry's Feats tab and the catalog stuttered on a world with many Feats.** With a long list of Feats open, either window could drop to around half the usual frame rate. Scrolling made it worse, and so did anything animating elsewhere on the page, such as the pulsing **My Feats** tab. Feats far above or below the visible part of the list are now set aside until you scroll back to them, so both windows stay smooth however many Feats your world has. One side effect: your browser's own Find (Ctrl+F) no longer finds those Feats. The search box in each window finds them as before

### v1.12.0
- **Bigger Feat icons, if you want them.** A new **Display** dialog sets how big Feat icons are drawn in the catalog and the Feat Registry: Small (today's size), Medium, Large, or a custom size up to 200%. A preview shows a random Feat at your size before you save, and **Shuffle** shows another. You can also scale the small icons in the Curation queue, the Sources list, the Statistics table and the changed-Feat prompt by the same amount. Open it from **Display** in the module settings or from **Icon size** in the **⋮** menu of the catalog or the Feat Registry
- **Each player chooses their own size, and the GM sets the default.** The GM's **Table default** applies to every player who hasn't picked a size. **Apply to all players now** sets every player back to following it. Players who are offline get it the next time they log in, and they can change their size again afterwards. Nothing changes until someone picks a size: everyone starts on the default, which starts at Small

### v1.11.4
- **Shorter requirement badges.** A requirement listing several things of one kind names the kind once: *Has Feat A or Has Feat B or Has Feat C* now reads *Has Feat A, Feat B, or Feat C*. This covers advanced expressions, with OR or AND, and the ordinary Feature, Class, Subclass and Investment lists
- **Configure Feats in the sidebar.** A new module setting, off by default, adds a **Configure Feats** button to the Settings section of the sidebar, so a GM can open the Feat Registry in one click. The old button under Game Settings had stopped appearing in Foundry v14, and this replaces it
- **The Feat count is easier to see.** *24 feats shown* now sits above **Clear filters**, in the catalog and on the registry's Feats tab, instead of in small print at the bottom
- **Fixed: opening the Feat Registry while it was already open discarded unsaved work.** The open window was silently replaced by a fresh one. It is now brought to the front instead

### v1.11.3
- **Export for review no longer lists Category descriptions.** Categories have never had an editable description, so the field was always empty. The review file now leaves it out of its taxonomy and tells the reviewer to ignore the empty key in the raw Category list

### v1.11.2
- **Fixed: the top of the Export for review window was still cut off.** The first fix scrolled the window's contents but left them a little too tall, so the window still opened scrolled down past its intro and the Include options. The contents now fit the window exactly and scroll from the top

### v1.11.1
- **Fixed: the Export for review window could run off the screen.** On a world with many Categories the window grew taller than the screen, hiding its top with no way to scroll to it. Its contents now scroll inside the window, and the Export and Cancel buttons stay in view. The Level fields also sit side by side

### v1.11.0
- **Export for review.** A new button in the registry's footer writes a read-only file for a design review: every Feat with its name and rules text as plain text, its labels, dates and visibility, resolved prerequisites and the Feats that depend on it, and the Investment requirement players actually face. The file also explains how each requirement is evaluated in your world and lists data problems the module can detect. A dialog lets you choose which Feats go in (hidden, Secret and unpublished Feats, Categories, Types, Levels), shows how many your choice keeps, and takes an optional note for the reviewer. Import does not accept these files; **Export** is still the backup

### v1.10.0
- **Owners are asked about a changed Feat as they open their sheet.** When a Feat a character owns has changed and is waiting for **Keep** (or **Refund**), opening that character's sheet now shows a short dialog with a card for each one: its icon and name, the date it changed and your note about it, if you wrote one. **Look now** opens the catalog on **My Feats** with those Feats already expanded and scrolled into view; **Ask me later** leaves the player alone for 5 minutes. Only players are asked, never the GM, and only when the sheet is opened, not while it stays open. The badge, the tab count and the row work exactly as before
- **A switch for it.** *Ask owners when they open their sheet*, in a new **Changed Feats** section on the Automation tab, on by default. Turn it off to rely on the purple badge alone
- **Fixed: the Keep and Refund buttons were hard to read.** They showed light text on a gold background. They now use the same purple as the change notice they sit in: **Keep** filled, as the usual answer, and **Refund** outlined, turning red as you hover it

### v1.9.3
- **Class and Subclass requirements come first.** Requirements now read Level, Class, Subclass, then resources, Traits, Feats or Features, any other expression, Investment and narrative requirements, so who a Feat is for is the first thing on the line

### v1.9.2
- **Requirements always read in the same order.** A requirement written in the advanced expression field used to be shown last, after the Investment requirement, so a Feat requiring *Instinct 1 or Knowledge 1* read differently from one requiring *Strength 1*. An expression made of only one kind of requirement now sits with that kind, e.g. among the Traits, and any other expression sits just before Investment, which always closes the list. The same order shows in the catalog and on the registry's Requires line
- **Renamed classes still qualify.** A Class or Subclass requirement used to need the character's class name to match exactly, so a player who renamed their class *Warlock (Dread/Splendor)* stopped qualifying for Warlock Feats. The name is now also read piece by piece, split at brackets and slashes: *Warlock (Dread/Splendor)* answers Warlock, Dread or Splendor, and *New Name (Original Name)* answers Original Name. A space does not split, so *Dread Warlock* does not count as a Warlock, and a requirement for *Warlock (Dread)* is still not met by a plain Warlock. This applies to `classIs:` and `subclassIs:` in expressions too

### v1.9.1
- **The UPDATED chip says what changed.** Hovering it now shows the date the Feat changed and the note you wrote in *What changed?*. Every player sees it, owner or not. In the registry, a Feat you have changed but not yet saved says its note is still to come
- **The NEW chip says when.** Hovering it shows the date the Feat was published
- **Shorter chip tooltips.** The long explanation under both chips is now one line, e.g. *Recent: top 10* or *Recent: last 14 days*

### v1.9.0
- **Know when a Feat you own changes.** When the GM changes the Level or requirements of a Feat a character already owns, or marks it UPDATED by hand, the owner is told and stays told until they answer. The badge beside Level pulses purple, the **My Feats** tab pulses with a count of Feats waiting, and the Feat's row reads **Changed**. Open it to see when it changed and why, then press **Keep**. It does not expire, so a player away for a month is still told, and a change made before you bought a Feat never counts
- **"What changed?"** When a Save marks published Feats UPDATED, a short dialog lists them so you can leave each a note for its owners. A blank field says nothing, and an old note never carries over onto a new change
- **Player refunds, if you want them.** A new **Player refunds** section on the Automation tab, with two switches, both off by default. *Refund recently acquired Feats* lets a player hand a Feat back for a number of days after taking it (7 to start). *Refund Feats changed after purchase* lets them hand back a Feat you changed, until they press Keep, and the row then asks **Keep or refund?**. A Feat you granted for free is never refundable by a player. The point comes back with the Feat
- **Refunds take their dependents with them, precisely.** Refunding a Feat also refunds an owned Feat that names it as a prerequisite and would no longer meet it. It never reaches further: Investment requirements are never unwound, and the dialog lists any Feat that stays but stops meeting its requirements. If anything that would have to go cannot be refunded, nothing is, and the dialog says which Feat is in the way
- **Recent activity.** Statistics' *Recent acquisitions* now lists every Feat acquired, granted, refunded or revoked, with the reason for each refund and, for a dependent, the Feat it went with. Your own Revoke is listed too
- **Recently updated Feats filter**, beside *Newly added Feats*, in both the catalog and the registry. Tick both to see Feats that are new and have already been changed. Such a Feat now shows both chips, NEW and UPDATED, where it used to show only UPDATED
- Nothing lights up on upgrade: every Feat already owned is treated as seen, and only changes you make from now on are reported

### v1.8.1
- **Fixed: *Only feats I qualify for* showed nothing once a character had spent all their Feat Points.** The filter was asking "can I buy this right now?" instead of "do I meet its requirements?". It now shows every Feat whose requirements you meet, whether or not you have a point to spend. The acquire button on those Feats stays dimmed until you do

### v1.8.0
- **Level ceilings, in Statistics → Coverage gaps.** The Unreachable Feats check only ever looked at Feats you had already written, so a Category with nothing filed at Level 5 was never asked about Level 5 — a clean result did not mean the Category could carry a character to the top. The new panel asks, for every Category and every Level, whether a Feat you filed there tomorrow could ever be taken under your Automation curve, and reports the highest Level each Category reaches: *"Blades · reaches Level 4 — Level 5 needs 7, has 5 (short by 2)"*. Click a finding to open that Category on the Feats tab
- It is measured only while **Default Investment by Level** is on, since without the curve a new Feat asks for no investment and every Level would pass. Like the existing check, it counts only Feats a player can actually reach, and looks at the investment requirement alone
- **Level ladder switch.** A new stairs toggle on each Category in the Taxonomy tab, lit while the Category is a level ladder. Switch it off for a grab-bag, or a Category that only ever holds high-Level Feats. Such a Category is left out of Coverage gaps and Level ceilings, and **Rule Automation adds no investment requirement to its Feats**, exactly as with General. Its Feats stay visible and acquirable, and any investment rows you wrote on them yourself still apply
- **General never has a level ladder.** It no longer shows up in Coverage gaps, and its stairs on the Taxonomy tab are shown switched off and locked
- Coverage gaps now lists the Categories it did not check, so a clean result is never mistaken for a checked one
- **A tidier Taxonomy tab.** Each toggle is now a single icon button that lights when it is on — gold for *level ladder*, red for *hidden*, green for *stays hidden until earned* — each explained in plain words by its tooltip, so names are no longer cut off and the Category and Type rows line up with each other. The icon field shows the icon as you type it, and an empty dashed square when the class draws nothing. *Stays hidden until earned* is always shown, greyed out until the entry is hidden, instead of leaving a gap in the row
- Nothing changes in your world until you switch a ladder off: no migration, and every Category other than General starts as a level ladder

### v1.7.4
- **Fixed: the narrative requirement chip's icon.** The question mark was drawn as a filled gold dot with the mark punched out of it, which at chip size left it unreadable; it is now a plain question mark, matching the tick and cross on the other requirement chips
- The icon also sat slightly above the text it labelled. It now lines up with the first line of the clause

### v1.7.3
- **Fixed: the Statistics tab reported every Feat as not published.** The Catalog shape counters read **0 published**, the whole catalog sat in the *Not published* row of the Category grid, and every Category read as empty in Coverage gaps — however many Feats you had actually filed. The Type grid was unaffected, which is why the two axes disagreed
- The figures were only ever wrong on that tab: players saw the Feats you filed, and the Curation queue counted correctly throughout

### v1.7.2
- **Fixed: a Feat requiring a Spellcaster no longer offers itself to characters who cannot cast.** Any character with a subclass counted as a spellcaster, whether or not that subclass casts anything — so a `hasSpellcasting` requirement was met by almost everybody and the chip showed green. It now asks which trait the subclass casts with, and a subclass that names none is not a caster
- A character who *does* cast with a trait sitting at 0 is still correctly a spellcaster

### v1.7.1
- **You choose how long NEW and UPDATED last.** A new **Recency chips** section on the Automation tab. Until now both chips were a fixed window of the ten most recent Feats, which suits a table that files a few Feats a month and not one that drops a sixty-Feat pack in an evening
- **Three ways to set each chip.** *By amount* keeps the newest few — either a fixed number, or a share of your published catalog, so the window grows as the catalog does. *By time* keeps a Feat chipped for a number of real days, however many that turns out to be. *Combined* applies both, and the chip goes as soon as either runs out
- **The two chips are set separately**, because "recently added" and "recently changed" rarely move at the same pace. Set 0 anywhere to hide that chip entirely
- **The tooltip now tells players the rule you chose** — how many Feats, or how many days — instead of the hard-coded "one of the ten" it used to say
- Nothing changes until you change it: every world keeps the window of ten it already had

### v1.7.0
- **File now publishes.** A Feat stays invisible to players until you press **File** on the Curation tab — giving it a Category is no longer enough. Previously, setting a Category and pressing **Save** pushed the Feat live and dropped it out of the queue in the same stroke, which meant half-curated Feats could reach your table without anyone deciding they were ready
- **Save stores your work without showing it to anyone.** Curate as many Feats as you like, save, close, come back tomorrow: they are all still in the queue, exactly as you left them, still hidden from players. The queue survives reloads now, so you can no longer lose your place in a long pass
- **A Feat cannot be filed without a Category.** The button stays disabled and says why; **Skip** is there for a Feat you want to come back to
- **The two tabs now split the catalog cleanly** — **Curation** holds everything not yet published, **Feats** holds everything that is. The "uncurated only" filter is gone because nothing on the Feats tab can be uncurated any more, and the Statistics grid’s holding-pen row now sends you to Curation
- **Publishing is one-way.** To withdraw a Feat, **Reset** it or delete the Category it was filed under; both send it back to the queue and warn you first. Characters who already own it keep their copy
- **Narrative requirements** — conditions you write in words, for anything no rule can measure: "is a follower of the Deity of Storms", "is a Novice in at least one Crafting category". Players see them on the Feat in gold, and are warned before they buy it, but the module never enforces them and they can never stop an acquisition. Your table settles them with you
- **Long requirements no longer get cut off.** A requirement naming five Feats used to overflow its line and clip mid-word; it now wraps to as many lines as it needs
- **The Sources tab’s search box stays put while you scroll** the results beneath it
- Existing worlds are migrated on load: every Feat that was visible before the update stays visible, and nothing has to be re-filed

### v1.6.0
- **Secret Feats: withheld until a character holds what they hang off.** Hide a Category or Type as usual, then set it to **withhold until met**, and every Feat filed there stays invisible to a player until that character holds the Feat, Feature, class or subclass it requires — at which point all of them appear at once, wearing a **REVEALED** chip until taken. The reveal keys on the prerequisite alone: a Feat’s Level, Traits and Investment still *gate* it, they no longer *hide* it, so a Feat can be revealed and not yet takeable. Nothing is stored per character and nothing needs re-saving; lose the prerequisite and an untaken Feat withdraws again, while one already acquired always stays
- **“Hide always” still means always.** A Feat carrying one entry set to hide outright is hidden whatever its other tags say, and the per-Feat **Hidden** switch is unchanged and absolute — it remains the way to hold a Feat back for reasons no rule can see, released by unticking it
- **A Feat withheld until met that states no prerequisite now says so.** It can never appear, so the registry row carries a warning rather than leaving it to be noticed by its absence
- **The Unreachable Feats audit now reports what it left out.** Secret Feats are not counted as supply, because a player cannot reach one today — but a Category that passes only because they were excluded is not the same as one that passes outright, and the panel now says how many and why
- **An UPDATED chip, in its own colour.** When a Feat’s Level or requirements change after it has been published, players see that it is not what it was — the ten most recently changed, counted separately from the ten most recently added, so a busy week of filing cannot crowd them out. Curating a Feat can never mark it changed: until you first Save it, or File it from the Curation queue, it is being written, and it reads **NEW**
- **Mark as New / Updated, by hand.** Editing a Feature’s own actions in a compendium changes what a Feat does without touching anything the registry can see, so each expanded Feat row carries two toggles to say so yourself — saved on Save and undone by Discard, like every other field there
- **Statistics remembers which characters you set aside.** The Table adoption excludes survive closing the window and reloading. Stored on the world rather than per user, because “this sheet is not real play data” is true for whoever opens the tab
- **Most played Categories.** A new bar list above Most taken, showing where the counted characters’ Feats actually go — a Category can be the most played while no single Feat in it is the most taken. It moves with the exclude toggles like every other figure there
- **Recent acquisitions dates read DD/MM/YYYY.** They followed whichever locale the browser happened to be in, so the same world could show two different orders on two machines — and 01/02 against 02/01 gives a reader no way to tell which they are looking at
- **“Newly added Feats” moved up the filter rail**, to sit beside “Only feats I qualify for” under Level, in the player catalog and the GM’s Feats tab alike. It sat below Category, at the far end of the rail from the switch it is read with — both narrow *which Feats do I want to look at*, while Type and Category describe what a Feat *is*
### v1.5.3
- **The catalog’s tab strip no longer leaks.** Scrolling a long list showed slivers of Feat rows above and below the Catalog / My Feats / My Investments bar, as though the bar had come loose from the top of the pane
- **Clear filters moved to where it is wanted.** It was in the rail’s footer, below every filter section and so off screen exactly when you needed it; it now sits directly under the search box, in the player catalog and in the GM Feats tab alike. Prune and Re-sync all stay in the footer — neither is a filter
- **“My Investments” no longer reports General.** General is where a Feat goes so it can be curated without inventing a filing system first — a holding bucket, not a track a character advances along, and a “General — 7 invested” card said where Feats were filed rather than where the player stands. A requirement that names General is still read exactly as before
- **Taxonomy rows line up.** The eye icon no longer crowds its own checkbox, and General — which has no delete button, because it cannot be deleted — no longer sits a button’s width out of line with every entry beneath it

### v1.5.2
- **"My Investments" now says what each mark opens.** A row read `NEXT · 4/6 · 2 more · unblocks 4` and never named the thing being bought; it now reads `NEXT · Lv 5`. The Level comes from the Feats that mark actually gates, so it is right whether or not Rule Automation is on, and a mark opening several Levels says so
- **A Category that showed no THEN was telling you nothing, and looked like it was telling you something.** A missing second row meant only that no Feat in that Category asks for more than the first — almost always because nothing is filed at the higher Levels yet, not because you had unlocked everything. With Rule Automation on, THEN now shows the next mark from your curve, greyed and marked *nothing there yet*; with it off, where there is no curve to read, the card says so in words
- **Choose how the tab is laid out.** A toggle in the top right switches between one Category per row and three across. It is **per person** — your players each keep their own and nobody's choice moves anyone else's — and it lives on the tab it affects rather than in Module Settings, so you can see the change as you make it

### v1.5.1
- **Fixed: "My Investments" was squeezed into a strip down the left of the window.** The tab hides the filter rail beside it — there is nothing there for it to filter — but the window is a two-column layout, and hiding the rail slid the whole pane into the narrow column the rail had been occupying rather than letting it spread out. The tab bar was cut off and each Category's "unblocks N" ran off the edge. The pane now takes the full width, and lays the Categories out side by side when there is room for them

### v1.5.0
- **Coverage gaps: "Show the other N".** The list of empty Category × Level combinations still opens capped at twelve, but the rest are one click away instead of merely counted — a GM could read that thirty combinations were missing with no way to learn which ones. Every gap is still one click from the Feats tab filtered to it
- **"Automation reach" is now "Unreachable Feats", and it actually finds them.** It used to count how many Feats sat in a Category below a given Level, which meant two Level 5 Feats each demanding six from a Category holding five counted *each other* as investment — and the pair passed, though neither can ever be taken first. Reachability is now worked out from the ground up: nothing counts as investment until it is itself reachable
- **It audits requirements you wrote by hand, too**, and runs whether or not Rule Automation is switched on. Before, a Feat carrying its own Investment in Category row opted out of the rule and was therefore never checked at all — the likelier place for the mistake, since the curve is applied uniformly by machine while authored numbers are typed one at a time. Chains using **and** / **or** and rows naming a different Category are handled, and each finding is spelled out in the same words the player sees
- **Feats withheld from players are no longer counted as investment.** A hidden Category or a hidden Type withholds a Feat exactly as the per-Feat flag does, so none of them can be somebody else’s prerequisite
- **"Newly added Feats".** A new filter in both rails — your players’ Feats window and the Registry’s Feats tab — showing the ten Feats you curated most recently. Those ten also wear a gold **NEW** chip wherever they appear, so a player browsing normally sees what has just arrived without touching the filter. Purely a signal: it grants nothing and gates nothing
- **A third tab in a player’s Feats window: "My Investments".** Where you stand in each Category you have Feats in, what the next mark is, how far off it is, and how many Feats it unblocks — the Investment requirement read from the player’s end instead of the Feat’s. The marks come from the Feats themselves rather than from the Automation curve, so the tab is right whether the rule is on or off and never promises a tier no Feat actually gates
- **Statistics → Table adoption: leave a character out of the figures.** A toggle on each row of the ledger drops that character from Most taken, Recent acquisitions and the counters — for retired heroes, NPC sheets and test dummies skewing the numbers. The row stays in the table, greyed, so you can put them back, and nothing about their own Feats or points changes. Like everything on this tab it is worked out fresh each time and stored nowhere, so it resets when you close the Registry

### v1.4.4
- **A Feat withheld by a hidden Category or Type now says so, and says which one.** The offending chip on the Registry row turns red, goes dashed and grows an eye-slash, with a tooltip telling you where to untick it — so you can audit by scrolling instead of holding the Taxonomy tab in your head. Same marking on the Curation queue's Category chip
- **Hidden Categories and Types are marked in the filter rails**, in the Registry and in a GM's own Feats window: the entry dims and carries an eye-slash at the right edge. Players never see a hidden entry there at all, so this is GM-only by construction
- The Taxonomy tab's lit eye changed from gold to the module's withheld-red, so one colour means one thing across the module

### v1.4.3
- **The Statistics tab now says what "Requirement kinds in use" is counting.** It counts what you authored on each Feat, and while Rule Automation is on it says so and points you at the reachability audit — which is where the rule's demands are actually reported. The bar was always about authorship; nothing on screen said so, and with the rule on a low Investment count looked like the panel had missed it
- **Fixed a Feat being counted as authoring an Investment requirement when it does not.** An investment row left with no Category, or a count of 0, produces no requirement anywhere in the module and Rule Automation correctly derives right past it — but the Statistics bar still counted it. Three readers of the investment chain, one filter, and this one had drifted. Your Investment figure may drop slightly as a result, and the smaller number is the honest one

### v1.4.2
- **Categories and Types can be hidden from players.** A checkbox on each row of the Taxonomy tab withholds every Feat filed under that Category, or carrying that Type, from the player catalog, and drops the entry from their filter rail. You still see it and can still file into it — the row simply dims and its eye lights up. A Feat a character already owns stays in their My Feats either way
- Note that hiding a **Type** withholds a Feat even when its other Types are visible: a Feat tagged both Combat and Downtime disappears the moment Downtime is hidden. That is deliberate, so a Type can be used to withdraw a cross-cutting slice of the catalog in one move
- **Retuned the seeded Investment by Level curve** to 0 · 1 · 2 · 4 · 7 · 8 · 9 · 12 · 13 · 14 for Levels 1–10, a smoother ramp with the old jump between Tiers 2 and 3 flattened out. **Worlds that have already saved an Automation curve keep theirs** — the new numbers reach new worlds, worlds that never opened the tab, and the Reset to defaults button. A single Level 10 Feat now needs a Category of 15 Feats rather than 17, which the Statistics reachability panel reports

### v1.4.1
- **Requirements are now visible at a glance in the Feat Registry.** Every row on the Feats tab carries the same "Requires" line the players see, so you can audit a whole chain by scrolling instead of opening each Feat in turn. The chips are neutral — there is no character here to be measured against — and the Feat's own Level is left off, since the row already shows it
- **That line includes what Rule Automation adds**, exactly as the table will see it, so a derived investment requirement is part of the scan and not something you have to open the Feat to find
- **Advanced expressions are no longer shown to players in their own syntax.** A Feat gated on `traitAtLeast:agility:2 AND hasDomain:Blade` used to print exactly that on the requirement chip; it now reads "Agility 2 and Domain: Blade". Every atom the picker offers is covered, and an atom the module does not recognise is still shown as you typed it rather than swallowed
- **"or" is now spelled out in requirements that accept any one of several things.** A Feat needing either Expert: Heavy Armor or Expert: Light Armor used to list them separated by a comma, which read as needing both. Same fix in the player's Feats window and in the Registry
- **Type and Category filters collapse** in a character's Feats window, as they already did in the Registry, and stay how you left them
- **"Only feats I qualify for" moved up**, directly under the Level range — the two are read together
- **Feat Points per Character has one home again.** The formula was on the module's settings page *and* on the Registry's Points tab — the same world value with two editors, one writing immediately and one waiting for Save, and no way to tell which was the real one. It now lives only on the Points tab, next to its live preview. The value itself is untouched
- **The player's filter rail no longer forgets itself.** Ticked boxes, the Level range and the search text survive a re-render (acquiring a Feat, or the GM saving the Registry); previously the rows stayed filtered while the rail came back blank

### v1.4.0
- **New Automation tab in the Feat Registry**, for rules that derive requirements across the whole catalog instead of you typing the same one onto every Feat
- **Default Investment by Level.** Switch it on and a Feat asks the character to already own a number of Feats in that same Category, taken from an editable Level table. Nothing is written into your Feats — switch the rule off and the catalog is exactly as you authored it
- **General is never affected**, and neither is an uncurated Feat: General is the Category a Feat sits in before you have invented a filing system, so gating its own entry point would make it unusable. The tab states this, along with every other exemption
- **A Feat that already carries its own investment rows keeps them** and the rule stands aside. The one exception is a row that says exactly what the rule would — that Feat is adopted by the rule and the redundant row is cleared, so it follows the table if you retune it later instead of quietly freezing at its old number
- **The Feats tab and the Curation editor both tell you what the rule is doing** to the Feat in front of you: what it will add, that your own row replaces it and what it would have asked instead, or — while a Feat is still uncurated — what filing it under a Category is about to add. Curation is where that matters most, since choosing the Category is the act that switches the rule on for that Feat
- **Any single Feat can opt out** with "Ignore Rule Automation", on the Feats tab or in the Curation editor. Exempt Feats carry a marker chip so you can find your exceptions again
- **Automation reach, in Statistics → Coverage gaps.** Answers whether the curve is satisfiable at all: a Level 7 Alchemy Feat needing 10 invested is unreachable by anyone if Alchemy holds only six Feats at that Level or below. Each finding names the Category, the Level, what it needs, what exists, and jumps you to the Feats it blocks

### v1.3.3
- **The uncurated badge now sits only on the Curation tab.** It is a call to action, and Curation is the tab that answers it — Feats lists those Feats, Curation is where you clear them
- **Filter rails are ordered the same way everywhere** — search, Level, Type, Category, then the switches — in the Feat Registry's Feats tab and in each character's Feats window. Nothing else about them changed

### v1.3.2
- **Add category requirement works on the Curation tab.** It did nothing at all, with nothing in the console — the button could not tell which Feat it was editing once it was sitting on Curation rather than on Feats. Three more controls were dead the same way and are fixed with it: removing an investment row, removing a prerequisite chip, and the chips failing to redraw after you dropped a Feature onto the reference block
- **The uncurated badge now sits on the Curation tab too**, beside the one on Feats, and both always show the same number

### v1.3.1
- **The Curation queue lines up.** Every row is a button, and Foundry pins buttons to a fixed one-line height — so a row carrying a name above its chips was cropped, spilled over its neighbours and shoved its own text back across the icon. Rows now size to their content
- **Table headers are readable again.** The Daggerheart system paints a table's header row solid gold in dark mode and solid dark blue in light mode, and the header text was landing pale-on-gold one way and dark-on-dark the other. The Statistics grids and the character ledger now use a deep gold band of their own, legible in both themes

### v1.3.0
- **Curation tab** — a queue of every uncurated Feat beside a single-feat editor holding only the fields you actually set while sorting a catalog: Level, Category, Types, both descriptions, prerequisite Feats, Trait minimums and Category investment. The rarer ones (Hide from players, resource minimums, Class / Subclass, the raw expression) are one click away under **More fields**. The full description is shown next to the teaser box on purpose — reading the Feature is how the teaser gets written
- **File saves immediately** — filing a Feat writes that one Feat straight to your world, so a long curation pass can never be lost and you never curate the same Feat twice. It writes *only* that Feat: sources, taxonomy and the point formula are still working copies and still need **Save**
- **Choosing a Category no longer makes a Feat vanish mid-edit** — it stays in the queue, marked as no longer outstanding, until you File it. **Skip** moves on without saving and wraps around, so a Feat you passed over is reachable again
- **Unsaved-changes prompt** — closing the Feat Registry with unsaved work now asks: Save, Discard, or Keep editing. Previously the window closed silently and the work was gone
- **Reset no longer unregisters a dropped Feature** — *Reset this feat's metadata* and *Unregister* were one action, which deleted the registry entry either way. Harmless for a Feat that came from a compendium, since it is rediscovered on the next render, but for a Feature dragged in individually the entry **is** the registration, so a reset removed it from the module. The two are now separate verbs, and both confirm by name
- **Filing a Feat no longer re-indexes every source pack** — the registry drops its pack cache only when the source list itself changed
- **Downtime's default icon** is now `fa-fire-burner`. Worlds still carrying the seeded `fa-campground` are updated automatically; an icon you changed yourself is left alone

### v1.2.0
- **Statistics tab** — three panels that derive everything from the registry and your characters and store nothing:
  - *Catalog shape* — a Category × Level heat grid with a Type toggle, plus curated / uncurated / hidden / standalone / unresolved counters. Clicking a cell opens the Feats tab filtered to exactly that cell
  - *Coverage gaps* — Categories and Levels with nothing written for them, which requirement kinds the catalog leans on, which Traits your requirements actually ask for, and prerequisites pointing at a Feat that is no longer registered
  - *Table adoption* — a per-character point ledger, most-taken Feats, and a recent-acquisitions log built from timestamps already stored
- **Statistics can be switched off** — a world setting hides the tab entirely, in which case nothing is computed at all
- **Fixed: "Other Feats or Features" showed raw UUIDs** — the named chips and the search are now the interface; the comma-separated list is still the source of truth but sits under a collapsed *Edit raw list*, and a dropped Feature now lands anywhere in the block rather than only on that hidden field
- **Fixed:** Classes / Subclasses clipped into the requirement block above it

### v1.1.1
- **Prerequisite search** — *Other Feats or Features* gains a type-ahead over every Feature the registry knows about, so a prerequisite can be named without pasting a UUID
- **Fixed:** the first *Investment in Category* row no longer reserves empty space for the connector it does not have; the count and remove controls now line up down the list
- **Fixed:** requirement chips in the registry rendered flush against each other

### v1.1.0
- **General is a Category, not a Type** — a Type could never lift a Feat out of uncurated, so tagging something *General* left it tagged and still invisible to players. General is now a fixed Category that cannot be renamed or deleted. Existing worlds are migrated: General-typed uncategorised Feats are filed under it and the Type is stripped everywhere
- **Re-sync** — per Feat or for the whole registry, rewrites each owner's copy from its source, keeping the item's identity and sheet position so nothing is revoked or reordered. Content *removed* from the source is genuinely removed rather than merged back in. Counts and confirms before writing
- **Edited Features no longer show stale text** — the enriched-description cache is dropped when a Feature changes, and open catalogs re-render
- **Investment in Category gains AND / OR** per row, with AND binding tighter — the same precedence as the expression grammar. A chain reports as one requirement, not one per row
- **Consistent ordering everywhere** — General first then alphabetical for Categories, alphabetical for Types, across both filter rails, the curation dropdowns and the Taxonomy tab
- **Requirement references render as named chips** that open their source item
- **Only the Sources drop zone registers a Feat** — dropping a Feature while curating no longer adds a source behind your back
- **Registry polish** — collapsible Category / Type rail sections, a persistent Sources search, a lazily loaded full-description panel beside the short-description field, and chips, classes and the tab badge repainting on edit instead of lagging a re-render behind
- Adds a versioned migration runner: a migration that fails leaves the version alone and is retried on the next load rather than half-applying and being forgotten

### v1.0.0
- Initial release — Feature items become **Feats**: GM-curated abilities untied to any Domain, bought with Feat Points from a filterable catalog opened by a badge next to Level on the character sheet
- **Feat Registry** — register a compendium, or drag in individual Features. Set Category, Level, Types, a short description, structured Requirements and a free-text expression escape hatch. Feature items are never modified, so locked compendia work untouched
- **Feat Points** from a world formula (`@level`, `@tier`, `@prof`) plus a per-character GM adjustment
- **Player catalog** with a filter rail, a *My Feats* tab, per-requirement pass/fail chips, and full descriptions loaded on demand
- **GM controls** — grant free or charged, revoke, a point stepper, and a *Hide from players* flag for Feats that exist before the table should find them
- An acquired Feat is embedded as an ordinary Feature and appears in the character sheet's **Features** tab, with its actions, effects and resources working normally

## License

MIT — see [LICENSE](LICENSE).
