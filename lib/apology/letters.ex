defmodule Apology.Letters do
  @moduledoc "Account access is retained independently of guest links."
  import Ecto.Query
  alias Apology.{Draft, Private, Repo}
  alias Apology.Private.{Exchange, Participant}

  def save(owner, id, key) when is_binary(key) and byte_size(key) == 43 do
    result =
      Repo.transaction(fn ->
        with {:ok, id} <- Ecto.UUID.cast(id),
             %Exchange{} <- Private.lock_exchange(id),
             {:ok, {_, :recipient}} <- Private.fetch(id, key),
             false <- Participant.owner(id, "sender") == owner do
          case Participant.owner(id, "recipient") do
            nil -> Participant.add(id, "recipient", owner)
            ^owner -> :ok
            _ -> Repo.rollback(:unavailable)
          end
        else
          _ -> Repo.rollback(:unavailable)
        end
      end)

    if match?({:ok, _}, result), do: :ok, else: :unavailable
  end

  def save(_, _, _), do: :unavailable

  def delete(owner, id, box) when box in ["sent", "received"] do
    role = if box == "sent", do: "sender", else: "recipient"

    Repo.transaction(fn ->
      # Match the draft-before-exchange lock order used by delivery edits.
      Repo.one(from(d in Draft, where: d.exchange_id == ^id, select: d.id, lock: "FOR UPDATE"),
        log: false
      )

      Private.lock_exchange(id)

      membership =
        from p in Participant.active(),
          where: p.exchange_id == ^id and p.user_id == ^owner and p.role == ^role

      case Repo.update_all(membership, [set: [user_id: nil, deleted_at: DateTime.utc_now()]],
             log: false
           ) do
        {1, _} ->
          Apology.StoryAvatar.remove(id, role)
          :ok

        _ ->
          Repo.rollback(:missing)
      end
    end)
  end

  def list(owner, box, selected) do
    sent = box == "sent"
    role = if sent, do: "sender", else: "recipient"
    memberships = from p in Participant.active(), where: p.user_id == ^owner

    query =
      from p in memberships,
        where: p.role == ^role,
        join: e in Exchange,
        on: p.exchange_id == e.id,
        left_join: other in Participant,
        on: not is_nil(other.user_id) and other.exchange_id == e.id and other.role != p.role,
        left_join: d in Draft,
        on: d.exchange_id == e.id,
        order_by: [desc: e.created_at, desc: e.id],
        select: %{
          id: e.id,
          kind: e.kind,
          sender: e.sender_name,
          recipient: e.recipient_name,
          created_at: e.created_at,
          expires_at: e.expires_at,
          revoked_at: e.revoked_at,
          paired: not is_nil(other.id),
          response: fragment("?->>'choice'", e.response),
          answer: fragment("?->>'choice'", e.answer),
          delivery: d.status
        }

    rows =
      for row <- Repo.all(query, log: false) do
        {status, tone} = status(row, sent, !row.paired and !Private.guest_open?(row))

        %{
          id: row.id,
          kind: row.kind,
          name: if(sent, do: row.recipient, else: row.sender),
          date: DateTime.to_date(row.created_at),
          status: status,
          tone: tone
        }
      end

    detail =
      with %{status: status} <- Enum.find(rows, &(&1.id == selected)),
           {:ok, {exchange, role}} <- Private.fetch(selected, {:account, owner, box}) do
        receipt =
          if sent and Private.guest_open?(exchange) do
            Repo.one(
              from d in Draft,
                where: d.user_id == ^owner and d.exchange_id == ^selected,
                select: struct(d, [:id, :exchange_id])
            )
          end

        %{
          exchange: exchange,
          role: role,
          choices: Private.choices(exchange, role),
          receipt: receipt && receipt.id,
          invitation: receipt && Apology.Delivery.draft_link(receipt),
          status: status
        }
      else
        _ -> nil
      end

    other = Repo.aggregate(from(p in memberships, where: p.role != ^role), :count)

    %{
      rows: rows,
      box: box,
      detail: detail,
      selected: selected,
      owner: owner,
      sent_count: if(sent, do: length(rows), else: other),
      received_count: if(sent, do: other, else: length(rows))
    }
  end

  defp status(%{answer: answer}, sent, _) when not is_nil(answer) do
    action =
      case answer do
        "agree" -> "accepted the conditional apology"
        "disagree" -> "declined the conditional apology"
        "own" -> "answered in " <> if(sent, do: "your own words", else: "their own words")
      end

    {if(sent, do: "You ", else: "They ") <> action, "done"}
  end

  defp status(%{response: "conditional"}, _, true), do: {"Closed", ""}

  defp status(%{response: "conditional"}, true, _),
    do: {"Your turn · Review their conditions", "action"}

  defp status(%{response: "conditional"}, false, _), do: {"Waiting for their answer", ""}

  defp status(%{response: r, kind: kind}, sent, _) when not is_nil(r) do
    object = if kind == "offer", do: "apology", else: "request"
    subject = if sent, do: "They ", else: "You "
    possessive = if sent, do: "your ", else: "their "

    action =
      case r do
        "accept" -> "accepted " <> possessive <> object
        "decline" -> "declined " <> possessive <> object
        "reciprocal" -> "accepted and apologized back"
        "reply" -> "apologized"
      end

    {subject <> action, "done"}
  end

  defp status(_, _, true), do: {"No reply", ""}
  defp status(_, false, _), do: {"Awaiting your reply", "action"}
  defp status(%{delivery: "ready"}, _, _), do: {"Link created", ""}

  defp status(%{delivery: s}, _, _) when s in ~w(bounced suppressed failed complained),
    do: {"Delivery failed", "fail"}

  defp status(%{delivery: s}, _, _) when s in ~w(queued pending), do: {"Email queued", ""}
  defp status(%{delivery: "sent"}, _, _), do: {"Email sent", ""}
  defp status(%{delivery: "delivered"}, _, _), do: {"Email delivered", "done"}
  defp status(_, _, _), do: {"Waiting for reply", ""}
end
