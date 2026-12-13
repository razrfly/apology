# Slice 2 · Private saved drafts

> **Historical · archived 13 December 2026.** Rollout notes for the first saved-draft release. Sending now ships and the homepage opens /write. Current account checks are in [account and delivery tests](../account-tests.md). Current release steps are in the [deployment guide](../deployment.md).

Run Phoenix on localhost. Load the two test keys from your trusted, ignored .env file in the project root. Keep the secret on the server.

```sh
mix ecto.migrate
set -a
source .env
set +a
PORT=4077 mix phx.server
```

Open [Make an apology](http://localhost:4077/write?intent=offer) or [Request an apology](http://localhost:4077/write?intent=request). Use localhost consistently. The Development instance must allow verified email codes and must not require a username. Static exports retain the guest-only flow.

1. Write, preview and select private link or email. Try Back to delivery during sign-in. Check the recipient, message, signature and delivery choice.
2. Continue with email. For a first registration, complete any human verification prompt, then enter the code. Repeat with an existing user and test each social provider manually.
3. Refresh the saved URL, edit and save again. The URL should be unchanged. Open another composer while signed in to check that it skips login.
4. Sign out. The saved URL should no longer reveal the letter. Sign back in as the same user to access that URL. Keep the URL for now, as there is no dashboard in this slice.

Guest data stays in session storage with the original 30-minute idle limit. Authenticated drafts are stored in the local PostgreSQL database until removed. Clearing edits in a tab does not delete a saved copy. Neither delivery method sends anything. Restarting this server invalidates local Phoenix sessions.

## Automated checks

Run `mix precommit`. With the development server running on port 4077 and the same test keys exported in a second shell, run the browser checks with Chrome installed:

```sh
npm install --prefix tmp/check --ignore-scripts @clerk/testing @clerk/backend @playwright/test
NODE_PATH="$PWD/tmp/check/node_modules" node scripts/check_writer.cjs
```

This creates or reuses a synthetic Clerk Development user and writes two sample drafts per run. It exercises returning-user email verification, cancellation, refresh, editing and logout in phone and desktop viewports. First registration and social consent require a separate manual walkthrough.

## Production

Run the letter_drafts migration on the Phoenix origin before enabling sign-in. Set CLERK_ENABLED=true with the live CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in the Phoenix environment only. Set PHX_HOST=apolojee.com. Never put secrets in Worker assets. Deploy the production ingress and public Worker from the same commit.

Verify both /write intents on the apex domain, cancel and retry, then sign in and check the same saved URL after refresh. The homepage retains /thread until delivery ships. Disabling CLERK_ENABLED on Phoenix restores guest-only writing.
