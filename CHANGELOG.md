# Changelog

## 2026-12-29 — Presentation, demo, privacy and polish

- Added README, license, changelog, favicon, social sharing meta and a web app manifest.
- Added a one click demo with clearly labelled sample data; no account needed and nothing is saved.
- Replaced emoji icons with a consistent inline SVG icon set.
- Replaced `alert()` messages with inline toasts; added aria-live announcements, visible focus rings and larger click targets.
- Fixed "today" being computed in UTC, which showed yesterday in the early morning in Bangladesh and China.
- Attachment copy is now honest: files stay in the browser, with a realistic size limit.
- Removed the owner learner list from the public app and published `firestore.rules` in the repository.
- Moved the humanoid robot joint visualizer experiment to its own page, `robot.html`.
- Reduced hero image and font weight; removed duplicate font files.
- Added unit tests and a GitHub Actions check.

## December 2026 — First build

- Programme, subject, note and homework workspace with search, pinning, priorities and overdue badges.
- Firebase Authentication with email verification, password reset and reauthentication for password changes.
- Cloud Firestore sync per learner with an offline `localStorage` mirror and pending sync retry.
- Calendar with special dates, learning goals, resources, study timer with study log, and a 7 day report.
- Light, dark and system colour modes applied before first paint.
- Data export as JSON from the Account page.
