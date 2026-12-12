defmodule Apology.Letters do
  @moduledoc "Account-scoped access to sent letters and explicitly saved invitations."
  import Ecto.Query
  alias Apology.{Draft, Private, Repo}
  alias Apology.Private.Exchange

  def sent?(owner, id),
    do: Repo.exists?(from d in Draft, where: d.user_id == ^owner and d.exchange_id == ^id)

  def save(owner, id, key) when is_binary(key) and byte_size(key) == 43 do
    with {:ok, id} <- Ecto.UUID.cast(id),
         {:ok, {_, :recipient}} <- Private.fetch(id, key),
         false <- sent?(owner, id) do
      query =
        from e in Exchange,
          where:
            e.id == ^id and e.expires_at > ^DateTime.utc_now() and
              (is_nil(e.saved_by_id) or e.saved_by_id == ^owner)

      case Repo.update_all(query, [set: [saved_by_id: owner]], log: false) do
        {1, _} -> :ok
        _ -> :unavailable
      end
    else
      _ -> :unavailable
    end
  end

  def save(_, _, _), do: :unavailable

  def list(owner, box, selected) do
    sent = box == "sent"

    base =
      from e in Exchange,
        left_join: d in Draft,
        on: d.exchange_id == e.id,
        order_by: [desc: e.expires_at, desc: e.id],
        select: %{
          id: e.id,
          kind: e.kind,
          sender: e.sender_name,
          recipient: e.recipient_name,
          expires: e.expires_at,
          response: fragment("?->>'choice'", e.response),
          answered: not is_nil(e.answer),
          delivery: d.status,
          channel: d.channel
        }

    query =
      if sent,
        do: where(base, [_, d], d.user_id == ^owner),
        else: where(base, [e], e.saved_by_id == ^owner)

    now = DateTime.utc_now()

    rows =
      for row <- Repo.all(query, log: false) do
        expired = DateTime.compare(row.expires, now) != :gt
        {status, tone} = status(row, sent, expired)

        %{
          id: row.id,
          kind: row.kind,
          name: if(sent, do: row.recipient, else: row.sender),
          date: Date.add(DateTime.to_date(row.expires), -90),
          expired: expired,
          status: status,
          tone: tone
        }
      end

    detail =
      with %{expired: false} <- Enum.find(rows, &(&1.id == selected)),
           {:ok, {exchange, role}} <- Private.fetch(selected, {:account, owner, box}) do
        receipt =
          if sent,
            do:
              Repo.one(
                from d in Draft,
                  where: d.user_id == ^owner and d.exchange_id == ^selected,
                  select: d.id
              )

        %{
          exchange: exchange,
          role: role,
          choices: Private.choices(exchange, role),
          receipt: receipt
        }
      else
        _ -> nil
      end

    other =
      if sent do
        Repo.aggregate(from(e in Exchange, where: e.saved_by_id == ^owner), :count)
      else
        Repo.aggregate(
          from(d in Draft, where: d.user_id == ^owner and not is_nil(d.exchange_id)),
          :count
        )
      end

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

  defp status(_, _, true), do: {"Expired", ""}
  defp status(%{answered: true}, _, _), do: {"Complete", "done"}
  defp status(%{response: "conditional"}, true, _), do: {"Your turn", "action"}
  defp status(%{response: "conditional"}, false, _), do: {"Waiting for reply", ""}

  defp status(%{response: r}, sent, _) when not is_nil(r),
    do: {if(sent, do: "Complete", else: "Replied"), "done"}

  defp status(_, false, _), do: {"Awaiting your reply", "action"}
  defp status(%{delivery: "ready"}, _, _), do: {"Link created", ""}

  defp status(%{delivery: s}, _, _) when s in ~w(bounced suppressed failed complained),
    do: {"Delivery failed", "fail"}

  defp status(%{delivery: s}, _, _) when s in ~w(queued pending), do: {"Email queued", ""}
  defp status(%{delivery: "sent"}, _, _), do: {"Email sent", ""}
  defp status(%{delivery: "delivered"}, _, _), do: {"Email delivered", "done"}
  defp status(_, _, _), do: {"Waiting for reply", ""}
end
