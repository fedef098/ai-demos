# efetrack demos

Demos of efetrack (https://efetrack.adavance.com), recorded with the engine in
`plugins/demofed/`.

| Demo | What it shows | Commit |
|---|---|---|
| `resuelta` | «Resuelta en»: linking the video that resolves a task from the board's menu, the moment picker (the frame, the real duration, a moment past the end refused), the task's detail with ▶ Ver at the exact second, the client's request in Pendientes with its task and where it was resolved, closing it with the video suggested, and «Ver cómo quedó» | `0f0cf5f` |

## Environment: production, on purpose

efetrack **has no staging**. Federico chose (2026-12-03) to record against
production with a fictional project, so the seeds are fenced instead:

- `seeds/lib/prod.mjs` refuses any host but `efetrack.adavance.com` and only runs
  `railway ssh -p <feature-tracker> -e production -s app`.
- It only touches the project with slug `demo` **whose description carries
  `[efetrackdemo]`** (it refuses a real project called `demo`), and users whose
  email is a `federicofiorottowork+efetrackdemo-<who>+test@gmail.com` alias.
- The protagonist is a **MEMBER of the demo project only**: no real project,
  client or person shows on camera.
- Updates, requests and tasks are written **straight to the database**. Through
  the app's services they would post to the team's Slack channel. On camera the
  demo only links a video and closes a request; neither notifies anyone.
  Resolving an observation (a comment) does notify Slack, so it stays out.
- The video is uploaded through the real upload API as the protagonist
  (`seeds/make-video.sh` draws it with ffmpeg: a fictional importer screen where
  the Excel shows downloaded at 0:20).
- **Run `--cleanup` after recording.** It deletes the project (cascade), the
  users and their files from the storage volume. Admins see the demo project in
  their sidebar while it exists.

The login form has a captcha, so nobody logs in on camera: the seed signs the
session JWT inside the container with the service's own `JWT_SECRET` (HS256, the
same claims as `signSession`, 3 h) and writes it as the `__Host-ft_session` cookie
into `seeds/.state/<who>.json` (600, gitignored). `--cleanup` revokes it (deleting
the user, or bumping `tokenVersion` if it cannot be deleted).

The image is a Next standalone build: `jose` lives inside the bundle and the
Postgres adapter is under `/opt/tools/node_modules`, which is why the remote
script signs the JWT with `crypto` and loads the adapter from there.

## Recording

```bash
DEMOS_DIR=demos/efetrack DEMO_BASE_URL=https://efetrack.adavance.com bin/demo resuelta --check
DEMOS_DIR=demos/efetrack DEMO_BASE_URL=https://efetrack.adavance.com bin/demo resuelta
node demos/efetrack/seeds/resuelta.mjs --cleanup
```
