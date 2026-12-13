# CampusFit

CampusFit helps students decide what to prepare and what to put on a one-page resume for each campus role. Companies define requirements, the placement cell reviews listings and publishes guidance, and students reuse individual accomplishments across applications.

## Live demo

[Open CampusFit](https://campus-fit-three.vercel.app/) and choose **Student demo** or **Staff demo** on the sign-in page. No account or password is needed.

- **Student demo** — Compare your sample portfolio with a job, tailor a one-page resume, and apply.
- **Staff demo** — Review applications, post roles, open enrollment, and moderate interview advice.

Try applying to Orbit as a student, then choose **Staff demo** from the top-right account menu and open Orbit’s **Applications** tab. Both views share sample data in the current browser tab. **Exit demo** or refresh to reset. Live demos do not grant access to real student records or write changes to MongoDB. Use fictional data only.

![Student opportunity board](docs/opportunities.png)

## Deploy to Vercel

The Vite build serves the React frontend from `dist`. The rewrites in `vercel.json` send `/api/*` and `/health` to the Express function in `api/entry.js`. The function reuses its MongoDB connection pool across warm requests. Docker and a separate backend host are unnecessary for this deployment.

1. Provision a hosted MongoDB instance such as Atlas. Create a database user with read/write access to **campusfit**, including collection and index creation. Configure network access for the deployment. The application explicitly selects `campusfit` regardless of the URI database path. Localhost and Docker Desktop addresses cannot reach your laptop from Vercel.
2. For local preparation, copy `.env.example` to `.env.vercel.local` if it does not already exist. Set `MONGODB_URI` to the complete driver connection string, escaping special characters in the credentials. Set `SESSION_SECRET` to a stable random value, for example the output of `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. This file is ignored by Git and Vercel. Never use a `VITE_` prefix for either value.
3. Commit the project files and push to GitHub. Import the repository in Vercel, selecting the repository root, Vite and Node.js 24.x. The build command and output are configured in `vercel.json`. Alternatively deploy from the root with the Vercel CLI.
4. In the Vercel project's Environment Variables settings, add **MONGODB_URI** and **SESSION_SECRET** separately to Production. Use separate credentials and a separate cluster for previews if needed. Deploy after adding or changing variables. Set rate limits on registration and login before opening public access.
5. Verify `/health` returns `{"ok":true}` and signed-out `/api/state` returns `{"demo":false}`. Register a staff account and independently verify that person's identity. From a trusted machine configured with the same hosted MongoDB URI and database network access, run the following with the verified email.

```sh
node --env-file=.env.vercel.local server/approve.js officer@campus.example.edu
```

Sign in as staff, create a season and publish a role. Check student registration and enrollment with synthetic data before sharing the URL. No local demo records or staff accounts are copied to the hosted database.

## Run locally

Use Node.js 24.5 or newer, npm and a modern browser. From the project root run

```sh
npm ci
npm start
```

Open [CampusFit](http://127.0.0.1:3000). The start command builds the React client and serves it through Express. Restart after source edits. Stop with Ctrl+C.

Without configuration, the server launches a real MongoDB process on loopback through mongodb-memory-server-core. The first run downloads a platform-specific MongoDB binary (about 882 MB on the Windows test machine). Allow time and disk space for it. WiredTiger stores local data in the ignored `.data/` directory. Demo listings are seeded once with deadlines relative to first launch. Add a new listing if they expire.

Optional settings in a local `.env` file

| Variable       | Effect                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| MONGODB_URI    | Use an existing MongoDB instance, e.g. `mongodb://127.0.0.1:27017`. The app selects its own database. |
| PORT           | Change the HTTP port from 3000                                                                        |
| SESSION_SECRET | Set a random 32–120 character session signing secret to use private mode.                             |

Demo mode uses `campusfit_demo`. Choose **Student demo** or **Staff demo** for existing sample data or register a new account. Anyone with demo access can switch roles. **Use synthetic data only.** Private mode uses a separate `campusfit` database and rejects demo logins at the API. The public demo runs entirely in browser memory. Sessions last up to 24 hours. Keep the session secret private and stable across restarts.

## Accounts and enrollment

Students can register with a personal email. Staff use a campus address ending in .edu, .ac.xx or .edu.xx, including muj.manipal.edu. Passwords require 10–128 characters and use salted scrypt hashes. Old access keys are disabled. Previously issued key accounts are not automatically linked to new registrations.

Staff registration is immediate in demo mode. In private mode, the operator must independently verify the registration and staff role with the campus before approving it. A domain suffix alone cannot establish ownership. For the running Docker container, replace the sample address with the verified email.

```sh
docker exec campusfit-release node server/approve.js officer@campus.example.edu
```

Staff open **Enrollment** and create one placement season per graduation year. Students save their profile and opt in under **Enrollment**. Applications require both enrollment and eligibility. Neither is required to browse roles or build a resume.

## Run the private Docker build

The image runs the compiled React app and Express as a non-root user. Production requires both a MongoDB connection and a session signing secret. The container starts with no sample accounts or listings on a fresh database. A health check at `GET /health` pings MongoDB.

For Docker Desktop with MongoDB already listening on the host at port 27017, run the following from the project root. The first command creates an ignored file with a random signing secret. It refuses to overwrite an existing secret. Skip it if `.local/docker.env` already exists.

```sh
node -e "const fs=require('node:fs');fs.mkdirSync('.local',{recursive:true});fs.writeFileSync('.local/docker.env','MONGODB_URI=mongodb://host.docker.internal:27017\nSESSION_SECRET='+require('node:crypto').randomBytes(32).toString('hex')+'\n',{flag:'wx'})"
docker build -t campusfit:local .
docker run -d --name campusfit-release --env-file .local/docker.env -p 127.0.0.1:3001:3000 campusfit:local
docker ps --filter name=campusfit-release
```

Open [the private app](http://127.0.0.1:3001) and register. The database lives outside the container. Use `docker stop campusfit-release` and `docker start campusfit-release` to stop and resume the same image. The demo can run separately on port 3000 using `npm start`.

For a future public deployment, configure an authenticated, backed-up MongoDB instance and a fresh session secret through the host’s secret manager. Place the container behind one trusted HTTPS proxy that overwrites forwarded headers and redirects HTTP to HTTPS. Restrict direct container access. Use `/health` for readiness and set `PORT` if your host requires a different internal port. Local Docker verification does not cover public DNS, TLS, or cloud database access.

## Try the demo

1. Choose **Student demo**. The sample student is already enrolled. Open Orbit's Full Stack Developer listing. Compare required and preferred skills, inspect **My match**, then read **Preparation**. Submit anonymous interview advice for moderation.
2. In **Portfolio**, update an accomplishment, its associated skills, outcome and evidence URL. Reuse a project title to group several bullets. Save before navigating away. Upload a text-based PDF or TXT resume to fill blank personal and education fields, merge skills and add recognizable accomplishment bullets. Review inferred values and fill missing details before saving. The file is parsed in the browser. Enter a public GitHub repository to import its metadata.
3. Choose **Build resume**. Expand a project to select individual bullets. Toggle skills, compare coverage, and switch between Modern and Classic. Print to PDF using A4 at 100% with browser headers and footers disabled. Apply to save the current selection. **Applications** retains the submitted version and shows the recruitment stage.
4. Switch to **Staff demo** to review applications and publish listings on behalf of companies. Add a preparation guide, moderate experiences, or change the recruitment stage.
5. Switch back to **Student demo** to see updates. Use **Match external JD** for a private draft from pasted text. External roles have no campus application action.

![One-page resume builder](docs/resume.png)

## Implementation

The interface uses self-hosted Newsreader and Source Sans 3. Both SIL Open Font Licenses are included under `src/fonts/`.

| Area                   | Responsibility                                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React, Vite and Lucide | `src/main.jsx` handles navigation, opportunity search and API state. `src/forms.jsx` handles editing, imports and moderation. `src/resume.jsx` renders the builder and submitted documents.  |
| Shared JavaScript      | `src/domain.js` contains pure matching, eligibility, deadline and draft selection functions.                                                                                                 |
| Node.js and Express    | `server/index.js` connects to MongoDB. `server/app.js` validates JSON with Zod, checks sessions and permissions, and scopes reads by role.                                                   |
| MongoDB native driver  | Users hold profiles, jobs hold recruitment stages, and notes hold moderated experiences. Applications store resume snapshots with a unique student/job index. connect-mongo stores sessions. |

The client loads role-specific data from `GET /api/state`. JSON POST routes handle login, logout, registration, profile updates and job creation. Staff open a season at `POST /api/seasons` and students join at `POST /api/enroll`. Job operations live under `/api/jobs/:id/` with manage, notes and apply actions. Moderators use `/api/notes/:id/approve` or `reject`. Validation errors return 400, missing access returns 401 or 403, missing resources return 404 and duplicate or closed applications return 409.

### How matching works

Skill names use case-insensitive exact matches. A listed skill starts at 40 points. A tagged contribution establishes the skill and adds 20, a stated outcome adds 20 and a supporting URL adds 20. Only the strongest accomplishment counts per skill. For Orbit, the sample student's required average is 95 and preferred average is 20, yielding 80% after the 80/20 weighting. Required skills carry all the weight when no preferences exist.

The draft ranks matching bullets, initially choosing up to six and up to twelve relevant skills. Students can change the selection. The browser measures A4 content, tightens spacing and font size down to 10.5pt when needed, then blocks the print and apply controls if content still overflows. The API independently checks the deadline in India, stage, CGPA, branch, graduation year and backlog limit. Scores stay in the student browser and never gate applications.

## Verification

```sh
npm test
npm run test:browser
```

Both suites use disposable MongoDB databases. By default they launch their own MongoDB process. To run against an existing instance, set `$env:TEST_MONGODB_URI = "mongodb://127.0.0.1:27017"` in PowerShell before running the commands. Tests use a unique `campusfit_test_<uuid>` database for each run and drop only that database on completion. The account needs permission to create and drop those databases. Tests ignore the application's `MONGODB_URI`. The browser test also requires installed Google Chrome. It builds the frontend, runs Playwright, refreshes the screenshots in `docs/` and writes temporary files to `.local/`.

- Node tests check database health, private login, secure cookies behind HTTPS, registration, logout, matching, the midnight deadline, validation, role separation, publishing, eligibility, season enrollment, anonymous moderation, duplicate prevention and snapshot privacy.
- Chrome checks eleven layouts at 360, 768, 1024 and 1440 pixels, role search and filtering, staff publishing, moderation, PDF page count and reimport, application submission and staff review, placement controls, external matching, a mocked GitHub response, portfolio saving and overflow blocking.

## Code0 development experience

For the three activities below, I ran the local indexer bundled with the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) version 2.3.2 against local Git commits and inspected its catalog using Node SQLite. Codex assisted with implementation.

| Activity                         | Code0 assistance                                                                                                                                               | Independent verification and outcome                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API test planning                | The first catalog at `047510b` recognized five Express routes. Comparing its routes and HTTP calls revealed that multiline job handlers needed manual tracing. | Read the handlers and exercised them against MongoDB. The moderation test exposed a string versus ObjectId mismatch. New notes now use UUID strings.                                   |
| Shared rules refactoring         | The import graph at `e459561` linked the API, board and resume editor to `src/domain.js`.                                                                      | Compared their deadline checks, moved them to one shared function and tested the last millisecond of the application day and the start of assessment.                                  |
| Component and submission testing | The symbol catalog identified the shared Document renderer and Builder in `src/resume.jsx`. HTTP references identified the apply action.                       | Traced both consumers of Document and checked the submitted Classic layout in Chrome. Verified staff see the saved version and added database tests to exclude private scoring inputs. |

### CodeZero security review

CodeZero’s Security Reviewer identified eight findings in commit [`2ce15eb`](https://github.com/WarriorX21/CampusFit/commit/2ce15eb) and rated the risk **high for a public deployment handling real student résumés**. This was a static review. It did not test the live deployment or apply fixes.

CodeZero was exceptionally precise at tracing risks across files. It connected the campus domain check in [registration](https://github.com/WarriorX21/CampusFit/blob/2ce15eb/server/app.js#L162-L184) to the email lookup in [staff approval](https://github.com/WarriorX21/CampusFit/blob/2ce15eb/server/approve.js#L7-L12). A college could confirm that a staff member works there and still approve the wrong account because registration never proves who controls the mailbox. The review recommended verifying mailbox ownership before password setup and approving staff by verified account ID.

It also pinpointed where to rate-limit registration and login. The [login handler](https://github.com/WarriorX21/CampusFit/blob/2ce15eb/server/app.js#L187-L201) runs the expensive password hash even for unknown emails, so limits need to apply before hashing.

## Limits

- Single-college prototype. Staff accounts require manual verification in private mode. No automated email verification, password recovery, or built-in rate limiting. Add rate limits before opening access to the internet.
- Students self-report eligibility and evidence. Scoring weights are provisional. A URL earns credit without verifying its contents. The score measures documented coverage and cannot predict hiring decisions.
- The public GitHub importer uses the unauthenticated API and is subject to its rate limits. PDF extraction reads up to five text-based pages in files up to 5 MB. Scans need OCR elsewhere. Review descriptions and skills before saving.
- Print fit is checked by the browser. Different fonts, browser print settings or direct API submissions can bypass the page limit. Draft changes are temporary until application. Stage tracking applies to the whole role. Refresh to see changes from another session.
- No Superset connection, paid AI calls, hosted assessments or offer management.
