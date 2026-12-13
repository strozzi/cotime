# T-003 ArbZG compliance engine (packages/compliance)
Pure TS functions, no I/O.
## Tasks
- §3: 8h soft / 10h hard daily; 8h for <18y; 24-week rolling average.
- §4: break requirements (>6h 30m, >9h 45m; blocks ≥15m; alert at 5h45m; BREAK_TOO_LONG >90m unless split-shift; Azubi <18y 30m@4.5h, 60m@6h).
- §5: 11h rest between clock_out_utc and next clock_in_utc.
- Output typed alerts with severity Red/Amber/Blue.
- Table-driven Vitest tests incl. Europe/Berlin DST days and boundary values (exactly 6h, 9h, 10h, 11h).
## Acceptance
- [ ] ≥95% coverage of rule module
- [ ] Boundary tests pass
