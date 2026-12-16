# Screen Lab

Open a real Apolojee letter as Jeff, reply, and see the result as Cindy. The lab starts its own Phoenix endpoint and Chromium. It needs no running server, sign-in or mail provider. Use the [Mix task index](../README.md#mix-tasks) for a short reference.

Screen Lab is the first reference for current application screens. The design index at `/brand` holds simulations and earlier studies, not the live reader.

## Two ways to run it

| | Guest launcher | Signed-in browser suite |
| --- | --- | --- |
| Command | `mix playground <scenario>`, plus `verify` and `capture` | `mix test test/screen_lab_accounts_test.exs --include screen_lab_browser` |
| People | Jeff as a guest with the invitation. Cindy with the sender return link | Cindy, Jeff and a third person, each signed in to an account |
| Covers | The reader, every reply path and both viewport sizes | Saving, My letters, account isolation, preferences, logout and reply emails |
| Database | Isolated `apology_screen_lab` | Test database sandbox, rolled back afterwards |
| Providers | None | None. An in-process substitute stands in for Clerk and mail stays in local Swoosh |

Both are simulated provider checks. Neither loads the real Clerk widget or sends mail. Live testing uses a Clerk Development instance or an authorized production release. See [account and delivery tests](account-tests.md).

## Dario campaign

Follow the quick start below, including the Playwright install. On a fresh checkout run `mix assets.setup` and `mix assets.build` to provide the LiveView JavaScript bundle. Run `mix playground setup` again after migrations. Start `mix playground campaign.dario` in a clean development shell. The two Chromium profiles and any additional browser at the printed loopback address share a temporary campaign in `apology_screen_lab`. Use fictional details only. One interactive Dario session runs at a time. The separate [persistent demo](../README.md#persistent-demo) keeps its two example signatures.

The public name starts blank. Check **Keep my name private** to count without joining the wall. The disposable lab skips the 30-second signing cooldown so that you can repeat scenarios. The persistent demo and Clerk checks retain it. See [supporter privacy](campaign-support.md).

Use the page directly or enter one command per line in the launch terminal. Scroll the second profile to **Supporters** to watch the wall change.

| Command | Result |
| --- | --- |
| `batch 9` | Add nine fictional readers. The goal is ten. |
| `name Alex River` | Sign with a public name as the selected profile. |
| `withdraw` | Remove that profile’s signature and go below the goal. |
| `sign` | Sign privately. Only the aggregate changes. Each account contributes at most one signature. |
| `switch` | Bring the other profile forward and control it. |
| `pause`, `resume` | Unpublish the example and reopen it with support intact. |
| `reset` | Reopen the example with zero signatures. |
| `quit` | Close both profiles and roll back all changes for this run. |

Batches accept 1 through 10,001. Up to 100 readers sign through the support context. Larger batches insert fixture rows in bulk and notify viewers once. Individual signatures always use the real browser controls. Use `mix playground verify campaign.dario` for the two-profile regression run or `mix playground capture campaign.dario` to also write a local gallery at `tmp/screen_lab/campaign.dario/index.html`. The latter covers the goal, the 50-person wall boundary, 10,001 signatures and seven layout widths.

### Verify campaign races and routing

Run `mix playground verify campaign.dario` with the same clean shell as the interactive lab. Verification creates a fresh randomly named schema inside the local Screen Lab database, migrates it and removes it on exit. The local role needs schema creation permission. Interactive and capture sessions still roll back a shared transaction. A forced process kill can leave an isolated schema behind.

The verifier waits for two distinct PostgreSQL connections to request the signing lock for one account. It checks the resulting wall, withdrawal, re-signing, updates during disconnect, a pause while a write is waiting, and a forced WebSocket failure followed by signed-in long polling. No Clerk or email credentials are used.

For the additional proxy rehearsal install Nginx locally and pass the executable path. The harness runs an isolated process with a temporary Unix socket. It does not modify the system configuration or start a service.

```sh
node scripts/check_campaign_routes.cjs
CAMPAIGN_NGINX="$(command -v nginx)" mix playground verify campaign.dario
```

Look for the local Worker chain success message. The harness uses the actual Worker handlers with local bindings, substitutes the canonical origin for loopback traffic, and serves the pinned writer JS. It uses a synthetic lab session acquired before the proxy test. It checks WebSockets, long polling, valid and missing CSRF tokens, private draft CRUD, browser back after session removal, and shutting off each Worker and the Nginx location. The [release rehearsal](deployment.md#campaign-routing-rehearsal) covers real TLS, Clerk, VPC transport and restricted hosts.

### Preview staff artwork

In the launch terminal enter `art path/to/file.png | Studio credit | Short description | rights confirmed` only for an asset you have permission to publish. Leave the description between pipes empty for decorative art. Use `art remove` to return to the original claw. The operator command is local to this run. There is no public upload endpoint. Draft owners cannot attach artwork or change publication.

Use a square transparent PNG or WebP with the subject in the central 80%. JPEG is also accepted. Images fit without cropping. Static files are limited to 10 MB and 25 megapixels. Only metadata-stripped WebP variants up to 480 and 1200 pixels per side, each at most 1 MB, are stored in the campaign artwork table. Replacement invalidates the previous URL. Removal, unpublishing or disabling campaigns prevents further public reads. The built-in SVG is the only approved static fallback. Broken or missing artwork frees the full text column.

Before release, decide who manages persistent imports, retention and rights records. Review social cards separately with a wide preview and verify zoom, contrast, keyboard focus and actual screen reader announcements with assistive technology.

## Testing Story cards

Run the setup below once. Launch `mix playground recipient.read`, choose **Reply to Cindy**, accept the apology and confirm. Choose **Make a Story** after the reply appears. Switch between Halfway, Reunion, Starlight and Fresh start. Check that **Cindy & Jeff** appears above the wordmark on every style. Each personalized video loops silently for six seconds. Reduced motion starts playback paused. **Share video** shows a local confirmation with the MP4 filename. No external app opens. Close the picker and type `sender` to try the other view.

In **Reunion**, choose **Change my avatar**. Jeff controls the right portrait. Choose one of four DiceBear faces or upload a fictional JPEG, PNG or WebP such as `priv/static/brand-assets/demo-2.webp`. Drag to position, adjust zoom, then confirm permission and save. Use `sender` to open Cindy’s view and repeat on the left with `demo-1.webp`. Return to Reunion to see both. **Restore default** followed by **Restore DiceBear avatar** removes just your choice. Use `mix playground setup` again if the lab database predates the avatar migration.

Accepting and apologizing back also unlocks the picker. For `recipient.request`, send a direct apology as Jeff and check that both participants can make a Story. In a fresh request, send a conditional apology as Jeff, then type `sender` and accept the condition as Cindy to unlock the picker. Pending conditions and declined letters should have no Story action.

Run `mix playground verify recipient.read` and `mix playground verify recipient.request` for both paths. The lab compares each simulated video share and fallback download against the personalized preview, checks dimensions, playback, duration, looping and reduced motion and tests cancellation, sharing errors and save-only fallback. Real Instagram availability and the OS share sheet require separate device testing with fictional letters.

## Quick start

Run from the root of a clean development checkout. Tested with Elixir 1.18.4, OTP 28, PostgreSQL 18.3, Node 23.11 and npm on macOS. Use Node 22 or newer and local PostgreSQL on 127.0.0.1 port 5432 with the development role from config/dev.exs and database creation privileges. Use a clean shell without provider credentials. Keep your normal .env file in place. The lab never needs its contents.

```sh
mix deps.get
mix compile
(cd scripts/screen_lab && npm ci && npx playwright install chromium)
mix help playground
mix playground list
mix playground setup
mix playground recipient.read
```

Dependency and Chromium installation require network access initially. The reader uses checked-in CSS, JavaScript and artwork. The guest launcher needs no writer build. The signed-in suite below also exercises the photo writer. Setup is repeatable and migrates only **apology_screen_lab**. The first launch opens a headed browser with Cindy’s apology already open. Keep the terminal attached.

## Fictional people and roles

- **Jeff** is a guest recipient using the private invitation. No account is created.
- **Cindy** uses the sender return link in a separate browser context. This demonstrates what the sender sees via that link. My letters, sign-in and reply emails are covered by the [signed-in suite](#signed-in-replies-and-email).
- A **scenario** is a named starting state. A **run** is one disposable exchange with fresh credentials. Launch opens it interactively. Capture renders the same reader headlessly. Reset ends that run and creates a new one.

## Scenario catalog

| ID | Starting view | Positive response in verify |
| --- | --- | --- |
| `recipient.read` | Jeff reads Cindy’s apology for missing a concert | Accept |
| `recipient.request` | Jeff reads Cindy’s request after a change of plans | Write an apology |

The authoritative [catalog](../dev/screen_lab/catalog.ex) feeds list, launch, verify and capture. The two cases use the real reader, normal response validation and separate participant permissions.

### Response paths

Running verify on both scenarios covers all six initial responses and all three final answers, each checked in both views.

| Scenario | Jeff’s response | Cindy’s final answer |
| --- | --- | --- |
| `recipient.read` | Accept | None. The exchange ends |
| `recipient.read` | Accept and apologize back | None |
| `recipient.read` | Decline | None |
| `recipient.request` | Write an apology | None |
| `recipient.request` | Decline | None |
| `recipient.request` | Offer a conditional apology | Accept, decline or reply in her own words |

## Walkthroughs

### Decline, inspect, reset and accept

1. Launch `mix playground recipient.read`. Click **Reply to Cindy**, **Decline**, then **Review reply**. **Decide later** returns without sending.
2. Click **Reply to Cindy** again, choose **Decline**, click **Review reply**, then confirm **Send to Cindy**. Type `sender` and press Enter in the terminal. Check that Cindy sees **Declined**. Returning to the sender reloads the exchange.
3. Type `guest` to return to Jeff. Type `reset` to close both windows and start with a fresh letter. Accept instead, confirm and type `sender`. Cindy should see **Accepted**.
4. Type `quit` or close Jeff’s window for cleanup. If you close only Cindy’s window, type `sender` to reopen it. Run `mix playground recipient.request` for a request. A written apology requires a message. For concurrent sessions use different ports and start a separate command per terminal.

### Capture and inspect

```sh
mix playground capture recipient.read
mix playground capture recipient.request
```

Open the printed index path in your browser. Each `tmp/screen_lab/<scenario>/index.html` names the scenario ID, role and viewport and links to full-page PNGs at 390 × 844 and 1240 × 900 viewport sizes. Run the same command again to refresh it. Images may be taller than the viewport. The adjacent manifest records scenario, role, light theme, viewport dimensions, time, commit, local edits and pass/fail. A failed attempt marks prior output stale and keeps the previous pair. Run one capture at a time per scenario. The ignored files stay local. The expiry date rolls forward with each UTC creation date, so screenshots taken on different days may differ. The timestamp identifies the checkout capture, not a deployment.

## Full task reference

| Command | Result |
| --- | --- |
| `mix help playground` | Offline CLI help after compilation |
| `mix playground list` | Catalog IDs and starting roles without a database |
| `mix playground setup` | Create or migrate the isolated database and its lab-only cleanup table |
| `mix playground recipient.read` | Launch an apology and wait for terminal commands |
| `mix playground recipient.request --port 4201` | Launch a request with an alternate server port |
| `mix playground capture recipient.read` | Generate a local index and two images |
| `mix playground verify recipient.read` | Exercise decline, accept and accept with a reciprocal apology in both views |
| `mix playground verify recipient.request` | Exercise decline, apology and a conditional apology with each of the three final answers in both views |
| `mix playground cleanup` | Count registered runs older than 24 hours without deleting them |
| `mix playground cleanup --apply` | Delete only those old lab exchanges after reviewing the count |

Replace the scenario ID on any browser command. Default port 4198, valid range 1024–65535. No secrets go in command arguments. Keep private links out of logs and screenshots. Production builds omit the dev tasks. The lab starts the Repo and, when needed, the endpoint, telemetry and PubSub without starting the delivery or expiry workers. A local run uses its own creation bucket. Normal HTTP quotas are unchanged.

## Troubleshooting

- **Unknown task** — use the checkout containing dev/playground.ex with MIX_ENV=dev. Run mix deps.get and mix compile before requesting help.
- **Unsafe environment** — start a clean shell without DATABASE_URL, PGHOST, PGHOSTADDR, PGSERVICE, Clerk keys, Resend keys or webhook secret. Keep RESEND_LIVE and LETTER_DELIVERY unset. The lab requires the local mail adapter. Do not copy production credentials.
- **Database missing** — check local PostgreSQL and run mix playground setup. Never use mix ecto.reset to reset a scenario.
- **Port occupied** — use --port 4201 or another free loopback port. The launcher will not reuse an existing server.
- **Chromium missing** — repeat the npm installation in Quick start. Headed launch needs a desktop. Use verify or capture on a headless machine.
- **Interrupted session** — use quit normally. After a crash, inspect cleanup before applying it. Apply also affects any lab sessions left open over 24 hours.
- **Capture failed** — inspect the terminal step, fix the dependency or screen and rerun. Check manifest status before using an older image.

## Writer deployment check

After installing the browser dependencies, follow [Writer assets](deployment.md#writer-assets) for the separate production cancellation check. It uses fictional guest drafts and does not create accounts or send invitations.

## Tips for agents

Run list, then verify both scenarios and capture the screen you changed. Check the actual outcome, not only that Chromium started. Run `node --test scripts/screen_lab/regression.test.cjs` after setup to check the CLI, browser lifecycle and network guard. Use mix precommit for the full Elixir suite. For accounts run the [signed-in suite](#signed-in-replies-and-email). The real Clerk widget and live mail are outside the lab. See [account and delivery tests](account-tests.md). [The HTTP-based recipient check](../scripts/check_recipient.cjs) creates its fixtures through `PUT /api/thread/:id` and needs a server already running. Prefer verify.

### Add a scenario

For example, to test long copy, duplicate the offer entry in the catalog under a new ID such as `recipient.long`, change its title and message and keep the offer kind. The common viewer and selectors apply to the opened reader. Add a test for its intended state. Run list, launch, verify and capture with the new ID. Inspect the narrow view for overflow. Update this guide and the command table in the same change. A different screen needs its own browser steps and assertions in scripts/screen_lab/run.cjs. Use ordinary application actions rather than injecting a mock page.

## Signed-in replies and email

After installing Screen Lab’s Chromium dependencies, run the following from the project root in a clean shell with local PostgreSQL.

```sh
mix assets.build
mix test test/screen_lab_accounts_test.exs test/apology/reply_notice_test.exs --include screen_lab_browser
MIX_ENV=test mix run --no-start scripts/preview_letters.exs
```

The build refreshes the writer assets. The test command starts a temporary loopback endpoint in the test database sandbox. Cindy confirms a request. Jeff opens and saves it, sends a conditional apology and reads Cindy’s answer. A third account tries both links. The check covers preference changes, logout, and one local Swoosh email for each participant. ExUnit rolls back the fixtures. The browser test is opt-in. The queue tests run with ordinary `mix test` too.

The test signs short-lived tokens with an ephemeral key and uses the existing session controller. An in-process Clerk substitute handles verification and revocation. No new login route, provider credentials or real emails are needed. This checks our session handling and the sign-in redirect, but skips the external Clerk widget. The second command writes six examples from the shared renderer to `tmp/letter-emails/index.html`.

### Delivery behavior

Apply the reply notices migration before starting the updated app. The existing `LETTER_DELIVERY=enabled` worker picks up committed replies. The author of the confirmed draft receives the first update. Only the account that explicitly saved the invitation can receive an update on the final answer. The invitation email address is never used for this purpose. Turn updates off in **My letters**.

Each turn has one queue row and a stable Resend idempotency key. A temporary failure is retried up to five total attempts within 23 hours. Check `reply_notices.status` separately from the original invitation. A skipped row indicates that the delivery window closed or eligibility changed, including expiry, a changed address, opt-out or suppression. No private link or reply content belongs in this queue.
