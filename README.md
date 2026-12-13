# Apology

To start your Phoenix server:

* Run `mix setup` to install and setup dependencies
* Start Phoenix endpoint with `mix phx.server` or inside IEx with `iex -S mix phx.server`

Now you can visit [`localhost:4005`](http://localhost:4005) from your browser.

See the [Apolojee production deployment guide](docs/deployment.md) for the Cloudflare and Phoenix release paths, verification and rollback.

## Mix tasks

### Screen Lab

For signed-in replies and local notification tests, see [Screen Lab’s account walkthrough](docs/screen-lab.md#signed-in-replies-and-email). The light and dark invitations and updates share one [email template](lib/apology/letter_email.ex).

Simulate an apology or request, switch between sender and guest, or capture both reader sizes. Follow [Screen Lab setup and walkthroughs](docs/screen-lab.md) for prerequisites and troubleshooting. From the project root in a clean development shell with local PostgreSQL:

```sh
mix deps.get
mix compile
(cd scripts/screen_lab && npm ci && npx playwright install chromium)
mix playground setup
mix playground recipient.read
```

| Local custom task | Description |
| --- | --- |
| `mix help playground` | Show examples, options and cleanup behavior |
| `mix playground list` | List scenarios and starting roles |
| `mix playground setup` | Create and migrate only the isolated lab database |
| `mix playground recipient.read` | Open Cindy’s apology as Jeff |
| `mix playground recipient.request` | Open Cindy’s apology request as Jeff |
| `mix playground verify recipient.read` | Check two outcomes as both participants headlessly |
| `mix playground capture recipient.read` | Generate a mobile and desktop reader index under tmp/screen_lab |
| `mix playground cleanup` | Count lab runs older than 24 hours. Add `--apply` to delete them |

Both IDs work with verify and capture. Type `sender`, `guest`, `reset` or `quit` in the launch terminal. Reset replaces only this fictional exchange.

### Project aliases

| Task | Description |
| --- | --- |
| `mix setup` | Prepare dependencies, normal development database and assets |
| `mix ecto.setup` | Create, migrate and seed the configured database |
| `mix ecto.reset` | **Destructive** — drop and recreate the configured database. Never needed for Screen Lab |
| `mix test` | Prepare the test database and run ExUnit |
| `mix assets.setup` / `mix assets.build` | Install build tools or compile local assets |
| `mix composer.export` | Build and export the writer assets |
| `mix assets.deploy` | Minify and digest release assets |
| `mix precommit` | Compile with warnings as errors, unlock unused dependencies, format and test |

## Learn more

* Official website: https://www.phoenixframework.org/
* Guides: https://hexdocs.pm/phoenix/overview.html
* Docs: https://hexdocs.pm/phoenix
* Forum: https://elixirforum.com/c/phoenix-forum
* Source: https://github.com/phoenixframework/phoenix

## Private exchanges during the Phoenix migration

Use [Screen Lab](docs/screen-lab.md) to open a local exchange. Current invitations use
`/letter/<opaque-key>`. The sender return view and older participant links use
`/thread#<uuid>.<participant-key>`. The browser sends the participant key in the Authorization header
to `/api/thread/:id`. The API returns the authorized participant's role, available
choices, conversation data, and rendered view. Invitations and return links grant
access to their holder. Guest access ends at the original 90-day deadline or earlier revocation. Sent and explicitly
saved Received entries survive expiry until deleted. The hourly sweep removes expired cards
and unretained exchanges. See [the cutover guide](docs/deployment.md#private-invitations)
for the seven-day transition from the old URL.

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
