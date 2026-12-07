# Usage Meter

A row above your message box showing, at a glance, how much of your Claude plan
you have spent and how full this conversation is.

Four readings, refreshed after every turn and on a 30-second timer so the
countdowns stay honest:

- **5h** — the five-hour rate-limit window, and how long until it resets.
- **7d** — the weekly window, and how long until it resets.
- **ctx** — this chat's context window: how much of the model's window the
  conversation currently fills.
- **cache** — the prompt cache: warm or cold, how long the warm one has left and
  its TTL, or how many tokens the next request pays to refill a cold one.

On the desktop and mobile apps each of the first three draws as a donut ring in
the style the app already uses for context, coloured green under 60%, amber from
60%, red from 85%. In the terminal the same figures draw as coloured text.

Run **/plan-usage** for the long form, which adds a rough estimate of what this
session has cost. That figure is priced locally at list rates — it is an
estimate for your own orientation, never your bill, and on a subscription plan
your usage inside the plan is not billed in dollars at all.

## Notes

The rate-limit rows come from what the API reported on the last response, so
they are blank until you have sent at least one message, and they stay blank on
accounts with no subscription windows to report.
