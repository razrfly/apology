import Config

# config/runtime.exs is executed for all environments, including
# during releases. It is executed after compilation and before the
# system starts, so it is typically used to load production configuration
# and secrets from environment variables or elsewhere. Do not define
# any compile-time configuration in here, as it won't be applied.
# The block below contains prod specific runtime configuration.

# ## Using releases
#
# If you use `mix release`, you need to explicitly enable the server
# by passing the PHX_SERVER=true when you start it:
#
#     PHX_SERVER=true bin/apology start
#
# Alternatively, you can use `mix phx.gen.release` to generate a `bin/server`
# script that automatically sets the env var above.
config :apology,
       :campaigns_enabled,
       config_env() == :test or (config_env() == :dev and System.get_env("CAMPAIGN_LAB") == "1") or
         System.get_env("PUBLIC_CAMPAIGNS") == "1"

if cutoff = System.get_env("INVITE_CUTOFF_UTC") do
  {:ok, instant, 0} = DateTime.from_iso8601(cutoff)
  config :apology, :invite_cutoff, instant
end

if System.get_env("PHX_SERVER") do
  config :apology, ApologyWeb.Endpoint, server: true
end

if config_env() == :prod do
  database_url =
    System.get_env("DATABASE_URL") ||
      raise """
      environment variable DATABASE_URL is missing.
      For example: ecto://USER:PASS@HOST/DATABASE
      """

  maybe_ipv6 = if System.get_env("ECTO_IPV6") in ~w(true 1), do: [:inet6], else: []

  config :apology, Apology.Repo,
    # ssl: true,
    url: database_url,
    pool_size: String.to_integer(System.get_env("POOL_SIZE") || "10"),
    # For machines with several cores, consider starting multiple pools of `pool_size`
    # pool_count: 4,
    socket_options: maybe_ipv6

  # The secret key base is used to sign/encrypt cookies and other secrets.
  # A default value is used in config/dev.exs and config/test.exs but you
  # want to use a different value for prod and you most likely don't want
  # to check this value into version control, so we use an environment
  # variable instead.
  secret_key_base =
    System.get_env("SECRET_KEY_BASE") ||
      raise """
      environment variable SECRET_KEY_BASE is missing.
      You can generate one by calling: mix phx.gen.secret
      """

  host = System.get_env("PHX_HOST") || "example.com"
  port = String.to_integer(System.get_env("PORT") || "4000")

  config :apology, :dns_cluster_query, System.get_env("DNS_CLUSTER_QUERY")

  config :apology, ApologyWeb.Endpoint,
    url: [host: host, port: 443, scheme: "https"],
    http: [
      # Enable IPv6 and bind on all interfaces.
      # Set it to  {0, 0, 0, 0, 0, 0, 0, 1} for local network only access.
      # See the documentation on https://hexdocs.pm/bandit/Bandit.html#t:options/0
      # for details about using IPv6 vs IPv4 and loopback vs public addresses.
      ip: {0, 0, 0, 0, 0, 0, 0, 0},
      port: port
    ],
    secret_key_base: secret_key_base

  # ## SSL Support
  #
  # To get SSL working, you will need to add the `https` key
  # to your endpoint configuration:
  #
  #     config :apology, ApologyWeb.Endpoint,
  #       https: [
  #         ...,
  #         port: 443,
  #         cipher_suite: :strong,
  #         keyfile: System.get_env("SOME_APP_SSL_KEY_PATH"),
  #         certfile: System.get_env("SOME_APP_SSL_CERT_PATH")
  #       ]
  #
  # The `cipher_suite` is set to `:strong` to support only the
  # latest and more secure SSL ciphers. This means old browsers
  # and clients may not be supported. You can set it to
  # `:compatible` for wider support.
  #
  # `:keyfile` and `:certfile` expect an absolute path to the key
  # and cert in disk or a relative path inside priv, for example
  # "priv/ssl/server.key". For all supported SSL configuration
  # options, see https://hexdocs.pm/plug/Plug.SSL.html#configure/1
  #
  # We also recommend setting `force_ssl` in your config/prod.exs,
  # ensuring no data is ever sent via http, always redirecting to https:
  #
  #     config :apology, ApologyWeb.Endpoint,
  #       force_ssl: [hsts: true]
  #
  # Check `Plug.SSL` for all available options in `force_ssl`.

  # ## Configuring the mailer
  #
  # In production you need to configure the mailer to use a different adapter.
  # Here is an example configuration for Mailgun:
  #
  #     config :apology, Apology.Mailer,
  #       adapter: Swoosh.Adapters.Mailgun,
  #       api_key: System.get_env("MAILGUN_API_KEY"),
  #       domain: System.get_env("MAILGUN_DOMAIN")
  #
  # Most non-SMTP adapters require an API client. Swoosh supports Req, Hackney,
  # and Finch out-of-the-box. This configuration is typically done at
  # compile-time in your config/prod.exs:
  #
  #     config :swoosh, :api_client, Swoosh.ApiClient.Req
  #
  # See https://hexdocs.pm/swoosh/Swoosh.html#module-installation for details.
end

# The production composer is opt-in. Static exports never include runtime keys.
if config_env() == :prod and System.get_env("CLERK_ENABLED") == "true" do
  public = System.fetch_env!("CLERK_PUBLISHABLE_KEY")
  secret = System.fetch_env!("CLERK_SECRET_KEY")
  expected = "pk_live_" <> Base.encode64("clerk.apolojee.com$", padding: false)

  unless String.trim_trailing(public, "=") == expected and String.starts_with?(secret, "sk_live_") do
    raise "Expected Apolojee production Clerk keys"
  end

  config :apology, :clerk,
    public: public,
    secret: secret,
    issuer: "https://clerk.apolojee.com",
    origin: "https://apolojee.com",
    static_writer: true
end

if config_env() == :dev do
  if System.get_env("CAMPAIGN_LAB") == "1" do
    config :apology, ApologyWeb.Endpoint,
      secret_key_base: Base.encode64(:crypto.strong_rand_bytes(64))
  end

  config :apology, :campaign_clerk, System.get_env("CAMPAIGN_CLERK") == "1"
  public = System.get_env("CLERK_PUBLISHABLE_KEY")
  secret = System.get_env("CLERK_SECRET_KEY")

  if match?("pk_test_" <> _, public) and match?("sk_test_" <> _, secret) do
    domain =
      public
      |> String.replace_prefix("pk_test_", "")
      |> Base.decode64!(padding: false)
      |> String.trim_trailing("$")

    unless Regex.match?(~r/^[a-z0-9-]+\.clerk\.accounts\.dev$/, domain),
      do: raise("Invalid Clerk development domain")

    config :apology, :clerk,
      public: public,
      secret: secret,
      issuer: "https://" <> domain,
      origin: "http://localhost:" <> System.get_env("PORT", "4005")

    config :apology, ApologyWeb.Endpoint,
      secret_key_base: Base.encode64(:crypto.strong_rand_bytes(64))

    config :apology, Apology.Repo, log: false
  end
end

# Development stays on the local mailbox unless explicitly opted in.
if config_env() == :prod or (config_env() == :dev and System.get_env("RESEND_LIVE") == "true") do
  local =
    if config_env() == :dev and File.exists?(".env"),
      do: Dotenv.parse_contents(File.read!(".env")),
      else: %{}

  key = System.get_env("RESEND_API_KEY") || local["RESEND_API_KEY"]
  sender = System.get_env("RESEND_FROM") || local["RESEND_FROM"]

  if key || sender || config_env() == :dev do
    sender = sender || "letters@apolojee.com"

    unless is_binary(key) and String.trim(key) != "" and is_binary(sender) and
             Regex.match?(~r/^[^@\s]+@[^@\s]+$/, sender) do
      raise "Check RESEND_API_KEY and the optional RESEND_FROM address"
    end

    config :swoosh, api_client: Swoosh.ApiClient.Req
    config :apology, Apology.Mailer, adapter: Swoosh.Adapters.Resend, api_key: key
    config :apology, :letter_sender, sender
  end
end

config :apology,
  delivery_enabled: System.get_env("LETTER_DELIVERY") == "enabled" and config_env() != :test,
  resend_webhook_secret: System.get_env("RESEND_WEBHOOK_SECRET")

if config_env() == :prod and System.get_env("LETTER_DELIVERY") == "enabled" do
  for name <- ~w(RESEND_API_KEY RESEND_WEBHOOK_SECRET PHX_HOST) do
    if String.trim(System.fetch_env!(name)) == "", do: raise("Missing #{name}")
  end
end

config :apology, :photos,
  private_ingress: config_env() == :prod,
  enabled: System.get_env("PHOTOS_ENABLED") == "true",
  bucket: System.get_env("R2_PHOTOS_BUCKET"),
  account: System.get_env("R2_ACCOUNT_ID"),
  access_key_id: System.get_env("R2_PHOTOS_ACCESS_KEY_ID"),
  secret_access_key: System.get_env("R2_PHOTOS_SECRET_ACCESS_KEY")
