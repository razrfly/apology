# Slice 3 · Private delivery

> **Historical · archived 13 December 2026.** Rollout notes for the first delivery release, including a Studio build path that is now a manual fallback. Current delivery checks are in [account and delivery tests](../account-tests.md). Current release steps are in the [deployment guide](../deployment.md).

Historical rollout notes. The public writer now uses /write for new letters and requires LETTER_DELIVERY=enabled. Keep Thread for reading and replies. Roll back the public Worker and Phoenix together if reverting to guest creation.

The **Mac mini** runs production. Use the Mac Studio to build the Docker image.
The mini's service directory is `~/Services/apolojee-production`. The two
Cloudflare Workers forward /write through the MINI binding to the mini's
NGINX proxy on port 4027. Only replace the writer upstream. Keep the existing
Thread, D1 and database services in place.

## Release

1. Run `mix precommit` and `MIX_ENV=test mix composer.export`. Build the Phoenix
   release from the same commit on the Studio and load the tagged image on
   the mini. Run the existing backup and migrate with the release before
   switching the writer. Keep the previous image and proxy config.
2. Start a parallel writer on the existing Docker network with the production
   Phoenix and Clerk env files. Pass RESEND_API_KEY via a private env file.
   RESEND_FROM defaults to letters@apolojee.com. PHX_HOST must be apolojee.com.
   Keep the existing secret key base stable for invitation recovery.
3. Deploy the production ingress and public Worker from this checkout.
   Check the new writer, run nginx -t and reload. Check both /write intents,
   the public assets, and /thread. Leave the homepage on /thread.
4. Configure Resend POST /write/resend on the canonical HTTPS origin.
   Subscribe to email.delivered, email.failed, email.bounced, email.complained,
   email.suppressed, email.opened and email.clicked. Set RESEND_WEBHOOK_SECRET
   on the writer. Check signed test events. Engagement flags are internal.
   They cannot establish that a person read a letter.
5. Keep LETTER_DELIVERY unset for the gated release. Setting it to enabled
   starts the queue and allows authenticated confirmation. Before widening
   traffic, test both channels with consenting accounts including actual
   mail links and tracking redirects. Never put private links in logs.
   Removing this setting pauses dispatch and new confirmations. To roll back
   switch the proxy back to the prior writer and restore the matching Worker
   versions. Leave the additive migration and issued Thread links intact.

## Behavior

A sender reviews a saved revision before POSTing to the owner-only draft URL.
The server locks that draft, issues one exchange, and returns a receipt. Reopening
the same saved URL restores status or the private link. Invitations expire after
90 days. The queue leases jobs for two minutes and reuses a Resend idempotency
key across up to five attempts within 23 hours. Permanent failures require review.
Bounces, complaints and suppression events block future sends to that address.
Run `MIX_ENV=test mix run --no-start scripts/preview_letters.exs` for local previews.
