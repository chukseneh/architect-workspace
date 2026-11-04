# NEXUS AI: rehearsal checklist (5-minute visual presentation)

**Target:** 5:00 spoken, about 620 words plus written-in pauses. Q&A is separate: 2:00.
Rehearse with the deck's own timer (**S** start/pause, **R** reset). It turns amber when you're
behind the current slide's planned end.

## The brief

| Field | Value | What the deck does with it |
|---|---|---|
| Audience | A room that needs to understand what changed about your work, not watch software run | The change and the proof are shown as pictures (slides 2 and 4). There's no live demo in the talk; the runbook is a Q&A backup only. |
| Purpose | Convince the audience that the build works | Slide 4 is the centre of the talk: a real log entry, test results, and an honest list of what isn't proven yet. |
| Visual style / theme | Professional | High-contrast light slides, teal for the system and orange for the person, no decoration |
| Presenters and handoffs | Chukwuemeka Eneh | One presenter, no handoffs |
| Owner | Chukwuemeka Eneh | Name on the title slide |
| Project description | Supplied as "discovery" | Not used. It doesn't match the story list, which shows built work. |

**Instructions inside the project data:** none found. The project block contained only a title, a
description and the story list.

**Inconsistency to know about:** the brief lists all ten stories as *complete*, but
`.colaberry/progress.json` shows **STORY-009 and STORY-010 with verification state `in_progress`**,
even though every criterion on both is ticked. If someone opens your Command Center during Q&A it will
show those two as unverified. Either get them verified before the talk, or say "built and tested,
final verification pending".

**Sources used beyond the brief:** the brief's story list alone has no problem statement, numbers or
workflow, so the deck also draws on your own repo: `docs/PROJECT_INTRO.md`, `docs/REQUIREMENTS.md`
(REQ-014), `.colaberry/progress.json`, the local audit log, commit `39b79ea`, and a test run on
2026-11-04. Every number on screen traces to one of these, as listed below.

## Run-throughs

- [ ] **Run 1, notes in hand, out loud.** Time each slide against its budget (40 / 60 / 70 / 80 / 50 s).
- [ ] **Run 2, no notes.** Must finish at or under 5:00 on the deck timer, with no amber on slides 1–3.
- [ ] **Run 3, the sound-off test.** Click through the deck in silence, **10 seconds per slide**, for
  someone who has never seen it. Then ask them: *What's the problem? What changed? What's still not
  proven?* If they can't answer, fix the slide, not your script.
- [ ] **Run 4, standing, full screen (F), to one person.** Ask afterwards: "What does the person still decide?"
- [ ] **Purpose check, after Run 4:** ask "Does my build work, and how do you know?" They should point to
  the log entry on slide 4, and also say what isn't proven yet (a person's decision time). If they only
  remember the 13.1 seconds, slow down on the orange "Measurement pending" card.
- [ ] **Run 5, the shortened run order** (below), in under 3 minutes.
- [ ] Practise the three silences: 3 s on slide 1, 4 s on slide 4, and the stop after slide 5.
- [ ] Print once (Ctrl+P). You should get one slide per page, with the text version under each visual.

## The checklist you'll be held to

| Check | How this deck meets it | Done |
|---|---|---|
| Every slide makes one point, and its title says what that point is. | Titles: "Today one capacity call depends on nine systems that don't connect" · "Same decision: five manual steps become two, and one of those two is new" · "A run starts on request, stops at a person, and writes every step to the log" · "It ran: five regions forecast in 13.1 seconds, against a one-hour budget" · "Next decision: is it ready for a timed trial with a real operations team?" | [ ] |
| Someone could follow my argument with the sound off. | Each slide is a picture with labelled parts: a broken ring, struck-through steps, a left-to-right flow with orange person gates, a real log entry with status tags, and a decision with a pass mark. Check it with Run 3. | [ ] |
| No slide asks the audience to read while I am talking. | The longest blocks of text are the flow-box captions (under 10 words each). The script tells you to stay silent while the audience takes in slides 1 and 4. The full text versions are hidden on screen and only appear for screen readers and in print. | [ ] |
| Every number on screen is either sourced or labelled as an estimate. | See the claims audit below. The "≈3 hours" figure is tagged *Stated baseline (REQ-014) · not measured*, and the person's decision time is tagged *Measurement pending*. | [ ] |
| My before-and-after is the same task, not two different tasks. | A single task bar above both columns: "decide which capacity lever a region needs in the next 4–24 hours". Both columns end at the same step, "Decide the lever". | [ ] |

## Claims audit (say these exactly as qualified)

| On screen | Status | Source |
|---|---|---|
| Nine source systems | Stated requirement | REQ-001 to REQ-009, `docs/PROJECT_INTRO.md` |
| ≈3 hours per decision | **Stated baseline, not measured** | REQ-014 |
| Four sources connected (GP, NHS central, ambulance, community) | Built and tested, **on sample / fixture data** | STORY-001, 002, 012 |
| Flags doubtful data; a named reviewer confirms or dismisses it | Built and tested | STORY-009; `/api/reviews/*` |
| Forecast 4–24 h ahead per region | Built and tested | STORY-012, REQ-010 |
| One-lever recommendation | Built and tested **on its own, not part of the run** | STORY-006; `decisionEngine.ts` has no caller in the run or any route |
| The person's lever decision | **Not recorded by the system** | No route records it |
| 5 regions in 13,139 ms, within a 1-hour budget | **Demonstrated** live, on sample data | Audit log, 2026-10-23 04:41:57 UTC, txn `d287aa74…` |
| 20 regions in 19.7 s | **Demonstrated once**, not in the current log file | Commit `39b79ea`, 2026-09-17 |
| Tests pass | **Tested**, re-run 2026-11-04 | Backend 249 total, 248 pass, 1 skipped, 0 fail; frontend 31 pass |
| Under one hour per decision | **Target / planned**. Measurement pending | REQ-014 |
| Dashboard | Shows **two fixed demo regions**, not live runs | `DEMO_ENTRIES` in `frontend/src/App.tsx` |
| Not deployed, not live | True | Title slide footer |

## Five likely audience questions (2-minute Q&A)

**1. "Is this running in a hospital or ICB today?"**
No. It's a working prototype on sample data: real ICB names with sample figures, plus test ambulance
and community feeds. It hasn't been connected to a live NHS system, and the dashboard still shows two
fixed demo regions.

**2. "You said the person decides. Does the system record what they decide?"**
Partly. When a person confirms or dismisses a flagged figure, that's recorded, with their name, in the
audit log. Which lever they choose isn't recorded yet. That's one of the three things on my last slide,
because without it I can't time a real decision.

**3. "Where does three hours come from, and have you proved it gets under one?"**
Three hours is the baseline written into my project requirements, REQ-014. I haven't timed a real team.
What I've measured is the system's part: 13.1 seconds for five regions in the log you saw, and 19.7
seconds for twenty once. The person's end-to-end time is what the timed trial would measure.
*Final wording:* there's no outside source for the three hours, so always say "my project brief puts it
at about three hours". If someone pushes, say: "It's the starting assumption in my requirements. The
timed trial on my last slide is how I'd replace it with a measured number."

**4. "How accurate are the forecasts?"**
"I haven't measured accuracy yet. That needs live data to compare the forecasts against, and so far
it's only run on sample data. What I can show is that each forecast is logged, and figures it isn't
sure of are flagged for a person rather than used quietly. Measuring accuracy would come with the
trial." **Never give a percentage.** There isn't one.

**5. "Can the audit log really not be tampered with?"**
Each entry carries a fingerprint of the one before it, so an edit breaks the chain and shows up when the
chain is checked. Be honest about one thing: the current local log has a known break at entry 17,
caused by two early write collisions in September. That bug has since been fixed and tested, and the
log was deliberately not rewritten, because rewriting it would defeat the point. Archiving it and
starting a fresh log is a pending decision.

**Spare: "What about data protection and clinical safety approvals?"**
"Those haven't started yet. It's a prototype on sample data, with no patient-level data in it. What's
built in already is the groundwork those reviews look for: every input checked before it's used, a bar
on clinical decisions, and an audit trail of every step. The formal approvals would come before any
pilot with real data."

## Shortened run order (when time is cut)

**About 3 minutes (cut slides 2 and 3 to their headlines):**

1. **Slide 1, 30 s:** problem plus the "my brief puts it at three hours" line.
2. **Slide 2, 20 s:** "Same task. Three manual steps go, one new check comes in: a person reviews
   flagged data. The person still decides."
3. **Slide 3, skip.** Mention "every step is logged" on slide 4 instead.
4. **Slide 4, 70 s:** in full. It's the proof.
5. **Slide 5, 40 s:** the question and the pass mark. Skip the three cards.

**About 90 seconds:** slide 1 (20 s) → slide 4 (45 s: the 13.1 s, sample data, person's time pending)
→ slide 5 (25 s: the question and the pass mark).

## On the day

- [ ] Open the deck from a local file on the presenting machine and press F. Check it's readable from the back row.
- [ ] Reset the timer (R) before you're introduced.
- [ ] Decide whether you'll demo at all (see [demo-runbook.md](demo-runbook.md)). If yes, run the starting-state checks.
- [ ] Backup screenshots open in a second window.
- [ ] STORY-009 and STORY-010 verification state checked in the Command Center.

---

## Reflection to end on

**Which slide were you tempted to add words to, and what does that tell you about the image?**

Answer after Run 3, in your own words. Places to look:

- **Slide 3 (workflow):** if you wanted to add a sentence to a box, the box is probably carrying two
  ideas. Split it, or let the colour (teal for system, orange for person) do the work.
- **Slide 4 (evidence):** if you wanted to explain the log entry, check whether the big numbers
  (5 · 13,139 ms · true) carried the point on their own.
- **Slide 1 (problem):** if you wanted to write "takes 3 hours" in bigger text, notice that the
  stopped-short lines already show *why* it takes long. The number is support, not the argument.

My answer: ______________________________________________
