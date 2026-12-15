defmodule Apology.RetentionTest do
  use Apology.DataCase, async: false
  alias Apology.{Accounts, Delivery, Draft, Letters, Private, ReplyNotice, Repo, ShareCard}
  alias Apology.Private.{Exchange, Participant}

  setup context do
    previous = Application.get_env(:apology, :delivery_enabled, false)
    Application.put_env(:apology, :delivery_enabled, true)
    on_exit(fn -> Application.put_env(:apology, :delivery_enabled, previous) end)

    [sender, recipient, other] =
      for name <- ~w(writer reader other) do
        {:ok, user} =
          Accounts.create_user(%{email: name <> "@example.invalid", clerk_id: "user_" <> name})

        user
      end

    draft = Ecto.UUID.generate()

    {:ok, _} =
      Draft.save(sender.id, draft, %{
        sender: "Alex",
        recipient: "Sam",
        intent: Map.get(context, :intent, "request"),
        channel: "link",
        message: "Can we talk?"
      })

    {:ok, receipt} = Delivery.confirm(sender.id, draft, 1)
    id = Repo.get!(Draft, draft).exchange_id

    %{
      sender: sender,
      recipient: recipient,
      a: sender.id,
      b: recipient.id,
      other: other.id,
      id: id,
      draft: draft,
      key: Path.basename(receipt.link)
    }
  end

  defp expire(id) do
    Repo.update_all(from(e in Exchange, where: e.id == ^id),
      set: [expires_at: DateTime.utc_now()]
    )
  end

  test "only an active sent detail exposes the original invitation", %{
    a: a,
    b: b,
    id: id,
    key: key
  } do
    assert :ok = Letters.save(b, id, key)
    assert Letters.list(a, "sent", id).detail.invitation == Delivery.invitation_url(key)
    refute Letters.list(b, "received", id).detail.invitation
    refute Letters.list(b, "sent", id).detail
    expire(id)
    refute Letters.list(a, "sent", id).detail.invitation
  end

  test "a sender keeps history without granting the guest or another account access", %{
    a: a,
    b: b,
    id: id,
    key: key
  } do
    card = Ecto.UUID.generate()
    created = DateTime.add(DateTime.utc_now(), -100, :day)

    Repo.update_all(Exchange,
      set: [
        card_id: card,
        card_png: "example",
        card_title: "Private",
        card_theme: "dark",
        created_at: created
      ]
    )

    expire(id)
    assert Private.preview(key) == nil
    assert {:error, :missing} = Private.open_invitation(key)
    assert {:error, :missing} = Private.respond(id, key, %{"choice" => "decline"})
    assert :unavailable = Letters.save(b, id, key)
    refute ShareCard.fetch(card, true)
    Private.purge_expired()
    Private.purge_expired()

    assert %{rows: [%{status: "No reply", date: date}], detail: %{receipt: nil, choices: []}} =
             Letters.list(a, "sent", id)

    assert date == DateTime.to_date(created)

    assert %{card_id: nil, card_title: nil, card_png: nil, card_theme: nil} =
             Repo.one!(
               from e in Exchange, select: map(e, [:card_id, :card_title, :card_png, :card_theme])
             )

    assert {:error, :missing} = Private.fetch(id, {:account, b, "received"})
    assert {:ok, :ok} = Letters.delete(a, id, "sent")
    refute Repo.get(Exchange, id)
  end

  test "both accounts can finish a conditional apology after expiry and receive notices", %{
    a: a,
    b: b,
    id: id,
    key: key
  } do
    assert :ok = Letters.save(b, id, key)
    expire(id)
    Private.purge_expired()

    assert {:ok, _} =
             Private.respond(id, {:account, b, "received"}, %{
               "choice" => "conditional",
               "note" => "Sorry",
               "condition" => "Call"
             })

    assert %{detail: %{choices: ["agree", "disagree", "own"]}} = Letters.list(a, "sent", id)
    assert {:ok, _} = Private.respond(id, {:account, a, "sent"}, %{"choice" => "disagree"})

    assert %{rows: [%{status: "You declined the conditional apology"}]} =
             Letters.list(a, "sent", id)

    assert %{rows: [%{status: "They declined the conditional apology"}]} =
             Letters.list(b, "received", id)

    for _ <- 1..2, do: ReplyNotice.dispatch(fn _ -> {:ok, %{}} end)
    assert Repo.aggregate(from(n in ReplyNotice, where: n.status == "sent"), :count) == 2
  end

  for {intent, choice, sent, received} <- [
        {"offer", "decline", "They declined your apology", "You declined their apology"},
        {"request", "decline", "They declined your request", "You declined their request"},
        {"offer", "accept", "They accepted your apology", "You accepted their apology"},
        {"offer", "reciprocal", "They accepted and apologized back",
         "You accepted and apologized back"},
        {"request", "reply", "They apologized", "You apologized"}
      ] do
    @tag intent: intent
    test "#{intent} #{choice} retains the actual outcome in both mailboxes", %{
      a: a,
      b: b,
      id: id,
      key: key
    } do
      :ok = Letters.save(b, id, key)

      assert {:ok, _} =
               Private.respond(id, key, %{"choice" => unquote(choice), "note" => "Words"})

      for _ <- 1..2 do
        assert %{rows: [%{status: unquote(sent)}], detail: %{status: unquote(sent)}} =
                 Letters.list(a, "sent", id)

        assert %{rows: [%{status: unquote(received)}]} = Letters.list(b, "received", id)
        expire(id)
        Private.purge_expired()
      end
    end
  end

  for first <- [:sender, :recipient], method <- [:letter, :account] do
    test "removing #{first} #{method} closes sharing, preserves the other copy and prevents reclaim",
         ctx do
      %{a: a, b: b, id: id, key: key, other: other, draft: draft} = ctx
      :ok = Letters.save(b, id, key)

      [{user, box}, {remaining, other_box}] =
        if unquote(first) == :sender,
          do: [{a, "sent"}, {b, "received"}],
          else: [{b, "received"}, {a, "sent"}]

      assert {:error, :missing} = Letters.delete(other, id, box)

      if unquote(method) == :account do
        Repo.delete!(Map.fetch!(ctx, unquote(first)))
      else
        assert {:ok, :ok} = Letters.delete(user, id, box)
      end

      assert {:error, :missing} = Private.fetch(id, key)
      assert {:error, :missing} = Private.fetch(id, {:account, user, box})
      assert %{detail: %{receipt: nil, choices: []}} = Letters.list(remaining, other_box, id)
      assert :unavailable = Letters.save(b, id, key)
      assert :unavailable = Letters.save(other, id, key)

      assert {:error, :conflict} =
               Private.respond(id, {:account, remaining, other_box}, %{"choice" => "decline"})

      assert {:error, _} = Delivery.email(a, draft, "other@example.invalid", 0)
      refute Repo.get(Exchange, id).card_id
      Private.purge_expired()
      assert Repo.get(Exchange, id)
      assert {:ok, :ok} = Letters.delete(remaining, id, other_box)
      refute Repo.get(Exchange, id)
      refute Repo.get(Draft, draft)
      assert Repo.aggregate(Participant, :count) == 0
    end
  end

  test "an unsaved guest reply remains in Sent only and cannot be claimed after expiry", %{
    a: a,
    b: b,
    key: key,
    id: id,
    draft: draft
  } do
    assert {:ok, _} = Private.respond(id, key, %{"choice" => "decline"})
    expire(id)
    Private.purge_expired()
    assert :unavailable = Letters.save(b, id, key)
    assert %{rows: [], detail: nil} = Letters.list(b, "received", id)

    assert %{detail: %{status: "They declined your request", receipt: nil}} =
             Letters.list(a, "sent", id)

    assert {:error, :missing} = Delivery.email(a, draft, "b@example.invalid", 0)
    assert {:ok, %{status: "expired"} = receipt} = Draft.fetch(a, draft)
    refute Map.has_key?(receipt, :link)
  end

  test "delete cancels a queued delivery and cannot be undone by another save", %{
    a: a,
    b: b,
    id: id,
    key: key,
    draft: draft
  } do
    assert :ok = Letters.save(b, id, key)
    assert {:ok, _} = Delivery.email(a, draft, "b@example.invalid", 0)

    results =
      Task.async_stream([:delete, :save], fn
        :delete -> Letters.delete(b, id, "received")
        :save -> Letters.save(b, id, key)
      end)
      |> Enum.to_list()

    assert [{:ok, {:ok, :ok}}, {:ok, result}] = results
    assert result in [:ok, :unavailable]
    assert %{status: "expired", next_attempt: nil} = Repo.get!(Draft, draft)
    assert :unavailable = Letters.save(b, id, key)
    assert %{rows: []} = Letters.list(b, "received", nil)
    assert nil == Delivery.dispatch()
  end

  test "a saved guest-created letter remains read only after guest access ends", %{b: b} do
    id = Ecto.UUID.generate()
    secret = Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)

    {:ok, _} =
      Private.create(
        id,
        secret,
        %{sender_name: "Guest", recipient_name: "Sam", kind: "offer", message: "Sorry"},
        :guest
      )

    :ok = Letters.save(b, id, Private.invite(secret))
    expire(id)
    Private.purge_expired()
    assert {:error, :missing} = Private.fetch(id, secret)

    assert %{detail: %{choices: [], exchange: %{message: "Sorry"}}} =
             Letters.list(b, "received", id)
  end
end
