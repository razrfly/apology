defmodule Apology.Private.Exchange do
  use Ecto.Schema
  import Ecto.Changeset
  @primary_key {:id, :binary_id, autogenerate: false}
  schema "private_exchanges" do
    field :created_at, :utc_datetime_usec
    field :revoked_at, :utc_datetime_usec
    field :card_id, :binary_id
    field :card_title, :string, redact: true
    field :card_theme, :string
    field :card_png, :binary, load_in_query: false, redact: true
    field :sender_hash, :binary, redact: true
    field :recipient_hash, :binary, redact: true
    field :creation_bucket, :binary, redact: true
    field :photos_expire_at, :utc_datetime_usec
    field :expires_at, :utc_datetime_usec
    field :kind, :string
    field :sender_name, :string, redact: true
    field :recipient_name, :string, redact: true
    field :message, :string, redact: true
    field :response, :map, redact: true
    field :answer, :map, redact: true
  end

  def changeset(exchange, attrs) do
    exchange
    |> cast(attrs, [:kind, :sender_name, :recipient_name, :message])
    |> validate_required([:kind, :sender_name, :recipient_name, :message])
    |> validate_inclusion(:kind, ["offer", "request"])
    |> validate_length(:sender_name, max: 60)
    |> validate_length(:recipient_name, max: 60)
    |> validate_length(:message, max: 2000)
  end
end
