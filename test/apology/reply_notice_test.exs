defmodule Apology.ReplyNoticeTest do
  use Apology.DataCase, async: false
  alias Apology.{Accounts, Delivery, Draft, Letters, Private, ReplyNotice, Repo}

  setup context do
    old = Application.get_env(:apology, :delivery_enabled, false)
    Application.put_env(:apology, :delivery_enabled, true)
    on_exit(fn -> Application.put_env(:apology, :delivery_enabled, old) end)
    {:ok, a} = Accounts.create_user(%{email: "a@example.invalid", clerk_id: "user_a"})
    {:ok, b} = Accounts.create_user(%{email: "b@example.invalid", clerk_id: "user_b"})
    draft = Ecto.UUID.generate()

    {:ok, _} =
      Draft.save(a.id, draft, %{
        sender: "Cindy",
        recipient: "Jeff",
        intent: Map.get(context, :intent, "request"),
        channel: "link",
        message: "Can we talk?",
        email_style: "dark"
      })

    {:ok, receipt} = Delivery.confirm(a.id, draft, 1)
    %{a: a, b: b, id: Repo.get!(Draft, draft).exchange_id, key: Path.basename(receipt.link)}
  end

  for {intent, choice} <- [
        {"offer", "accept"},
        {"offer", "reciprocal"},
        {"offer", "decline"},
        {"request", "decline"},
        {"request", "reply"},
        {"request", "conditional"}
      ] do
    @tag intent: intent
    test "guest #{intent} #{choice} notifies only the writer", %{id: id, key: key, a: a} do
      assert Repo.aggregate(ReplyNotice, :count) == 0

      assert {:ok, _} =
               Private.respond(id, key, %{
                 "choice" => unquote(choice),
                 "note" => "Private words",
                 "condition" => "Call tomorrow"
               })

      assert %{user_id: owner, box: "sent"} = Repo.one!(ReplyNotice)
      assert owner == a.id
    end
  end

  @conditional %{
    "choice" => "conditional",
    "note" => "Private words",
    "condition" => "Call tomorrow"
  }
  test "concurrent replies, retries and final answer have one private notice per turn", %{
    a: a,
    b: b,
    id: id,
    key: key
  } do
    assert :ok = Letters.save(b.id, id, key)

    results =
      Task.async_stream(1..2, fn _ -> Private.respond(id, key, @conditional) end)
      |> Enum.to_list()

    assert Enum.count(results, &match?({:ok, {:ok, _}}, &1)) == 1
    assert Enum.member?(results, {:ok, {:error, :conflict}})
    assert Repo.aggregate(ReplyNotice, :count) == 1
    parent = self()

    ReplyNotice.dispatch(fn mail ->
      send(parent, {:attempt, mail})
      {:error, :timeout}
    end)

    assert_received {:attempt, first}
    assert first.to == [{"", a.email}]
    assert first.text_body =~ "box=sent&letter=#{id}"
    assert first.html_body =~ "#151617"

    for word <- [
          "Jeff",
          "Cindy",
          key,
          "Private words",
          "Call tomorrow",
          "conditional",
          "/invite/"
        ] do
      refute first.html_body <> first.text_body <> first.subject =~ word
    end

    Repo.update_all(ReplyNotice, set: [next_attempt: DateTime.utc_now(:second)])

    ReplyNotice.dispatch(fn mail ->
      send(parent, {:retry, mail})
      {:ok, %{id: "provider"}}
    end)

    assert_received {:retry, ^first}
    assert Repo.one!(ReplyNotice).status == "sent"
    assert {:ok, _} = Private.respond(id, {:account, a.id, "sent"}, %{"choice" => "agree"})

    ReplyNotice.dispatch(fn mail ->
      send(parent, {:answer, mail})
      {:ok, %{}}
    end)

    assert_received {:answer, last}
    assert last.to == [{"", b.email}]
    assert last.text_body =~ "box=received&letter=#{id}"
  end

  test "unsaved guest and disabled owner receive nothing", %{a: a, id: id, key: key} do
    Repo.update!(Ecto.Changeset.change(a, reply_emails: false))
    assert {:ok, _} = Private.respond(id, key, @conditional)
    assert {:ok, _} = Private.respond(id, {:account, a.id, "sent"}, %{"choice" => "agree"})
    assert Repo.aggregate(ReplyNotice, :count) == 0
  end

  test "bounce suppresses future email without changing invitation status", %{
    a: a,
    id: id,
    key: key
  } do
    before = Repo.one!(Draft).status
    assert {:ok, _} = Private.respond(id, key, %{"choice" => "decline"})
    ReplyNotice.dispatch(fn _ -> {:ok, %{id: "reply-1"}} end)
    assert {:ok, _} = Delivery.event("reply-1", "opened")
    assert {:ok, _} = Delivery.event("reply-1", "bounced")
    assert Delivery.blocked?(a.email)
    assert Repo.one!(Draft).status == before
  end

  for change <- [:expired, :opt_out, :address_changed, :blocked] do
    test "rechecks #{change} before sending", %{a: a, id: id, key: key} do
      assert {:ok, _} = Private.respond(id, key, %{"choice" => "decline"})

      case unquote(change) do
        :blocked ->
          Repo.query!("INSERT INTO letter_suppressions (digest) VALUES ($1)", [
            Delivery.digest(a.email)
          ])

        :expired ->
          Repo.update_all(Private.Exchange,
            set: [expires_at: DateTime.add(DateTime.utc_now(:second), -10)]
          )

        :opt_out ->
          Repo.update!(Ecto.Changeset.change(a, reply_emails: false))

        :address_changed ->
          Repo.update!(Ecto.Changeset.change(a, email: "new@example.invalid"))
      end

      ReplyNotice.dispatch(fn _ -> flunk("unexpected mail") end)
      assert Repo.one!(ReplyNotice).status == "skipped"
    end
  end
end
