# StudyNest

**Everything you are learning, kept in one place.**

StudyNest is a free, web based study planner built by **Sharowar Shosan**, a Computer Science and Technology undergraduate and Computer Engineering applicant. It keeps a learner's education programmes, subjects, notes, homework, deadlines, goals and study sessions together under one account, so progress is visible at a glance instead of scattered across notebooks and apps.

**Live app:** https://sarowar-gif.github.io/StudyNest/

Click **Try the demo** on the landing page to explore the full interface with clearly labelled sample data. No account is needed for the demo, and demo changes are never saved to any account.

## Features

| Area | What it does |
| --- | --- |
| Programmes | Each degree or course with its subjects, dates, goal, status and colour |
| Notes | Notes inside programmes and subjects, with pinning and full text search |
| Homework | Deadlines, priorities and status, with overdue and due tomorrow badges |
| Calendar | Month view with special dates, exams and yearly reminders |
| Goals | Learning goals with progress sliders |
| Resources | Links and files organised by programme and subject |
| Study timer | Focus and break timer with a study log and session history |
| Report | Last 7 days of study time, sessions and homework completion |
| Account | Email sign in, email verification, password reset, data export |
| Attachments | Small files and links attached to items, stored in the browser only (see Privacy) |
| Appearance | Light, dark and system colour modes that follow the account |

## Tech stack

- **Frontend:** semantic HTML, modern CSS with custom properties, vanilla JavaScript (ES modules). No framework and no build step, so the whole app deploys as static files on GitHub Pages.
- **Authentication:** Firebase Authentication (email and password, verification email, password reset, reauthentication before password change).
- **Database:** Cloud Firestore. Each learner's data lives under `users/{uid}/` in collections for programmes, notes, homework, goals, resources, dates and timer sessions, plus `meta` documents for the study log, timer settings and theme.
- **Offline behaviour:** the app keeps an in memory copy for instant interaction, mirrors it to `localStorage`, and syncs changes to Firestore in batches. If Firestore cannot be reached, the app keeps working from the local copy, shows an offline banner, and retries the pending sync on the next sign in.

## Architecture notes

- The interface reads and writes a local cache; saving is debounced and only changed documents are written, using a diff against the last synced state.
- Attachments are stripped before cloud sync because Firestore documents are limited to 1 MB. Attachment files stay in the browser that added them and are merged back into items on load.
- Dates for "today", overdue and due tomorrow are computed in the learner's local timezone, not UTC.
- All user text rendered into HTML passes through an escaping helper.
- The colour theme is applied before first paint to avoid a white flash in dark mode.

## Privacy

- A learner can only read and write their own data. The Firestore rules that enforce this are published in [`firestore.rules`](firestore.rules) in this repository.
- Attachment files never leave the browser they were added in. Only item text and metadata sync to Firestore.
- The demo uses sample data generated in the browser. Nothing typed in demo mode is sent to Firebase or saved to an account.
- Learners can export all of their data as JSON from the Account page.

## Running locally

The app is static. Serve the folder with any static server and open `index.html`:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Firebase Authentication and Firestore are used as hosted services; the web configuration in `app.js` identifies the Firebase project and is not a secret. Access control is enforced by Authentication and the Firestore rules, not by hiding the configuration.

## Tests

Small unit tests for the date, escaping and progress helpers live in [`tests/`](tests/) and run with Node:

```bash
node --test tests/helpers.test.mjs
```

A GitHub Actions workflow runs the tests and a JavaScript syntax check on every push.

## Development notes

StudyNest was built iteratively in December 2026: first the programme, note and homework workspace, then Firebase accounts and cloud sync, the offline mirror, calendar, goals, resources, the study timer and report, and finally presentation, accessibility and privacy hardening. See [`CHANGELOG.md`](CHANGELOG.md).

## Roadmap

- Firebase Storage for attachments that follow the learner across devices
- Import and restore from the JSON export
- Self service account deletion
- Split `app.js` into feature modules
- Installable PWA with an offline service worker

## License

MIT. See [`LICENSE`](LICENSE).
