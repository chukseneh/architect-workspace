# NEXUS AI: demo runbook (5-minute visual presentation)

**Where the demo fits:** your audience came to understand what changed, not to watch software run,
so the 5-minute talk **has no live demo and doesn't need one**. Slide 4 already shows a
real audit-log entry. Run the demo only if (a) the host gives you extra time, or (b) someone asks
"can I see it run?" during the 2-minute Q&A. In Q&A, pick **one** action (Action A is best). Don't
run all four.

**Safety:** everything below runs on your own laptop against **sample data**, through the local dev
servers. Nothing touches production, the VPS or any NHS system, and no production changes are needed.
The only outside call is to the Anthropic API (forecasts and simulations), which uses your own API
key and costs a small amount per run. Running a cycle or recording a review **adds entries to your
local `backend/data/trust-log.jsonl`**. That file is gitignored and append-only. Don't edit or delete it.

---

## Starting state (set up 30 minutes before)

| Check | How (PowerShell) | Expected |
|---|---|---|
| API key present | `if ($env:ANTHROPIC_API_KEY) { "set" } else { "MISSING" }` | `set`. **Never** print the key itself, especially while sharing your screen. |
| `uv` available (runs the NHS sample-data server) | `uv --version` | A version number |
| Backend built and running | In `backend\`: `npm run build`, then `npm start` | A JSON log line with `"event":"server_started"` and port 3001 |
| Frontend running (Action D only) | In `frontend\`: `npm run dev` | Vite prints `http://localhost:5173/` |
| Prepared commands | Save the three PowerShell blocks below as `demo.ps1` **outside the repo** | Paste them, don't type them |
| Screen | Terminal font at 20pt or more, browser zoom 125%, notifications off (Focus Assist on), other tabs closed | Readable from the back of the room |
| Backup | Screenshots from your final rehearsal open in a second window (see "Backup plan") | One Alt+Tab away |

**Safe sample data:** 20 real ICB names with sample figures in
`nhs-ops-status/central_data_sample.json`. The ambulance and community feeds are fixture-backed mock
clients. The dashboard's two regions are fixed demo values in `frontend/src/App.tsx`. There is no
patient-level data anywhere in the demo.

---

## Action A: one live run, about 45 s (the best single action)

```powershell
$body = @{ icbNames = @("NHS Greater Manchester ICB","NHS West Yorkshire ICB","NHS Kent and Medway ICB"); since = "2026-01-01T00:00:00Z" } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/decision-cycle/run -ContentType "application/json" -Body $body -TimeoutSec 120
$r | Select-Object outcome, totalDurationMs, budgetMs, withinBudget, transactionId
```

- **Say before:** "This is slide 3 running for real: three regions pulled in, checked and forecast, then logged."
- **Do:** paste and run. You'll wait roughly 10–25 s, so say the next line *while it runs*.
- **Say during the wait:** "The budget is one hour. What you're waiting for is the system's part. The person's part comes after."
- **Expect to see:** `outcome : success`, `withinBudget : True`, `budgetMs : 3600000` and a `totalDurationMs`
  in the tens of thousands of milliseconds. Earlier logged runs took 5.8 s for 2 regions and 13.1 s for 5.
  **Read out the number on screen, not an old one.**
- **Say after:** "That's system time. Whether a *person's* decision gets under an hour is what the trial on my last slide would measure."

## Action B: the log entry that run just wrote, about 20 s

```powershell
Get-Content backend\data\trust-log.jsonl -Tail 1
```

- **Say before:** "And here's the entry it wrote, the same kind as on slide 4."
- **Expect to see:** one JSON line with `"processName":"runDecisionCycle"`, the matching `transactionId`,
  `"withinBudget":true`, `stepTimings`, `previousEntryHash` and `entryHash`.
- **Say after:** "Each entry carries a fingerprint of the one before it, so editing history shows up."
  (Don't claim the whole file verifies clean. See the rehearsal checklist, Q5.)

## Action C: the person checks a flag, about 40 s

```powershell
$pending = (Invoke-RestMethod -Uri http://localhost:3001/api/reviews/pending -TimeoutSec 15).pending
"$(@($pending).Count) flags waiting for review"
@($pending)[0] | ConvertTo-Json -Depth 5
```

- **Say before:** "This is the new step from slide 2: the figures it wasn't sure about, waiting for a person."
- **Expect to see:** a list of pending flags, each with a `flagId`. The list may be empty if every flag was
  already reviewed. If it's empty, say "nothing waiting for review right now" and stop there.
- **Optional, only if rehearsed:** record a decision on the first flag:
  ```powershell
  $flag = @($pending)[0].flagId
  $d = @{ flagId = $flag; reviewer = "Demo reviewer"; decision = "confirmed_uncertain"; note = "Live demo" } | ConvertTo-Json
  Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/reviews/decisions -ContentType "application/json" -Body $d -TimeoutSec 15
  ```
  Expect HTTP 201 the first time. Running the same command again is a safe replay (200, no duplicate).
- **Say after:** "A named person, a decision, a log entry. Running it twice doesn't record it twice."

## Action D: the "what if?" simulator in the browser, about 45 s

- **Say before:** "Before the manager opens surge beds, they can ask what it's likely to change."
- **Do:** at `http://localhost:5173/`, in the What-if simulator panel, choose **NHS South East London ICB**,
  leave **Primary driver** as it is, set **Scenario to test** to *Open surge beds*, and press **Run simulation**.
- **Expect to see:** the button reads "Simulating…" and is disabled, then current vs projected level,
  a confidence figure, the assumptions it made, a transaction ID, and the standing "Advisory only" note.
  This is a live model call, so the result can differ from rehearsal.
- **Say after:** "Advisory only. It suggests, the person decides."

---

## Recovery path (recover in under 15 s, or move on)

| Symptom | Likely cause | What to do on stage |
|---|---|---|
| `502` or an error alert in the simulator | API key missing or invalid, or the model provider timed out | Say "That's the failure path: it tells you rather than guessing," then show the backup screenshot. |
| `data_processing_error` / 502 from the run | `uv` or Python couldn't start the sample-data server | Don't debug live. Show the backup screenshot. |
| `400` | Typo in the request | Re-paste from `demo.ps1`. |
| Connection refused | Backend not running | Alt+Tab to the backup. Restart after the session, not on stage. |
| Nothing after 60 s | Network | Ctrl+C, then show the backup. Each source call has its own timeout. |

## Backup plan (prepare during the final rehearsal)

1. Run Actions A–D once and screenshot each expected outcome. Keep the screenshots in a local folder,
   **not** committed.
2. If anything fails live, say: **"Let me show you the run from my rehearsal instead,"** open the
   matching screenshot, and give its date and time honestly.
3. If there's no screen at all, stay on slide 4. It's a real log entry, and it's enough to answer "did it run?"

## Afterwards

- Stop both dev servers (Ctrl+C in each window).
- New trust-log entries are local and gitignored, so there's nothing to clean up in git. Don't delete them.
- Don't commit screenshots, terminal output or `demo.ps1`.
