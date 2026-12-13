defmodule ScreenLabTest do
  use ApologyWeb.ConnCase, async: true
  alias ScreenLab.{Catalog, Local, Output}
  alias Apology.Private

  test "catalog IDs are unique and unknown names cannot select an output path" do
    ids = Enum.map(Catalog.all(), & &1.id)
    assert ids == Enum.uniq(ids)
    assert Enum.all?(ids, &Regex.match?(~r/^[a-z.]+$/, &1))
    refute Catalog.find("../escape")
  end

  test "refuses live providers, remote databases and the normal dev database" do
    repo = [hostname: "127.0.0.1", database: "apology_screen_lab", port: 5432]
    assert Local.safe?(%{}, repo, Swoosh.Adapters.Local)

    for key <-
          ~w(DATABASE_URL CLERK_SECRET_KEY CLERK_PUBLISHABLE_KEY RESEND_LIVE RESEND_API_KEY LETTER_DELIVERY PGHOST) do
      refute Local.safe?(%{key => "enabled"}, repo, Swoosh.Adapters.Local)
    end

    refute Local.safe?(%{}, repo, Swoosh.Adapters.Resend)

    for {key, val} <- [hostname: "example.com", database: "apology_dev", port: 5433] do
      refute Local.safe?(%{}, Keyword.put(repo, key, val), Swoosh.Adapters.Local)
    end
  end

  test "ten resets don't alter another run or allow old invitations", %{conn: conn} do
    other = Catalog.seed(Catalog.find("recipient.request"))

    for _ <- 1..10 do
      run = Catalog.seed(Catalog.find("recipient.read"))
      assert {:ok, {_, :sender}} = Private.fetch(run.id, run.secret)
      assert {:ok, {_, :recipient}} = Private.open_invitation(run.invite)
      assert {:error, :missing} = Private.fetch(run.id, other.secret)
      assert {:error, :conflict} = Private.respond(run.id, run.secret, %{"choice" => "accept"})
      assert {1, nil} = Catalog.remove(run.id)
      assert html_response(get(conn, "/invite/" <> run.invite), 404) =~ "Letter unavailable"
    end

    assert {:ok, {_, :recipient}} = Private.open_invitation(other.invite)
  end

  test "stale cleanup is scoped, age limited and dry by default" do
    Apology.Repo.query!(
      "CREATE TEMP TABLE screen_lab_runs(id uuid PRIMARY KEY, created_at timestamptz DEFAULT now()) ON COMMIT DROP"
    )

    scenario = Catalog.find("recipient.read")
    stale = Local.create(scenario)
    fresh = Local.create(scenario)
    unrelated = Catalog.seed(scenario)

    Apology.Repo.query!(
      "UPDATE screen_lab_runs SET created_at=now()-interval '25 hours' WHERE id=$1",
      [Ecto.UUID.dump!(stale.id)]
    )

    assert Local.cleanup(false) == 1
    assert {:ok, _} = Private.open_invitation(stale.invite)
    assert Local.cleanup(true) == 1
    assert {:error, :missing} = Private.open_invitation(stale.invite)
    for run <- [fresh, unrelated], do: assert({:ok, _} = Private.open_invitation(run.invite))
  end

  @tag :tmp_dir
  test "a failed capture keeps the last pair and marks it stale", %{tmp_dir: temp} do
    dir = Path.join(temp, "capture")

    Output.publish(dir, fn stage ->
      for file <- ~w(390.png 1240.png index.html manifest.json),
          do: File.write!(Path.join(stage, file), "{}")
    end)

    assert_raise RuntimeError, fn -> Output.publish(dir, fn _ -> raise "offline" end) end
    assert File.read!(Path.join(dir, "390.png")) == "{}"
    assert File.read!(Path.join(dir, "index.html")) =~ "Capture failed"
    assert Jason.decode!(File.read!(Path.join(dir, "manifest.json")))["result"] == "failed"
  end
end
