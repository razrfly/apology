# Deploying Apolojee

A GitHub merge alone does not deploy. The live site needs both the public Worker and a running Phoenix release.

## Start here

On the deployment machine, run the command from an Apolojee checkout. It fetches the latest `origin/main` and uses a temporary snapshot. Local edits and unmerged branches are excluded.

```sh
apolojee-deploy --check              # preflight only
apolojee-deploy --build              # build an isolated image without releasing
apolojee-deploy --release MAIN_SHA   # authorized release of a commit on main
```

Append `--migrate VERSION[,VERSION...]` only for reviewed, approved pending migrations. The command builds directly on the Mac mini by default. Building on the Mac Studio is a manual fallback.

The private operator guide at `~/.config/apolojee/deployment.md` on that machine holds the destinations, environment files, release logs and rollback detail. It is shared by all worktrees there. On other machines obtain it through the operator. Keep host details, environment files and credentials out of Git and chat. Neither guide authorizes a release on its own.

## What goes where

| Change | Production destination |
| --- | --- |
| Public pages, branding, archive, writer CSS or JS | Public Worker in `cloudflare/`. Despite the name `apolojee-exchange-preview`, this serves **apolojee.com**. |
| Writer, reader, accounts, email or PostgreSQL | Phoenix on the Mac mini. Deploy matching public assets when the writer bundles change. |
| New Phoenix paths | Update the public Worker, `cloudflare/production-ingress/worker.js`, the origin proxy and the Phoenix router together. |
| Private letters | Created at `/write`. Opened at `/letter/<token>`. The Worker forwards these to Phoenix through `/thread`. See [compatibility routes](../AGENTS.md#compatibility-routes). |
| Legacy D1 exchanges | `/private.html` and `/api/exchange/:id` stay on the public Worker with D1. Preserve existing links. |

The writer and the reader run from one Phoenix image behind the existing proxy. Keep both upstreams on the same release when changing shared letter behavior. A 200 from `/write` alone can be the static fallback, so check the composer itself.

## Release checklist

1. Confirm release authorization for the exact commit. Review changes since the live release, including schema compatibility, environment settings and routing. Record rollback targets.
2. For a standard release, use `apolojee-deploy --release MAIN_SHA` once with the approved 12-character or full SHA. It repeats preflight and runs `mix precommit`, builds on the Mini, verifies a fresh encrypted backup, applies approved migrations, stages Phoenix, publishes the public Worker, switches both upstreams and checks the public routes. Complete the browser checks below.
3. For an incompatible migration, changed ingress, runtime change or Worker-only release, follow the private guide. Review each affected Worker’s dry run before publishing. Preserve the fixed legacy cutoff on every public Worker deployment. The following dry runs are for manual releases from a clean checkout of the intended commit.

```sh
# Only for an ingress change
(cd cloudflare/production-ingress && npx wrangler deploy --dry-run)
# Public Worker. Keep this exact --var argument when publishing manually.
(cd cloudflare && npx wrangler deploy --dry-run --var INVITE_CUTOFF_UTC:2026-12-20T12:16:00Z)
```

The public Worker deployment check requires the `DB` and `CREATES` bindings while the D1 application is live.

## Verify

Use fictional letters and an authorized test account. Never use development test codes in production.

1. Open the [offer](https://apolojee.com/write?intent=offer) and [request](https://apolojee.com/write?intent=request) writers at phone and desktop widths. Confirm the composer has `data-auth="enabled"`, Clerk loads, and cancelling sign-in returns to delivery with the draft intact.
2. Sign in, save, refresh, edit and check that the draft URL is unchanged. Check Sent and Received at `/write?view=letters`. Sign out and confirm the saved URL no longer reveals the letter.
3. Send a fictional letter by link. Open it at `/letter/<token>` in a signed-out browser, reply, and read the reply as the sender. Check that the chat preview shows the right title and image.
4. Check `/thread`, `/privacy` and `/data-deletion`. Check that an existing `/thread#…` participant link still reads and replies.
5. For delivery changes, check queue and webhook readiness before enabling `LETTER_DELIVERY`. Test both channels with consenting accounts.

The local equivalents are in [account and delivery tests](account-tests.md) and [Screen Lab](screen-lab.md).

## Roll back

Restore the previous affected Worker or upstream per the private guide. Roll the public Worker and Phoenix back together when they changed together. Start the prior container and verify its health before switching. Do not roll back migrations automatically. Leave additive migrations and issued links intact. Report exactly what was verified and update both guides if the topology changes.

Migration `20261213000001` replaced the former recipient column, so releases older than it cannot run against the current schema. Recover with a compatible release or a reviewed snapshot.

## Configuration

Set these on the Phoenix origin. Only the public cutoff also belongs on the Worker. Never put secrets in Worker assets.

| Setting | Effect |
| --- | --- |
| `PHX_HOST=apolojee.com` | Canonical origin for sessions and links. |
| Secret key base | Keep it stable. Invitation recovery depends on it. |
| `CLERK_ENABLED=true`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Sign-in for saving and sending. |
| `LETTER_DELIVERY=enabled` | Starts the queue and allows authenticated confirmation. The public writer requires it. Removing it pauses dispatch and new confirmations. |
| `RESEND_API_KEY`, `RESEND_FROM`, `RESEND_WEBHOOK_SECRET` | Email delivery and signed delivery events. `RESEND_FROM` defaults to letters@apolojee.com. |
| `INVITE_CUTOFF_UTC` | See [old invitation alias](#old-invitation-alias). Set on Phoenix and the public Worker. |

Resend posts to `/write/resend` on the canonical HTTPS origin. Subscribe to email.delivered, email.failed, email.bounced, email.complained, email.suppressed, email.opened and email.clicked. Engagement flags are internal. They cannot establish that a person read a letter. Never put private links in logs.

## Themed share cards

Include rsvg-convert (Debian librsvg2-bin) and a sans-serif font such as fonts-liberation in the runtime image. Without the renderer, the title still follows the chosen privacy setting but the artwork falls back to the neutral PNG for the chosen theme. Verify personalized PNG rendering inside the image before rollout.

Pass `/thread/card/<uuid>` and its `/image.png` subpath through the origin proxy. Keep the existing `/thread`, `/thread-assets` and `/api/thread` routes. Check that the neutral and personalized previews return the right title, image and expiry status and that the full link opens in a signed-out browser. Never log the full invitation. See the [invitation library](design/invitations/README.md).

## Private invitations

Both `/letter/*` and the temporary `/invite/*` alias reach Phoenix on the existing ingress path `/thread`, with the opaque value in a private header. The old path also forwards a legacy marker. Exclude both paths and headers from logs, tracing and analytics. Never cache preview HTML or open responses.

### Old invitation alias

The cutoff is fixed at **2026-12-20 12:16:00 UTC**. `INVITE_CUTOFF_UTC` carries that instant in ISO 8601 with a trailing Z on both Phoenix and the public Worker. Use the same value on every deploy. Never compute it from process start and never restart the grace period. Missing configuration disables the old path immediately.

- **Before the cutoff** `/invite` and `/letter` open the same fictional exchange.
- **At and after the cutoff** GET and POST on `/invite` return a generic unavailable 404 without a redirect, at the edge and at the origin. `/letter` keeps the original 90-day guest deadline and revocation. Sent and Received history is retained separately. Copying a fresh link from Sent uses the new path and keeps the original guest deadline.
- **Only after verifying that** remove the obsolete forwarding, configuration, local aliases and deployment assumptions. Keep the unavailable response and its regression tests.

This date does not retire `/thread` participant links or D1.

### Legacy D1 application

The public Worker still owns `/private.html`, its assets and `/api/exchange/:id` on the apex, www and workers.dev hosts. Those exchanges live in D1. Never send a D1 link to the Phoenix API or copy its fragment into a server redirect. Keep the legacy hosts and routes available for at least 90 days after the last legacy creation. Destroying the database is a separate explicit decision that needs a reviewed backup, retention and rollback plan. See [#69](https://github.com/razrfly/apology/issues/69) for the retirement conditions.
