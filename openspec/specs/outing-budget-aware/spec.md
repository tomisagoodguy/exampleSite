# outing-budget-aware Specification

## Purpose

Keeps the shared ledger's monthly total budget in the database and switches outing recommendations to cheaper routes when this month's spending is ahead of plan.

## Requirements

### Requirement: Monthly budget setting

The total monthly ledger budget SHALL be stored in `dating_map_settings` under key `ledger_monthly_budget` (a number, or null for no budget), readable with the dating-map passphrase. The web ledger review SHALL use this value and SHALL fall back to `LEDGER_MONTHLY_BUDGET` in `data.ts` when the setting cannot be read.

#### Scenario: Web reads setting

- **WHEN** `ledger_monthly_budget` is 25000 and the ledger review opens
- **THEN** the budget box shows 25,000 as the monthly total budget

#### Scenario: Setting unreadable

- **WHEN** reading `dating_map_settings` fails
- **THEN** the review uses the value of `LEDGER_MONTHLY_BUDGET`

---
### Requirement: Thrifty mode

The system SHALL treat the current Asia/Taipei month as thrifty when a budget is set and either this month's expense total is at least 90% of the budget, or it exceeds `budget × dayOfMonth / daysInMonth × 1.1`. The expense total SHALL be the sum of `amount` of `dating_map_ledger` rows with `kind = 'expense'` dated in the month, for every payment method. Without a budget the month SHALL NOT be thrifty.

#### Scenario: Thrifty decision

- **WHEN** the budget and spending are as in the example
- **THEN** thrifty is decided as listed

##### Example: thrifty boundaries (30-day month)

| Budget | Day | Spent | Thrifty | Reason |
| --- | --- | --- | --- | --- |
| 20000 | 15 | 10000 | no | pace limit 11000 |
| 20000 | 15 | 11500 | yes | over pace limit 11000 |
| 20000 | 28 | 18000 | yes | at 90% of budget |
| null | 28 | 30000 | no | no budget |

---
### Requirement: Cheap route preference

A guide SHALL count as cheap when none of its stops' places has category `stay` or `diy`, and every stop's `cost` is null or contains「免費」. In a thrifty month the LINE「去哪玩」candidate order SHALL add `THRIFTY_BOOST` (0.8) to cheap guides, and their cards SHALL show the badge「💸 這個月省一點」. Outside a thrifty month neither the boost nor the badge SHALL apply. When the budget status cannot be read, the month SHALL be treated as not thrifty.

#### Scenario: Thrifty month boosts cheap guide

- **WHEN** the month is thrifty and a cheap guide is recommended
- **THEN** its card shows「💸 這個月省一點」

#### Scenario: Normal month

- **WHEN** the month is not thrifty
- **THEN** no card shows「💸 這個月省一點」

---
### Requirement: Weekly schedule respects budget

The weekly recommendation schedule prompt SHALL read the thrifty status before choosing picks and, in a thrifty month, SHALL include at least one cheap guide among the picks when weather allows and SHALL mention the thrifty month in the LINE text.

#### Scenario: Weekly in thrifty month

- **WHEN** the weekly schedule runs in a thrifty month
- **THEN** at least one pick is a cheap guide and the LINE text mentions saving this month
