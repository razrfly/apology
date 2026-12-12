defmodule Apology.PreviousMailing do
  @moduledoc "Completed email delivery replaced by an explicit resend to the same address."
  use Ecto.Schema

  schema "previous_mailings" do
    field :draft_id, :binary_id
    field :version, :integer
    field :provider_id, :string
    field :status, :string
    field :attempts, :integer
    field :queued_at, :utc_datetime
    field :opened, :boolean
    field :clicked, :boolean
  end
end
