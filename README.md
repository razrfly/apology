# Apology

To start your Phoenix server:

* Run `mix setup` to install and setup dependencies
* Start Phoenix endpoint with `mix phx.server` or inside IEx with `iex -S mix phx.server`

Now you can visit [`localhost:4000`](http://localhost:4000) from your browser.

See the [Apolojee production deployment guide](docs/deployment.md) for the Cloudflare and Phoenix release paths, verification and rollback.

## Learn more

* Official website: https://www.phoenixframework.org/
* Guides: https://hexdocs.pm/phoenix/overview.html
* Docs: https://hexdocs.pm/phoenix
* Forum: https://elixirforum.com/c/phoenix-forum
* Source: https://github.com/phoenixframework/phoenix

## Private exchanges during the Phoenix migration

Run `mix ecto.migrate` and open `/thread` on the Phoenix server. New Phoenix links use
`/thread#<uuid>.<participant-key>`. The same Thread component renders the sender and
recipient views. The browser sends the participant key in the Authorization header
to `/api/thread/:id`. The API returns the authorized participant's role, available
choices, conversation data, and rendered view. Invitations and return links grant
access to their holder. Expired records are immediately unreadable and are pruned hourly.

The public MVP in `cloudflare/` still owns `/private.html`, its assets,
and `/api/exchange/:id` on the apex, www, and workers.dev hosts. It stores those
exchanges in D1. Phoenix stores new exchanges in Postgres. Never send a D1 link to
the Phoenix API or copy its fragment into a server redirect.

For a staged rollout, deploy Phoenix with Postgres on a separate HTTPS origin,
run its migrations, and test a fresh invitation and return link there. Change the
public site's new-exchange entry point only after verifying that origin. Keep the
legacy hosts and routes available for at least 90 days after the last legacy
creation. Keep the Phoenix origin available for links it issues even if new traffic
is switched back.

## Guest composer (Slice 1)

Run Phoenix with the asset watchers and open the homepage. Its two writing
actions select /write?intent=offer or /write?intent=request. Each intent has a
separate sessionStorage draft. Only the step is saved in browser history.
The guest fallback ends before sign-in. With Clerk enabled, [Slice 2](docs/slice-two.md)
lets a verified writer save and edit private drafts. Delivery is a separate step.

For the browser smoke test, make Playwright available on NODE_PATH, set BASE_URL
to your local Phoenix origin and run `node scripts/check_composer.cjs`. Set
CHROME_CHANNEL=chrome to use installed Chrome.

The public Cloudflare Worker keeps homepage visitors on /thread by default.
The Worker build runs `MIX_ENV=test mix composer.export` from the repository
root with Mix dependencies installed. This renders the same two Phoenix
templates and minified app bundles into ignored static assets without starting
Postgres or exporting session data. The existing Thread origin is unchanged.
Check /write and both /writer asset responses on staging.
Set GUEST_COMPOSER=enabled on the Worker only for a review environment while
sign-in and sending are unfinished. Removing that variable restores the old entry
points. Existing /thread links and legacy D1 routes stay on their original backends.

Production runs on the Mac mini. The Mac Studio builds Phoenix releases. See [private delivery](docs/slice-three.md) and [writer authentication](docs/slice-two.md).
