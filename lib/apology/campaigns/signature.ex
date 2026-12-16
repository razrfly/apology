defmodule Apology.Campaigns.Signature do
  @moduledoc """
  Signature schema - users signing an initiative.
  """
  use Ecto.Schema

  schema "signatures" do
    field :display_name, :string
    field :comment, :string
    field :is_anonymous, :boolean, default: true
    field :report_ref, Ecto.UUID, read_after_writes: true
    field :name_hidden_at, :utc_datetime
    field :verified, :boolean, default: false

    belongs_to :initiative, Apology.Campaigns.Initiative
    belongs_to :user, Apology.Accounts.User

    timestamps(type: :utc_datetime)
  end
end
