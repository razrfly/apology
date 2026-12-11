# Apology

To start your Phoenix server:

* Run `mix setup` to install and setup dependencies
* Start Phoenix endpoint with `mix phx.server` or inside IEx with `iex -S mix phx.server`

Now you can visit [`localhost:4000`](http://localhost:4000) from your browser.

Ready to run in production? Please [check our deployment guides](https://hexdocs.pm/phoenix/deployment.html).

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
