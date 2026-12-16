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

## Writer assets

Phoenix reads `priv/writer-version` at compile time. The static fallback uses the same SHA-256 identifier. The identifier covers the minified writer JS and CSS, account JS and CSS, and header CSS. The Worker serves these from `/writer/releases/<digest>/` with a one-year immutable cache policy. Personalized writer and auth HTML remains private and uncached. The static fallback also uses no-store.

After intentional asset changes, run `PIN_WRITER_ASSETS=1 MIX_ENV=test mix composer.export` in a clean checkout with the intended edits. Commit the new directory in `cloudflare/writer-archive/releases/` and `priv/writer-version` together. Run `MIX_ENV=test mix composer.export` again to verify. Normal builds reject different bundle bytes or a modified snapshot. Keep the original v2 files and all published versions indefinitely. Each clean Worker deployment includes the archive. Never reuse a published URL for different bytes.

Publish the Worker before switching Phoenix. For a rollback restore the prior Phoenix release first. Keep the superset of published assets available to open tabs. If the Worker also needs reverting, rebuild the prior Worker with the retained archive and cache rules before publishing it. Do not select an older Worker version that lacks a referenced release.

After Screen Lab setup, run `node scripts/screen_lab/writer_release.cjs --cutover` against production before switching. Wait until it prompts, then press Enter after the switch, within the 30-minute guest draft lifetime. It uses isolated signed-out contexts, both intents, phone and desktop sizes and cold and warm starts. It compares old and new asset bytes, checks fallback and sign-in references, and verifies each field after canceling. No sign-in or delivery is submitted. Run without the flag to check the current deployment alone. Diagnostic output identifies versions and failing fields without draft contents.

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

## Private photos (#65)

The switch defaults off. Keep the two releases of Phoenix and both Workers compatible by shipping the static reader module before any reader imports it. Preserve the existing invite cutoff during the Worker rollout.

1. Use the existing private Standard buckets `apolojee-photos-dev` and `apolojee-photos` for development and production respectively. In Cloudflare R2 check that public development URLs, custom domains and browser CORS are absent. Run `npx wrangler r2 bucket lifecycle list "$BUCKET"` in cloudflare. The existing eight-day rule covers the whole dedicated bucket, including abandoned PUTs. Keep the separate incomplete multipart cleanup rule. Do not share these buckets with permanent assets.
2. In R2 Manage API Tokens create one Object Read & Write token per environment scoped to that single bucket. Set Phoenix runtime secrets `R2_ACCOUNT_ID`, `R2_PHOTOS_BUCKET`, `R2_PHOTOS_ACCESS_KEY_ID` and `R2_PHOTOS_SECRET_ACCESS_KEY`. Never bundle them with assets. Req signs HTTPS calls to the account R2 S3 endpoint with region auto. Keep credentials installed when disabling access so cleanup can continue.
3. Build the release with the locked Vix dependency. Verify that the native libvips package loads in the target image and supports JPEG, PNG and WebP. Run migrations before switching traffic. Keep scratch storage private for temporary uploads. Forward GET /api/thread/<uuid>/photos/1 through 3 with account cookies and Authorization. Disable caching and request body logging. Set the origin proxy limit to 32000000 bytes only for POST /write/drafts/<uuid> (Nginx directive `client_max_body_size 32000000;` in the matching location). Preserve Content-Length, Origin and CSRF headers. Terminate external traffic over HTTPS. The public Worker overwrites X-Apolojee-Photo-IP with CF-Connecting-IP on draft confirmation. Keep ingress and the origin private. Never expose a direct route that could supply this header. Missing or invalid values fall back to the socket address.
4. Run `MIX_ENV=test mix composer.export`, `mix precommit`, `mix test --include screen_lab_browser` and `node scripts/check_photo_routes.cjs`. With the development bucket only, set PHOTOS_ENABLED=true and restart. Test through both deployed Workers with a signed-in sender, signed-out recipient, saved recipient and unrelated account. Try three 10 MB files, too many files, an oversized request, an iPhone JPEG and unsupported HEIC. Check the URL cannot be used unsigned against R2. Exercise retry, reporting, revocation and cleanup. Repeat the smoke test with separate production credentials when approved.
5. For a report use only the attachment UUID from the email. In the running release call `Apology.Photos.takedown("attachment-uuid")`. This removes access immediately and attempts storage cleanup. Set PHOTOS_ENABLED=false and restart to stop all uploads and reads. Text and cleanup remain available. Never roll back the schema with attachments or pending jobs.

Reads check the original send time plus 168 hours. The first expiry sweep runs a minute after boot. Each hourly sweep removes metadata and queues storage deletion atomically. The same database trigger queues final account deletions. A minute poll drains due jobs. Failed deletes back off up to 24 hours. Count overdue jobs without printing keys with
`SELECT count(*), min(next_attempt_at) FROM pending_photo_deletions WHERE next_attempt_at <= now() AT TIME ZONE 'UTC';`
Investigate sustained backlog or storage warnings. After restoring credentials call `Apology.Photos.sweep()` to process due work. Storage deletion can lag the access cutoff.

### Reader compatibility checks

Keep the public asset paths `/thread-assets/thread.js` and `/thread-assets/thread.css` stable across the Mini, proxy and Worker. These files implement the current LetterController reader. Both legacy PUT routes only return existing sender receipts. The local fixture route must remain absent in production.

From the repo root with Wrangler’s Miniflare on NODE_PATH, run `node scripts/check_letter_preview.cjs`, `node scripts/check_photo_routes.cjs` and `node scripts/check_legacy_exchange.cjs`. The last check uses disposable local D1 data. Never exercise creation against live D1.

## Campaign routing rehearsal

Keep the beta closed. The default on both Workers and Phoenix is disabled. Neither Worker configuration enables it. A disabled Worker returns 404 before campaign forwarding. Only approved public campaigns can be read when all layers are enabled. The playground, lab login and operator import remain local.

1. Complete [the loopback tests](screen-lab.md#verify-campaign-races-and-routing) and the existing letter, photo and D1 compatibility checks. Dry-run both Worker bundles as described above. Include the shared campaign.mjs module in both builds. A routing change requires the coordinated manual procedure.
2. Use a separate, access-restricted rehearsal stack with isolated storage and test accounts. Keep the public stack unchanged. Preserve the canonical HTTPS origin inside the rehearsal network and use a test identity configuration for that origin. Deny external traffic before using the rehearsal switches. Record the exact Worker versions, proxy file, Phoenix image and previous flag values. Disable request and query tracing for draft and LiveView traffic at every layer.
3. Render [the Nginx location](../cloudflare/production-ingress/campaign.nginx.conf) inside the private canonical server block before any general matching location. Replace CAMPAIGN_UPSTREAM with the same trusted host and port as the writer. Compare the mounted configuration, run nginx -t, reload and verify fallback 404s. The existing release helper expects two upstream lines. Account for the third campaign location in upstream checks, switch and rollback before any future automated release. Do not leave campaigns pointed at an old image.
4. Stage Phoenix, ingress and the public Worker with gates closed. Confirm campaign pages, draft paths, versioned art, both transports and demo actions are unavailable. In the restricted stack only, enable PUBLIC_CAMPAIGNS=1 on Phoenix, then ingress, then the edge. Recheck denial before opening each successive gate. Verify the origin receives the correct Host, HTTPS scheme, Origin, cookie and CSRF values without recording them. Verify real WebSocket upgrades through the VPC binding and exercise long polling independently.
5. Run [#13](https://github.com/razrfly/apology/issues/13) with two authorized accounts and fictional content. Verify sign-in return, duplicate prevention, browser history after switching accounts, actual pinned assets, draft and preview isolation, pause and reconnect. Confirm no shared caching or sensitive logs. Record only redacted results. A local pass alone does not establish production readiness.
6. Rehearse rollback. Pause the test campaign to invalidate existing viewers. Close the edge gate, close ingress and disable Phoenix. Drain existing sockets and verify writes stop. Restore the prior proxy in place and validate the mount before testing and reloading. Restore compatible upstreams and Worker versions with the writer archive and fixed invitation cutoff intact. Recheck campaign 404s, private routes, legacy links and photo reads. Retain migrations. A separate [#82](https://github.com/razrfly/apology/issues/82) decision is required to open production.
