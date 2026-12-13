# T-004 Holidays & BUrIG vacation ledger
## Tasks
- Integrate `feiertagejs` for all 16 Bundesländer; practice overrides via public_holidays (Mariä Himmelfahrt, Augsburger Friedensfest, 24/31 Dec = 0.5 day).
- `countVacationDays(range, bundesland, overrides)` excluding weekends/holidays.
- Ledger calc: Carry-Over (expires 31 March), Annual, Taken, Planned, Remaining.
- `UNDERSTAFFED_COVERAGE` overlap detector given min-coverage config.
- Unit tests per Bundesland sample and year-boundary ranges.
## Acceptance
- [ ] Tests cover Bavaria (Augsburg), Berlin, NRW, half-days
- [ ] Carry-over expiry verified on 31 Mar boundary
