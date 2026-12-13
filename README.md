# CampusFit

CampusFit helps students decide what to prepare and what to put on a one-page resume for each campus role. Companies define requirements, the placement cell reviews listings and publishes guidance, and students reuse individual accomplishments across applications.

![Student opportunity board](docs/opportunities.png)

## Run locally

Use Node.js 24.5 or newer, npm and a modern browser. From the project root run

```sh
npm ci
npm start
```

Open [CampusFit](http://127.0.0.1:3000). The start command builds the React client and serves it through Express. Restart after source edits. Stop with Ctrl+C.

Without configuration, the server launches a real MongoDB process on loopback through mongodb-memory-server-core. The first run downloads a platform-specific MongoDB binary (about 882 MB on the Windows test machine). Allow time and disk space for it. WiredTiger stores local data in the ignored `.data/` directory. Demo listings are seeded once with deadlines relative to first launch. Add a new listing if they expire.

Optional settings in a local `.env` file

| Variable    | Effect                                                                                                |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| MONGODB_URI | Use an existing MongoDB instance, e.g. `mongodb://127.0.0.1:27017`. The app selects its own database. |
| PORT        | Change the HTTP port from 3000                                                                        |
| ADMIN_KEY   | Set a random secret of 32–120 characters for invite-only mode. Sign in with it as placement staff.    |

Demo mode uses `campusfit_demo` and opens with a fictional student. Anyone with access can switch roles. **Use synthetic data only.** Invite-only mode uses a separate `campusfit` database without sample accounts. Staff manually verify recipients and share generated access keys privately. These keys are reusable passwords. Only their hashes are stored. Restarting invalidates sessions. Never commit keys, connection strings or local data.

## Try the demo

1. Open Orbit's Full Stack Developer listing. Compare required and preferred skills, inspect **My match**, then read **Preparation**. Submit anonymous interview advice for moderation.
2. In **Portfolio**, update an accomplishment, its associated skills, outcome and evidence URL. Reuse a project title to group several bullets. Save before navigating away. A PDF or text resume can suggest skills and supply text for review. Enter a public GitHub repository to import its metadata.
3. Choose **Build resume**. Toggle skills and individual accomplishments, compare coverage, and switch between Modern and Classic. Print to PDF using A4 at 100% with browser headers and footers disabled. Apply to save the current selection. **Applications** retains the submitted version and shows the recruitment stage.
4. Use the top-right account menu to switch to **Company demo**. Inspect Orbit's applications, then submit a new listing. Pasted JD text suggests tags that can be added to the required list.
5. Switch to **Placement cell demo**. Approve the pending listing, add a sourced guide, moderate experiences, or change the recruitment stage. Staff can publish on a company's behalf, invite accounts and record authorized eligibility exceptions.
6. Switch back to **Student demo** to see updates. Use **Match external JD** for a private draft from pasted text. External roles have no campus application action.

![One-page resume builder](docs/resume.png)

## Implementation

| Area                   | Responsibility                                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React, Vite and Lucide | `src/main.jsx` handles navigation, opportunity search and API state. `src/forms.jsx` handles editing, imports and moderation. `src/resume.jsx` renders the builder and submitted documents.  |
| Shared JavaScript      | `src/domain.js` contains pure matching, eligibility, deadline and draft selection functions.                                                                                                 |
| Node.js and Express    | `server/index.js` connects to MongoDB. `server/app.js` validates JSON with Zod, checks sessions and permissions, and scopes reads by role.                                                   |
| MongoDB native driver  | Users hold profiles, jobs hold recruitment stages, and notes hold moderated experiences. Applications store resume snapshots with a unique student/job index. connect-mongo stores sessions. |

The client loads role-specific data from `GET /api/state`. JSON POST routes handle login, logout, invitations, profile updates and job creation. Job operations live under `/api/jobs/:id/` with manage, exception, notes and apply actions. Moderators use `/api/notes/:id/approve` or `reject`. Validation errors return 400, missing access returns 401 or 403, missing resources return 404 and duplicate or closed applications return 409.

### How matching works

Skill names use case-insensitive exact matches. A listed skill starts at 40 points. A tagged contribution establishes the skill and adds 20, a stated outcome adds 20 and a supporting URL adds 20. Only the strongest accomplishment counts per skill. For Orbit, the sample student's required average is 95 and preferred average is 20, yielding 80% after the 80/20 weighting. Required skills carry all the weight when no preferences exist.

The draft ranks matching bullets, initially choosing up to six and up to twelve relevant skills. Students can change the selection. The browser measures A4 content, tightens spacing and font size down to 10.5pt when needed, then blocks the print and apply controls if content still overflows. The API independently checks the deadline in India, stage, CGPA, branch, graduation year and backlog limit. Scores stay in the student browser and never gate applications.

## Verification

```sh
npm test
npm run test:browser
```

Both suites use disposable MongoDB databases. The browser test also requires installed Google Chrome. It builds the frontend, runs Playwright, refreshes the screenshots in `docs/` and writes temporary files to `.local/`.

- Node tests check matching, the midnight deadline, validation, role separation, publishing, eligibility, exceptions, anonymous moderation, duplicate prevention and snapshot privacy.
- Chrome checks the desktop and mobile board, PDF page count and reimport, application submission and company review, placement controls, external matching, a mocked GitHub response, portfolio saving and overflow blocking.

## Code0 development experience

Used the local indexer bundled with the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) version 2.3.2. The indexer was invoked from the terminal against local Git commits and its generated catalog inspected using Node SQLite. Codex assisted with implementation. No Code0 chat session or model-generated review was used.

| Activity                         | Code0 assistance                                                                                                                                               | Independent verification and outcome                                                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API test planning                | The first catalog at `047510b` recognized five Express routes. Comparing its routes and HTTP calls revealed that multiline job handlers needed manual tracing. | Read the handlers and exercised them against MongoDB. The moderation test exposed a string versus ObjectId mismatch. New notes now use UUID strings.                                          |
| Shared rules refactoring         | The import graph at `e459561` linked the API, board and resume editor to `src/domain.js`.                                                                      | Compared their deadline checks, moved them to one shared function and tested the last millisecond of the application day and the start of assessment.                                         |
| Component and submission testing | The symbol catalog identified the shared Document renderer and Builder in `src/resume.jsx`. HTTP references identified the apply action.                       | Traced both consumers of Document and checked the submitted Classic layout in Chrome. Verified the company sees the saved version and added database tests to exclude private scoring inputs. |

## Limits

- Single-college prototype. Staff verify invitees manually. Company access depends on the exact organization name assigned by staff. No automated email verification, key recovery, rate limiting or production deployment setup.
- Students self-report eligibility and evidence. Scoring weights are provisional. A URL earns credit without verifying its contents. The score measures documented coverage and cannot predict hiring decisions.
- The public GitHub importer uses the unauthenticated API and is subject to its rate limits. PDF extraction reads up to five text-based pages in files up to 5 MB. Scans need OCR elsewhere. Review descriptions and skills before saving.
- Print fit is checked by the browser. Different fonts, browser print settings or direct API submissions can bypass the page limit. Draft changes are temporary until application. Stage tracking applies to the whole role. Refresh to see changes from another session.
- No Superset connection, paid AI calls, hosted assessments or offer management.
