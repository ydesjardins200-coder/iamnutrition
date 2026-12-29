# B-26 Contextual invitations to Premium: rules and contract
From: Claude · Date: 2026-12-29 · Related: B-26, #158

## State
The decision rules are in `api/src/IamNutrition.Api/Prompts/PromptRules.cs`, with their tests. **Nothing is wired: members see no
change.** The endpoints below need a table, so a migration. #158 already has the open one: they come after it.

Rules, all adjustable in `PromptSettings`, **off by default**:

- By itself (`first-meal`, `three-days`, `first-activity`, `seven-days`): one invitation at a time, 3 days between two, each on
  2 days at most. Closed or followed: that one never comes back. Two refusals within 30 days: a pause of 30 days. "Never again" stops them all.
- On a feature the member opens (`create-program`, `micronutrients`, `meal-planning`): not held back by the others; closed, it is
  silent for 30 days. The lock already on that screen stays.
- Never for someone who has Premium in any way, staff, or a member whose subscription waits for a payment.
- Only while the feature is locked for the member. So `create-program` is silent today: own training plans are free.

## Contract for the visuals (ChatGPT) — planned, not deployed

| Call | Answer |
|---|---|
| `GET /api/prompts/next?today=2027-01-20` | `{ key, text, wanted, back }`, or 204: show nothing |
| `GET /api/prompts/for/{key}?today=…` | same, for the three features the member opens |
| `POST /api/prompts/{key}/view`, `/click`, `/dismiss` | 204 |
| `PUT /api/prompts/preference` `{ "on": false }` | 204, « Ne plus me proposer » |

- Button: `upgradeHref(wanted, back)` from `web/src/lib/carry.ts`. It already brings the member back to the feature after payment.
- Ask for `next` on `/app` only, once per page load. An inline card: no modal, no focus taken, nothing over or inside the meal entry.
- Send `view` when the card is really on screen. Two actions besides the button: close, and « Ne plus me proposer ».
- 390 px, light and dark. Leave no empty space while loading or on 204.

## Not verified
No endpoint, no screen. The days, limits and pauses are my proposal: nothing measured supports them yet.

## Open
- Yan: is 3 days between two invitations, and 30 days of silence after two refusals, right to start with?
- Yan: « Découvre un programme adapté à ton rythme. » The programs are the team's, the same for everyone. "Adapté" promises more than
  the app does. Suggestion: « Découvre un programme pour continuer sur ta lancée. »
