# Development log

Newest first. One entry per finished phase; details are in the pull requests.

## 29 December 2026: Phase 1b, several businesses

- People who belong to several businesses can switch. Accepting an invite opens the new business.
- Fixed: Editor, Orders and Share chose a business by themselves, without a fixed order, so they could show another one than the menu.
- Phone alerts open the right business. The functions `notify-enquiry` and `send-reminders` must be deployed for this.

## 29 December 2026: Phase 0 and Phase 1

- Audit written: six `NIRMAAN_*.md` files in this folder.
- `0033_activity_log.sql`: the database notes team, payment, profile and website changes, deleted orders and voided fee receipts. Shown in Settings to the owner and admins.
- `27_boundaries.test.sql`: one test for the access rules of every table and public function. Checked that it fails for a table without rules.
- Not live yet: the migration must be applied to the live database.
