defmodule Apology.Clerk do
  @moduledoc "Verify short-lived Clerk session tokens and check live sessions before accessing drafts."
  alias Apology.{Accounts.User, Repo}

  def config, do: Application.get_env(:apology, :clerk, [])
  def public, do: config()[:public]

  def login(token) do
    with {:ok, sid, sub} <- verify(token),
         true <- active?(sid, sub),
         {:ok,
          %{"id" => ^sub, "primary_email_address_id" => primary, "email_addresses" => addresses} =
            profile}
         when is_binary(primary) <- get("/users/" <> sub),
         %{"email_address" => email, "verification" => %{"status" => "verified"}} <-
           Enum.find(addresses, &(&1["id"] == primary)),
         name =
           Enum.map_join(["first_name", "last_name"], " ", &(profile[&1] || "")) |> String.trim(),
         {:ok, user} <-
           %User{}
           |> User.changeset(%{clerk_id: sub, email: email, display_name: name})
           |> Repo.insert(
             conflict_target: :clerk_id,
             on_conflict: {:replace, [:email, :display_name, :updated_at]},
             returning: true
           ) do
      {:ok,
       %{id: user.id, sid: sid, sub: sub, first_name: String.trim(profile["first_name"] || "")}}
    else
      _ -> :error
    end
  end

  def current(writer) do
    case lookup(writer) do
      {:ok, user} -> user
      :error -> nil
    end
  end

  def lookup(%{id: id, sid: sid, sub: sub}) do
    case get("/sessions/" <> sid) do
      {:ok, %{"status" => "active", "user_id" => ^sub, "id" => ^sid}} ->
        {:ok, Repo.get_by(User, [id: id, clerk_id: sub], log: false)}

      :error ->
        :error

      _ ->
        {:ok, nil}
    end
  end

  def lookup(_), do: {:ok, nil}

  def active?(sid, sub) do
    match?(
      {:ok, %{"status" => "active", "user_id" => ^sub, "id" => ^sid}},
      get("/sessions/" <> sid)
    )
  end

  def revoke(sid), do: request(:post, "/sessions/" <> sid <> "/revoke")
  defp get(path), do: request(:get, path)

  defp request(method, path) do
    opts = [
      method: method,
      url: "https://api.clerk.com/v1" <> path,
      auth: {:bearer, config()[:secret]},
      retry: false,
      redirect: false,
      receive_timeout: 5000
    ]

    case Req.request(opts ++ Keyword.get(config(), :options, [])) do
      {:ok, %{status: 200, body: body}} -> {:ok, body}
      {:ok, %{status: 404}} when method == :get -> :missing
      _ -> :error
    end
  end

  def verify(token) when is_binary(token) and byte_size(token) < 8192 do
    now = System.system_time(:second)

    with [h, p, s] <- String.split(token, "."),
         {:ok, %{"alg" => "RS256", "kid" => kid}} when is_binary(kid) <- decode(h),
         {:ok, sig} <- bytes(s),
         {:ok, %{"keys" => keys}} <- get("/jwks"),
         %{"kty" => "RSA", "n" => n, "e" => e} <- Enum.find(keys, &(&1["kid"] == kid)),
         {:ok, modulus} <- bytes(n),
         {:ok, exponent} <- bytes(e),
         key =
           {:RSAPublicKey, :binary.decode_unsigned(modulus), :binary.decode_unsigned(exponent)},
         true <- :public_key.verify(h <> "." <> p, :sha256, sig, key),
         {:ok,
          %{
            "iss" => issuer,
            "azp" => origin,
            "nbf" => nbf,
            "exp" => exp,
            "sub" => sub,
            "sid" => sid
          } = claims} <- decode(p),
         true <- issuer == config()[:issuer] and origin == config()[:origin],
         true <- is_integer(nbf) and is_integer(exp) and nbf <= now and exp > now,
         true <- claims["sts"] != "pending" and is_binary(sub) and is_binary(sid),
         true <-
           Regex.match?(~r/^user_[a-zA-Z0-9]+$/, sub) and
             Regex.match?(~r/^sess_[a-zA-Z0-9]+$/, sid) do
      {:ok, sid, sub}
    else
      _ -> :error
    end
  end

  def verify(_), do: :error
  defp bytes(value), do: Base.url_decode64(value, padding: false)

  defp decode(value) do
    with {:ok, json} <- bytes(value), do: Jason.decode(json)
  end
end
