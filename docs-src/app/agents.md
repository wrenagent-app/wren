---
route: app/agents
title: Agents
---
An agent has a name, a goal, a status (active, paused or archived), an optional schedule and a log of notes.

## Schedules

| Schedule | Runs |
|---|---|
| `hourly` | every hour |
| `every 6h`, `every 12h` | every 6 or 12 hours (any 1 to 168) |
| `daily` | once a day |
| `every 2 days` | every 2 days (1 to 7) |
| `weekly` | once a week |

When the Wren server has its AI on, it runs every active agent with a schedule. The model gets the goal and the latest notes, may call the read-only market tools `get_token` and `newest_tokens`, and its report is saved as a `run` note. **Run now** on the Fleet tab runs an agent once. Each run counts toward your daily AI allowance; when it is used up the run is skipped and noted.

Runs never move funds: no wallet tool exists for them, and the wallet endpoints refuse agent runs.

## Tabs

| Tab | What it shows |
|---|---|
| Fleet | Your agents, last and next run, Run now, pause and notes |
| Templates | Ready goals for each chain; Create saves the agent to your account |
| Activity | Every run report and note, newest first |
| Graph | Your agents, vault documents and memories |
| Automations | What runs on its own today: Watchlist alerts and scheduled reports |
