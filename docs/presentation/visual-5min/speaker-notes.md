# NEXUS AI: 5-minute visual presentation, speaker notes (presenter only)

**Deck:** [presentation.html](presentation.html). These notes never appear in the audience view.
**Speaking time:** 5:00 (300 s). **Q&A:** separate, 2:00.
**Presenter and owner:** Chukwuemeka Eneh, presenting alone, so there are no handoffs.
**Audience:** a room that needs to understand what changed about your work, not watch software run.
That's why the talk shows the change (slide 2) and the proof (slide 4) as pictures, with no live demo.
**Purpose:** to convince the audience that the build works. Slide 4 carries that, so give it the
full 80 seconds and keep the "what it doesn't prove yet" lines. Admitting the limits is what makes
the rest believable.
**Visual style and theme:** professional: high-contrast light slides, one accent colour for the
system (teal) and one for the person (orange), and no decoration.

**Keys:** → / Space / PageDown next · ← / PageUp back · **S** start/pause timer · **R** reset timer ·
**T** contents · **F** full screen (Esc leaves the fallback mode) · Home / End first / last slide.

**The timer** shows elapsed time out of 5:00. It turns **amber** once you're past the planned end of
the slide you're on, and **red** after 5:00. Amber means move on now.

| # | Slide | Budget | Ends by |
|---|---|---|---|
| 0 | Title | 0 s (up before you start) | — |
| 1 | The problem, shown | 40 s | 0:40 |
| 2 | Before and after | 60 s | 1:40 |
| 3 | How the workflow runs | 70 s | 2:50 |
| 4 | Evidence | 80 s | 4:10 |
| 5 | The next step | 50 s | 5:00 |
| 6 | Questions | Q&A, 2 min | — |

The script is about **620 words**: roughly 4:20 at 145 words a minute, which leaves about 40 s for
the silences written in below. **The silences are part of the argument.** Each slide is built to be
read before you explain it.

---

## Slide 0 · Title (on screen while you're introduced)

- Don't read it. If nobody introduces you, one line: "I'm Chukwuemeka Eneh, and this is what changed in my build."
- Press **S** on your first word and **→** in the same breath.

---

## Slide 1 · The problem, shown: 0:00–0:40

**Cue:** advance, then say **nothing for three seconds**. Let them find the person in the middle and
see that no line reaches them.

> This is the on-call operations manager for an NHS region. Several times a day they have to pick
> one of these four: open surge beds, bring in staff, speed up discharges, or divert ambulances.
> *(point to the orange chips)*
> The facts behind that choice sit in nine systems. *(sweep a hand round the ring)* Not one of
> these lines reaches them. Someone has to fetch each one by hand.
> My project brief puts that at about **three hours per decision**. That's a stated baseline from my
> requirements, not something I've timed.

- Say "my project brief puts that at". Never say "it takes". The badge on screen says *not measured*.
- This slide is a **diagram, not a screenshot**. A real photo or screenshot of the current state
  (a whiteboard, a spreadsheet, an email chain) would be stronger. **Needs your input:** if you have
  one you're allowed to show, swap it in.
- **Transition →** "So here's the same decision, before and after."

## Slide 2 · Before and after: 0:40–1:40

**Cue:** advance and point at the dark task bar first. Everything on this slide is that one task.

> Same task both times: decide which lever a region needs in the next four to twenty-four hours.
> *(left column)* Before, a person does all five steps.
> *(right column, top three)* After, these three are gone from the person's day: collecting,
> lining up and forecasting. The system does them.
> *(bottom grey row)* So is "explain it later from notes". The audit log is the record now.
> *(pause, then the orange row)* And one step is **new**: the system flags any data it's unsure
> of, and a person checks it before it counts. *(the "Decide the lever" row)*
> What doesn't change is this. **The person still decides.**

- The checklist asks you to *say which steps disappeared and which one is new*. That's the two
  sentences starting "After…" and "And one step is new".
- Don't call the flagged-data check "extra work". It's what lets you trust the other three steps going away.
- **Transition →** "Here's what one run actually does."

## Slide 3 · How the workflow runs: 1:40–2:50

**Cue:** walk the boxes left to right with your hand, one box per sentence.

> One run. **It starts when someone asks**, for the regions they choose. There's no schedule yet.
> It pulls four sources: GP, NHS central data, ambulance and community care, all on sample data today.
> It checks every figure, and anything doubtful is held for a person.
> It forecasts pressure for each region, four to twenty-four hours ahead.
> *(orange boxes)* Then it stops at a person, twice. First, a named reviewer confirms or dismisses
> each flag, and that decision is logged. Then the person decides the lever, and they can test
> "what if?" first.
> *(dashed box)* I'll be straight about this one. The single recommendation, with its reasoning and
> confidence, is built and tested, but it isn't part of this run yet.
> *(red box)* It never makes a clinical decision and never acts on its own.
> *(dark rail)* And every step writes to the audit log.

- **Trigger:** in code, a request to the `/api/decision-cycle/run` endpoint. Don't say "endpoint" out loud.
- The amber tag on box 6, "Decision not yet logged", is accurate. The system records flag reviews,
  but it doesn't yet record which lever the person chose.
- **Transition →** "So did it actually run? Here's the log."

## Slide 4 · Evidence: 2:50–4:10

**Cue:** advance, then **four seconds of silence**. The big numbers are the slide.

> This is a real entry from the system's audit log, from the twenty-third of October. Five regions,
> **thirteen point one seconds**, against a budget of one hour. *(point to the bar)* That green
> sliver is how much of the hour it used.
> Each step is timed: pulling the data took under two seconds, and the forecasts took the rest.
> Every entry carries a transaction ID and a fingerprint of the entry before it.
> *(right column, top to bottom)* What this proves, and what it doesn't:
> It ran live, but on **sample data**, not NHS data.
> I also ran twenty regions in under twenty seconds once. That's in my commit history, but that
> entry isn't in today's log file, so I'm calling it demonstrated once.
> The automated tests pass. I re-ran them on the fourth of November.
> *(orange card, slow down)* And this is the important one: it's the **system's** time. How long a
> *person's* decision takes with this is still **measurement pending**.

- Numbers and where they come from:
  - **13,139 ms, 5 ICBs, within budget, 2026-10-23 04:41:57 UTC, transaction `d287aa74…`:**
    `backend/data/trust-log.jsonl` (gitignored, local).
  - **19.7 s, 20 ICBs:** commit `39b79ea` (2026-09-17) message. That entry is **not** in the current log file.
  - **Tests:** re-run 2026-11-04. Backend 249 total, 248 pass, 1 skipped (pre-existing), 0 fail;
    frontend 31 pass.
- Never say "decisions in thirteen seconds". Say "the system's part took thirteen seconds".
- **Transition →** "Which brings me to the decision I need to make next."

## Slide 5 · The next step: 4:10–5:00

**Cue:** read the question in the title aloud. It's the only slide where you say the title word for word.

> The next decision is this: is it ready for a timed trial with a real operations team?
> What settles it is simple: the **same decision**, timed with and without NEXUS, with both times
> taken from the audit log.
> Three things come first. *(dashed cards)* Join the recommendation to the run, point the dashboard
> at live runs (it shows two fixed demo regions today), and log the person's decision so the clock
> stops at a real decision.
> *(orange card)* The pass mark is under an hour per decision. Under it, we pilot. Over it, the log
> shows which step is slow.
> *(stop, then advance to Questions)*

- Everything on this slide is **planned**. Nothing here has been agreed with an NHS organisation.
- If you're at amber when you arrive here, cut the three cards to "Three things come first, listed
  here" and go straight to the pass mark.

## Slide 6 · Questions (2 min, separate)

- Leave it up. The three tags restate the honest position. Answers are in
  [rehearsal-checklist.md](rehearsal-checklist.md).

---

## Pronunciation and terms

| Say | How | Note |
|---|---|---|
| NEXUS | **NEK**-suss | |
| ICB | eye-see-**bee** | Integrated Care Board. On stage, "region" is enough. |
| REQ-014 | "requirement fourteen" | Only if asked where the three hours comes from. |
| 111 | "one-one-one" | |
| A&E | "A and E" | |
| 13,139 ms | "thirteen point one seconds" | Don't read milliseconds aloud. |
| 3,600,000 ms | "one hour" | |
| `d287aa74` | don't read it | Point to it: "a transaction ID". |

## Jargon to swap before you say it

| Tempting | Say instead |
|---|---|
| trust spine / immutable log | "every step is written down, chained to the one before" |
| ingestion | "pulling the data in" |
| uncertainty flagging | "it flags figures it isn't sure of" |
| decision cycle | "one run" |
| endpoint / POST | "when someone asks it to run" |
| leverage, end-to-end, transformative | delete |
