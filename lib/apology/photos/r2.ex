defmodule Apology.Photos.R2 do
  @moduledoc "Private R2 objects. All reads and writes go through the application."
  require Logger

  def configured? do
    opts = Application.fetch_env!(:apology, :photos)

    Enum.all?([:bucket, :account, :access_key_id, :secret_access_key], fn k ->
      is_binary(opts[k]) and opts[k] != ""
    end)
  end

  def put(key, bytes),
    do:
      request(:put, key,
        body: bytes,
        headers: [{"content-type", "image/jpeg"}, {"cache-control", "private, no-store"}]
      )

  def get(key), do: request(:get, key, [])
  def delete(key), do: request(:delete, key, [])

  defp request(method, "photos/" <> _ = key, extra) do
    opts = Application.fetch_env!(:apology, :photos)

    if configured?() do
      signature = [
        service: "s3",
        region: "auto",
        access_key_id: opts[:access_key_id],
        secret_access_key: opts[:secret_access_key]
      ]

      url = "https://#{opts[:account]}.r2.cloudflarestorage.com/#{opts[:bucket]}/#{key}"

      case Req.request(
             [
               url: url,
               method: method,
               aws_sigv4: signature,
               redirect: false,
               retry: false,
               decode_body: false,
               receive_timeout: 12_000
             ] ++ extra ++ Keyword.get(opts, :request_options, [])
           ) do
        {:ok, %{status: 200, body: bytes}} when method == :get and is_binary(bytes) ->
          {:ok, bytes}

        {:ok, %{status: code}} when method != :get and code in 200..299 ->
          :ok

        {:ok, %{status: 404}} when method == :delete ->
          :ok

        _ ->
          {:error, :storage}
      end
    else
      Logger.error("Private photo storage is not configured")
      {:error, :not_configured}
    end
  rescue
    _ -> {:error, :storage}
  end
end
