# Apolojee

Write or request a private apology. The other person reads it and replies. A Phoenix application behind a Cloudflare Worker.

## Where things are

| Task | Current entry point |
| --- | --- |
| Write or request an apology | `/write?intent=offer` and `/write?intent=request` |
| Open a private letter | `/letter/<token>` for both intents |
| Sent and explicitly saved Received letters | `/write?view=letters` |
| Accounts, storage and email | Clerk, PostgreSQL, Resend via the shared [LetterEmail](lib/apology/letter_email.ex) renderer |
| Run real screens | Screen Lab in [docs/screen-lab.md](docs/screen-lab.md), including the opt-in signed-in test and local email previews |
| Test accounts and delivery | [docs/account-tests.md](docs/account-tests.md) |
| Deploy | `apolojee-deploy` on the configured deployment machine. Direct Mini build by default. Studio is a manual fallback. See [docs/deployment.md](docs/deployment.md) |
| Launch status | [#44](https://github.com/razrfly/apology/issues/44) |

[AGENTS.md](AGENTS.md#where-things-are) is the detailed reference. It lists the files behind each flow and the [compatibility routes](AGENTS.md#compatibility-routes) that keep older links working.

## Run it locally

* Run `mix setup` to install and set up dependencies
* Start the Phoenix endpoint with `mix phx.server` or inside IEx with `iex -S mix phx.server`

Now you can visit [`localhost:4005`](http://localhost:4005) from your browser. The homepage’s two writing actions open the writer at `/write`.

## Mix tasks

### Screen Lab

For signed-in replies and local notification tests, see [Screen Lab’s account walkthrough](docs/screen-lab.md#signed-in-replies-and-email) and [account and delivery tests](docs/account-tests.md). The light and dark invitations and updates share one [email template](lib/apology/letter_email.ex).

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
| `mix playground verify recipient.read` | Check all offer outcomes, [animated Story previews](docs/story-video.md), Reunion avatar changes, MP4 fallback downloads and simulated sharing |
| `mix playground verify recipient.request` | Check all request outcomes and the accepted conditional Story flow |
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
| `MIX_ENV=test mix composer.export` | Verify the pinned writer bundles and export the static pages and retained releases |
| `PIN_WRITER_ASSETS=1 MIX_ENV=test mix composer.export` | Prepare a new [writer asset version](docs/deployment.md#writer-assets) after intentionally changing a bundle |
| `mix assets.deploy` | Minify and digest release assets |
| `mix precommit` | Compile with warnings as errors, unlock unused dependencies, format and test |

## Private letters

Use [Screen Lab](docs/screen-lab.md) to open a local letter. Invitations use `/letter/<opaque-key>`. The sender return view and older participant links use `/thread#<uuid>.<participant-key>`. Invitations and return links grant access to their holder. Guest access ends at the original 90-day deadline or earlier revocation. Sent and explicitly saved Received entries survive expiry until deleted. The hourly sweep removes expired cards and unretained exchanges.

The public Worker in `cloudflare/` serves the static pages and forwards the writer and reader to Phoenix. Its build runs `MIX_ENV=test mix composer.export` to verify the committed bundles and render the fallback writer into the ignored public directory. The Worker also still owns the older D1 application at `/private.html`. See [compatibility routes](AGENTS.md#compatibility-routes) before changing any of these paths.

Earlier designs live in the [design archive](docs/design/README.md). Earlier rollout notes live in [docs/archive](docs/archive).

## Learn more about Phoenix

* Official website: https://www.phoenixframework.org/
* Guides: https://hexdocs.pm/phoenix/overview.html
* Docs: https://hexdocs.pm/phoenix
* Forum: https://elixirforum.com/c/phoenix-forum
* Source: https://github.com/phoenixframework/phoenix
