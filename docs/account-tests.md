# Account and delivery tests

Checks for sign-in, saved letters and email. Use fictional names and synthetic accounts only. For the reader and replies, start with [Screen Lab](screen-lab.md).

| Check | Needs | Touches a live provider |
| --- | --- | --- |
| `mix precommit` | Local PostgreSQL | No |
| [Signed-in browser suite](screen-lab.md#signed-in-replies-and-email) | Screen Lab’s Chromium | No. An in-process substitute stands in for Clerk and mail stays in local Swoosh |
| `scripts/preview_letters.exs` | Nothing running | No |
| `scripts/check_composer.cjs` | A local server and Playwright | No |
| `scripts/check_appearance.cjs` | A local server and Playwright | No. Delivery is simulated |
| `scripts/check_writer.cjs`, `check_account.cjs`, `check_letters.cjs` | A local server with Clerk Development keys | Yes. The Clerk Development instance |
| Production verification | An authorized release | Yes. See the [deployment guide](deployment.md#verify) |

## Without credentials

```sh
mix precommit
mix test test/screen_lab_accounts_test.exs test/apology/reply_notice_test.exs --include screen_lab_browser
MIX_ENV=test mix run --no-start scripts/preview_letters.exs
```

The last command writes six examples from the shared [LetterEmail](../lib/apology/letter_email.ex) renderer to `tmp/letter-emails/index.html`.

For the guest writer, start a local server, make Playwright available on NODE_PATH, set BASE_URL to that origin and run `node scripts/check_composer.cjs`. Set CHROME_CHANNEL=chrome to use installed Chrome. Each intent keeps a separate sessionStorage draft with a 30-minute idle limit.

## With a Clerk Development instance

Load the two Clerk test keys from your trusted, ignored `.env` file in the project root. Keep the secret on the server. The Development instance must allow verified email codes and must not require a username. Use localhost consistently.

```sh
mix ecto.migrate
set -a
source .env
set +a
PORT=4077 mix phx.server
```

With the same keys exported in a second shell and Chrome installed:

```sh
npm install --prefix tmp/check --ignore-scripts @clerk/testing @clerk/backend @playwright/test
NODE_PATH="$PWD/tmp/check/node_modules" node scripts/check_writer.cjs
NODE_PATH="$PWD/tmp/check/node_modules" node scripts/check_account.cjs
NODE_PATH="$PWD/tmp/check/node_modules" node scripts/check_letters.cjs
```

These create or reuse a synthetic Clerk Development user and write sample drafts on each run. `check_writer.cjs` exercises returning-user email verification, cancellation, refresh, editing and logout at phone and desktop widths. The email-only writer check opts into remembering a signature on an offer, signs out and signs back in for a request. It verifies a one-off signature leaves the saved preference intact. First registration and social consent need a manual walkthrough.

### Campaign beta check

Prepare the [isolated campaign database](../README.md#local-public-campaign) first. Load the Clerk Development keys as above. Start this server on localhost with the demo login disabled.

```sh
CAMPAIGN_LAB=1 CAMPAIGN_CLERK=1 PORT=4078 mix phx.server
```

With the same test keys and the browser packages above, run this in another shell.

```sh
NODE_PATH="$PWD/tmp/check/node_modules" node scripts/check_campaign.cjs
```

This uses the synthetic account from the writer checks. Start with no existing signature on the example. Before every run, ensure at least 30 seconds have passed since this account last signed any campaign, even if it has since withdrawn. Withdrawal does not reset the signing cooldown. It verifies sign-in return, the unchecked public default, private support, reload, withdrawal, draft creation and deletion, then signs out. Use the local demo separately for cross-browser checks.

### Manual walkthrough

Open [Make an apology](http://localhost:4077/write?intent=offer) or [Request an apology](http://localhost:4077/write?intent=request).

1. Write, preview and choose private link or email. Go back to delivery during sign-in. Check the recipient, message, signature and delivery choice survive.
2. Continue with email. For a first registration, complete any human verification prompt, then enter the code. Repeat with an existing user and test each social provider.
3. Refresh the saved URL, edit and save again. The URL should not change. Open another composer while signed in to check that it skips login.
4. Open [My letters](http://localhost:4077/write?view=letters) and check Sent and any Received letters you explicitly saved.
5. Sign out. The saved URL should no longer reveal the letter. Sign back in as the same user to reach it again.

Authenticated drafts stay in local PostgreSQL until removed. Clearing edits in a tab does not delete a saved copy. Restarting the server invalidates local Phoenix sessions.

## Delivery behavior to check

A sender reviews a saved revision before confirming. The server locks that draft, issues one letter and returns a receipt. Reopening the same saved URL restores the status or the private link. Guest access ends at the original 90-day deadline or earlier revocation.

The queue leases jobs for two minutes and reuses a Resend idempotency key across up to five attempts within 23 hours. Permanent failures require review. Bounces, complaints and suppression events block future sends to that address. Reply notices follow the rules in [Screen Lab’s delivery notes](screen-lab.md#delivery-behavior).

These checks use the local mailbox or test adapter. Keep `RESEND_LIVE` unset. Confirm the adapter before testing delivery and use only consenting accounts for live mail.
