# Deploying Apolojee

Start with the private operator guide at `~/.config/apolojee/deployment.md` on the deployment Mac. It contains the SSH destinations, Docker recipe, migration commands, proxy switch and rollback steps. It is shared by all worktrees on that machine. On other machines obtain the guide through the operator. Keep host details, environment files and credentials out of Git and chat.

## Choose the release path

| Change | Production destination |
| --- | --- |
| Public pages, branding, archive, writer CSS or JS | Public Worker in `cloudflare/`. Despite the name `apolojee-exchange-preview`, this serves **apolojee.com**. |
| Writer templates, controllers, Clerk or PostgreSQL | Phoenix writer on the Mac mini. Build the image on the Mac Studio. Deploy matching public assets when needed. |
| New Phoenix paths | Update the public Worker, `cloudflare/production-ingress/worker.js`, the origin proxy and Phoenix router together. |
| Existing private exchanges | Use `/write` for creation. Keep `/thread#…` and `/thread/card/…` for existing and new conversations. Legacy `/private.html` and `/api/exchange` use D1. Preserve existing links. |

A GitHub merge alone does not deploy. The live writer depends on both the public Worker and a running Phoenix release. A 200 from `/write` alone can be the static fallback.

For delivery changes, also follow [Slice 3](slice-three.md). The public writer requires LETTER_DELIVERY=enabled. Preserve the secret key base. Check queue and webhook readiness before enabling delivery.

## Release checklist

1. Confirm release authorization and use a clean checkout of the intended merged commit. Run `mix precommit`. Compare the deployed versions and record rollback targets before changing them.
2. For backend changes follow the private guide to back up PostgreSQL, apply reviewed migrations, stage a parallel container, test it and switch the appropriate upstream. Production keys belong only in the origin environment.
3. For Cloudflare changes use the project configuration in each directory. Review the build and bindings with a dry run first. Deploy only the affected Workers. The public build exports the writer bundles using Mix. Never deploy from a checkout containing unrelated edits.

```sh
# Run from the repository root. Inspect each dry run before the corresponding deploy.
(cd cloudflare/production-ingress && npx wrangler deploy --dry-run)
(cd cloudflare && npx wrangler deploy --dry-run)
```

```sh
# Only for an ingress change
(cd cloudflare/production-ingress && npx wrangler deploy --message "$(git rev-parse --short HEAD) ingress")
```

```sh
# For public site or writer assets
(cd cloudflare && npx wrangler deploy --message "$(git rev-parse --short HEAD) public")
```

4. Verify the [offer](https://apolojee.com/write?intent=offer) and [request](https://apolojee.com/write?intent=request) paths at phone and desktop widths. Confirm the composer has `data-auth="enabled"`, Clerk loads, and cancel returns to delivery with the draft intact. With an authorized test account, save, refresh, edit, verify the same draft URL and sign out. Never use development test codes in production.
5. Check `/thread`, `/privacy` and `/data-deletion`. If a check fails, restore the previous affected Worker or upstream per the private guide. Report exactly what was verified and update both guides if the topology changes.

## Themed share cards

Run migration 20261212000002 before upgrading the writer and Thread. Both services need the same schema and release. Include rsvg-convert (Debian librsvg2-bin) and a sans-serif font such as fonts-liberation in the runtime image. Without the renderer, the title still follows the chosen privacy setting but the artwork falls back to the neutral PNG for the chosen theme. Verify personalized PNG rendering inside the image before rollout.

Pass /thread/card/<uuid> and its /image.png subpath through the origin proxy to the upgraded Thread service. Keep the existing /thread, /thread-assets and /api/thread routes. Deploy both Workers, including new brand assets. Check that the neutral and personalized previews return the right title, image and expiry status and that the full link opens in a signed-out browser. Never log the full invitation. See the [invitation library](design/invitations/README.md).

The Phase 1 release runs the writer and Thread from one Phoenix image behind the existing proxy. Check both upstreams and keep them on the same release when changing shared exchange behavior. The previous separate services are retained for rollback. See the private operator guide for the current recipe.

### Private invitations

1. Check the earliest private exchange deadline and take a database backup. Schedule a coordinated cutover. Record **one absolute UTC instant** exactly 168 hours after cutover as `INVITE_CUTOFF_UTC` (ISO 8601 with trailing Z). Set it on both Phoenix services and the public Worker, using the same value on subsequent deploys. Never compute it from process start. Missing configuration disables the old path immediately.
2. Pause writes, mail dispatch and the old hourly purge on every instance. Run migration `20261213000001` before starting the matching release. It replaces the former recipient column, so old processes cannot run against this schema. Verify sender and recipient counts against linked drafts and previously saved recipients, creation timestamps and unchanged guest deadlines. Do not restart old purge code against retained letters. Recover with a compatible release or restore the pre-cutover snapshot before reopening writes.
3. Deploy the public Worker and rebuilt writer assets together with the reader and writer. Both `/letter/*` and temporary `/invite/*` go to the existing ingress path `/thread` with the opaque value in a private header. Forward the legacy marker for the old path. Exclude both paths and headers from logs, tracing and analytics. Never cache preview HTML or open responses.
4. Verify preview GET and deliberate POST for each path on a fictional exchange before reopening delivery. Check static writer sign-in, explicit save on return, Sent, Received, and revocation. After the cutoff the old path must return 404 without a redirect. Copying a fresh link from Sent uses the new path and keeps the original guest deadline.
