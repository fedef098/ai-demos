# Tagex demos

Demos of the Tagex console, recorded with the engine in `plugins/demofed/`.

| Demo | What it shows | Card |
|---|---|---|
| `agencias` | The brand adds its agency with the Agencia role and the account the agency person already has; the agency loads the brand's pixels; new members get a one-time link and choose their own password; "New link" for someone who never activated (the old link dies); the clear refusal when re-adding a pending member; real roles in the list; a shared account's name is read-only | TAGEX-7 |
| `autoguardado` | The capture form's autosave switch (off by default); the visitor types her email, sees the check and leaves; the "Partial leads" segment; no consent, no campaigns; "typed, not sent" in the journey | TAGEX-15 |
| `clientes` | Each customer's origin; the experience filter; server-side sort; export as Excel, of the selected rows or to one's own email; Visitors with status, origin and the first device in the profile | TAGEX-13, TAGEX-26 |
| `correo` | Without a domain of its own a brand sends as "<Brand> vía Tagex" from a fixed address; a sequence longer than 7 days is refused at publish; the 500/day cap; the "did you mean gmail.com?" hint | TAGEX-33 |

Each demo has its own seed and its own fictional workspace (`tagexdemo-*`), and every
seed takes `--cleanup`. The own-domain screen of TAGEX-33 is not shown: staging has no
`RESEND_DOMAINS_API_KEY`, so it reads "unavailable".

## Environment

- **Always staging**: `https://tagex-qa.adavance.com` (Railway project *Tagex*
  `46dd1712-e11b-4198-b982-8b9dd112ea0e`, environment `staging`, service `app`).
  `seeds/lib/staging.mjs` refuses any other host and only ever runs
  `railway ssh -p <project> -e staging -s app`. **Never production.**
- The staging database is only reachable from inside Railway, so the seed writes
  a small Prisma script into `/app/clients/tagex/` (where `@prisma/client` and
  `jose` resolve), runs it and deletes it. You need the Railway CLI logged in.
- The login form has a Turnstile captcha, so nobody logs in on camera: the seed
  creates a `Session` row and signs its JWT with the service's own `JWT_SECRET`
  (the same recipe as `~/handoffs/tagex-2026-12-02-qa/mint.js`), and writes it as
  a `tagex_token` cookie into `seeds/.state/<person>.json` (600, gitignored).
  Sessions last 3 h; `--cleanup` deletes the users, which takes their sessions
  with them.
- **Staging sends real email** (Resend is configured there): the claim links and
  the "you were added" notice go to the `+test` aliases of the team mailbox.

## Accounts (agencias)

Every run deletes and recreates two fictional workspaces and everyone in them
(all `federicofiorottowork+tagexdemo-<who>+test@gmail.com`, nobody real):

| Who | Where | Role | State |
|---|---|---|---|
| Carolina Méndez (`carolina`) | Cervecería Andina (`tagexdemo-cerveceria-andina`) | Admin | session minted, the protagonist |
| Valentina Gómez, Diego Herrera | Cervecería Andina | Marketing, Operador | active, so the list is not empty |
| Lucía Pérez (`lucia`) | Cervecería Andina | Marketing | pending: added by the seed through `POST /api/v1/base/users` (the wizard's endpoint), her link is `${LUCIA_CLAIM}` |
| Joaquín Sosa (`joaquin`) | Cervecería Andina | Analista | pending, never activated: his link is `${JOAQUIN_OLD_CLAIM}` |
| Tomás Ibarra (`agencia`) | Agencia Pampa (`tagexdemo-agencia-pampa`) | Admin | already has a Tagex account; added to the brand on camera; session minted in his own workspace |
| Martina Ruiz (`martina`) | — | — | does not exist; created on camera |

The workspaces get the modules of the generic-preset staging tenant `e2e-tenant`
(cloned), plan `unlimited`. Their ids start with `tagexdemo-`; the seed refuses to
touch anything else.

## How the seed talks to the script

`bin/demo` gives the seed a `DEMO_VARS` file (600, in the run's temp dir):

| Variable | Value |
|---|---|
| `LUCIA_CLAIM`, `JOAQUIN_OLD_CLAIM` | `/claim/<token>`, as the API returned them |
| `TOMAS_EMAIL`, `MARTINA_EMAIL`, `JOAQUIN_EMAIL` | the addresses typed on camera |
| `LUCIA_PW` | the password Lucía chooses, random per run (masked field) |

`bin/demo` runs the seed before `--check` walks the flow and again before
recording, because walking the flow writes (it adds Tomás and Martina, claims
Lucía's link and reissues Joaquín's).

## Staging's Postgres sleeps every 5 minutes

While these were recorded (2026-12-03), the staging Postgres had Railway's "App
Sleeping" on: it was stopped and restarted every 5 minutes (at minute 3 and 8 of each
5, ~25 s down), and any request in that window answered 500 (Prisma `57P01`). A run of
`bin/demo` (target walk + recording, ~8 min) cannot fit between two restarts, so the
videos were made in two steps, each started right after a restart: `bin/demo <slug>
--check`, then the same stages without the target walk (narrate → seed → record.mjs →
build.mjs → catalog → page). If sleeping is turned off, plain `bin/demo <slug>` works.

## Voice

ElevenLabs, `narration: { provider: elevenlabs, voice: bN1bDXgDIGX5lw0rtY2B,
model: eleven_v4 }`: "Melanie – Warm, Clear and Professional", an Argentine voice
from the shared library. The key is read from `~/.config/elevenlabs/key`. The text
goes as written: `eleven_v4` says the English words of the UI ("email", "link",
"New link", "login") in English without respelling. The one exception is the
brand: the model sometimes read "Tagex" with a Spanish g ("Tajex"), so those
beats carry `voice:` with "TagEx". The cache key includes the model.

To check the English words after changing the script, transcribe each clip with
ElevenLabs Scribe and compare (the session that made this used a throwaway
`verify.mjs`; Scribe quotes the words it heard as foreign: "email", "link").

## Running

```bash
# from the repo root
export DEMO_BASE_URL=https://tagex-qa.adavance.com
DEMOS_DIR=demos/tagex bin/demo agencias --check
~/bin/heavy --light --need=2500 -- env DEMOS_DIR=demos/tagex bin/demo agencias
node demos/tagex/seeds/agencias.mjs --cleanup     # afterwards: removes the world and its sessions
```
