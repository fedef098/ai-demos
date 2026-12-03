# Tagex demos

Demos of the Tagex console, recorded with the engine in `plugins/demofed/`.

| Demo | What it shows | Card |
|---|---|---|
| `agencias` | The brand adds its agency with the Agencia role and the account the agency person already has; the agency loads the brand's pixels; new members get a one-time link and choose their own password; "New link" for someone who never activated (the old link dies); the clear refusal when re-adding a pending member; real roles in the list; a shared account's name is read-only | TAGEX-7 |
| `autoguardado` | The capture form's autosave switch (off by default); the visitor types her email, sees the check and leaves; the "Partial leads" segment; no consent, no campaigns; "typed, not sent" in the journey | TAGEX-15 |
| `clientes` | Each customer's origin; the experience filter; server-side sort; export as Excel, of the selected rows or to one's own email; Visitors with status, origin and the first device in the profile | TAGEX-13, TAGEX-26 |
| `productos-digitales` | **Runs against the preview, not staging.** One catalog with physical and digital products; the wizard's Delivery step (coupon by default, the other methods, the cap); a visitor at the show scans the QR, leaves her email and gets "Unidad #0012 de 500" with the coupon code; the same email from another phone is refused; the units column and the panel with each unit, its owner and its history | TAGEX-8 |
| `correo` | Without a domain of its own a brand sends as "<Brand> vía Tagex" from a fixed address; a sequence longer than 7 days is refused at publish; the 500/day cap; the "did you mean gmail.com?" hint | TAGEX-33 |

Each demo has its own seed and its own fictional workspace (`tagexdemo-*`), and every
seed takes `--cleanup`. The own-domain screen of TAGEX-33 is not shown: staging has no
`RESEND_DOMAINS_API_KEY`, so it reads "unavailable".

## Environment

- **Staging, except `productos-digitales`** (see the next section).
- **Staging**: `https://tagex-qa.adavance.com` (Railway project *Tagex*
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

## productos-digitales runs against the preview

TAGEX-8 (digital products) is not on staging yet, so this one demo runs against
the Tagex **preview**: `https://tagex-preview.clawdio.adavance.com`, k3s namespace
`tagex-preview` on the clawdio cluster (`KUBECONFIG=$HOME/.kube/config`). Its seed
uses `seeds/lib/preview.mjs` instead of `staging.mjs`: it refuses any other host
and only ever runs `kubectl -n tagex-preview exec -i deploy/app -c app -- node -`
from `/app/clients/tagex`, piping the Prisma script through stdin (nothing is
written into the pod). The pod's own `DATABASE_URL` and `JWT_SECRET` do the work
and never leave it; only the minted session comes back, into
`seeds/.state/lucia.json` (600, gitignored). That state file also carries
`tagex:view:/products = list` in localStorage, because the units column only
exists in the list view.

The world: «La Segunda (demo)» (`tagexdemo-la-segunda`) with Lucía Benítez (admin),
two physical products, the shared coupon `L2ARENA20`, the digital product
«Descuento L2 Arena» (coupon delivery, cap 500) with **11 units already claimed** by
11 fictional people (written as `claimDigitalUnit` writes them, not over HTTP: the
public claim route allows 10 claims per IP every 10 minutes), and the published
experience «L2 Arena · Show» with the digital-product block, served by the tag
`tagexdemo-l2-pantalla-1` (`${L2_TAG}`). Martina (`${MARTINA_EMAIL}`) does not
exist; her claim is #0012. `${L2_TAG}` carries `?inApp=1`, the app's own "already
inside the app" signal, so the "Abrir en la app de Tagex" prompt never shows on
the phones (it is the only thing that flag changes on the public page). The walk claims twice (hers and the refused repeat),
so `bin/demo` re-seeds before recording. **A full `bin/demo` run spends 4 claims
from this machine's IP (2 in the target walk, 2 recording) and the route allows 10
per IP every 10 minutes**: two runs back to back are fine, a third fails with
"No apareció 'exp-digital-serial'" (a 429). Wait for the window
(`kubectl -n tagex-preview exec deploy/redis -- redis-cli ttl rl:digital-claim:ip:<ip>`).

Scene 4 needs a *second* phone ("Otro teléfono", same email). The engine has one
phone track, so it used to keep the first phone person's cookies and storage; it
now clears them (but not its own `__demo_*` keys) when a different `device:`
person takes the phone (`swapPhonePerson`, in `record.mjs` and `preflight.mjs`),
and a phone → phone switch now closes the first person's video segment (before,
the second one overwrote it: the first scene showed a black phone and the second
showed the first person's frames, ~20 s late).
It also applies a storageState's `localStorage` (only keys the page does not hold
yet), which is how Lucía lands on the list view.

When TAGEX-8 reaches staging, port the seed to `staging.mjs` (same Prisma body)
and drop the preview note.

```bash
export DEMO_BASE_URL=https://tagex-preview.clawdio.adavance.com
DEMOS_DIR=demos/tagex bin/demo productos-digitales --check
~/bin/heavy --light --need=2500 -- env DEMOS_DIR=demos/tagex bin/demo productos-digitales
node demos/tagex/seeds/productos-digitales.mjs --cleanup
```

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
