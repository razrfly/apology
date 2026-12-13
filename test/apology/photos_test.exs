defmodule Apology.PhotosTest do
  use Apology.DataCase
  alias Apology.{Accounts, Draft, Private, Photos, PhotoStore}
  alias Apology.Photos.{Processor, R2}
  alias Vix.Vips.Operation
  @moduletag :tmp_dir

  setup %{tmp_dir: dir} do
    start_supervised!(PhotoStore)
    PhotoStore.enable("http://localhost")
    previous = Application.get_env(:apology, :delivery_enabled)
    Application.put_env(:apology, :delivery_enabled, true)
    on_exit(fn -> Application.put_env(:apology, :delivery_enabled, previous) end)
    {:ok, user} = Accounts.create_user(%{clerk_id: "photo_owner", email: "photo@example.invalid"})
    id = Ecto.UUID.generate()

    {:ok, _} =
      Draft.save(user.id, id, %{
        sender: "Sam",
        recipient: "Kim",
        intent: "request",
        channel: "link",
        message: "The dishes"
      })

    file = %Plug.Upload{
      path: Path.join(dir, "input"),
      content_type: "image/png",
      filename: "private.png"
    }

    File.write!(file.path, Operation.black!(48, 24) |> Operation.pngsave_buffer!())
    %{upload: file, owner: user.id, draft: id}
  end

  test "orientation applied before stripping EXIF and GPS", %{upload: file} do
    File.cp!("test/fixtures/oriented.jpg", file.path)

    assert {:ok, %{width: 24, height: 42}, jpeg} =
             Processor.process(%{file | content_type: "image/jpeg"})

    refute jpeg =~ "Exif"
    refute jpeg =~ "Fixture"
  end

  test "static WebP, spoofed, animated, corrupt and oversized inputs", %{upload: file} do
    refute match?({:ok, _, _}, Processor.process(%{file | content_type: "image/jpeg"}))
    webp = Operation.black!(36, 22) |> Operation.webpsave_buffer!()
    File.write!(file.path, webp)

    assert {:ok, %{width: 36, height: 22}, <<255, 216, _::binary>>} =
             Processor.process(%{file | content_type: "image/webp"})

    for {type, input} <- [
          {"webp", <<"RIFF", 0::32, "WEBPVP8X", 10::32, 2>>},
          {"jpeg", <<255, 216, 255>>},
          {"png", <<137, "PNG\r\n", 26, 10, 0::32, "acTL">>},
          {"png", Operation.black!(5001, 5000) |> Operation.pngsave_buffer!()},
          {"png", :binary.copy("a", 10_000_001)}
        ] do
      File.write!(file.path, input)

      assert {:error, :invalid_photo} ==
               Processor.process(%{file | content_type: "image/" <> type})
    end
  end

  test "cutoff excludes the exact instant" do
    deadline = ~U[2026-12-20 12:00:00.000000Z]
    assert Photos.available_at?(deadline, DateTime.add(deadline, -1, :microsecond))
    refute Photos.available_at?(deadline, deadline)
    refute Photos.available_at?(deadline, DateTime.add(deadline, 1, :microsecond))
  end

  test "writer and IP budgets have independent counts, byte limits and window resets" do
    alias Apology.Photos.Limiter
    initial = {nil, %{}}

    full =
      Enum.reduce(1..3, initial, fn _, state ->
        {true, next} = Limiter.admit({1, :a, 32_000_000}, 10, state)
        next
      end)

    assert {false, ^full} = Limiter.admit({1, :b, 1}, 10, full)
    assert {true, _} = Limiter.admit({2, :a, 1}, 10, full)
    assert {true, _} = Limiter.admit({1, :a, 1}, 11, full)

    counted =
      Enum.reduce(1..60, initial, fn n, state ->
        {true, next} = Limiter.admit({div(n - 1, 8), :a, 1}, 10, state)
        next
      end)

    assert {false, _} = Limiter.admit({0, :b, 1}, 10, counted)
    assert {false, _} = Limiter.admit({99, :a, 1}, 10, counted)
    assert {true, _} = Limiter.admit({99, :b, 1}, 10, counted)
  end

  test "truncated JPEGs are rejected and profiled JPEGs are converted and stripped", %{
    upload: file
  } do
    img = Operation.black!(30, 20, bands: 3)
    jpeg = Operation.jpegsave_buffer!(img, profile: "srgb")
    assert jpeg =~ "ICC_PROFILE"
    file = %{file | content_type: "image/jpeg"}
    File.write!(file.path, jpeg)
    assert {:ok, _, result} = Processor.process(file)
    refute result =~ "ICC_PROFILE"
    File.write!(file.path, binary_part(jpeg, 0, byte_size(jpeg) - 2))
    assert {:error, :invalid_photo} = Processor.process(file)
  end

  test "account deletion queues final object cleanup", %{upload: file, owner: owner, draft: id} do
    {:ok, _} = Photos.confirm(owner, id, 1, [file])
    assert map_size(PhotoStore.objects()) == 1
    Repo.delete!(Accounts.get_user!(owner))
    assert Repo.all(Photos) == []
    assert Repo.exists?("pending_photo_deletions")
    Photos.drain()
    assert PhotoStore.objects() == %{}
  end

  test "replays never extend photo access and day 90 retains the account text", %{
    upload: file,
    owner: owner,
    draft: id
  } do
    {:ok, receipt} = Photos.confirm(owner, id, 1, [file])
    eid = Repo.get!(Draft, id).exchange_id
    key = Path.basename(receipt.link)
    {:ok, {letter, _}} = Private.fetch(eid, key)
    {:ok, _} = Photos.fetch(eid, 1, key)
    {:ok, ^receipt} = Photos.confirm(owner, id, 1, [file])
    assert Repo.get!(Private.Exchange, eid).photos_expire_at == letter.photos_expire_at
    {:ok, _} = Private.respond(eid, key, %{"choice" => "decline"})
    now = DateTime.utc_now()

    Repo.get!(Private.Exchange, eid)
    |> Ecto.Changeset.change(
      created_at: DateTime.add(now, -90, :day),
      photos_expire_at: DateTime.add(now, -83, :day),
      expires_at: now
    )
    |> Repo.update!()

    Private.purge_expired()
    Photos.sweep()
    assert {:error, :missing} = Private.fetch(eid, key)
    assert {:ok, {kept, _}} = Private.fetch(eid, {:account, owner, "sent"})
    assert kept.response["choice"] == "decline"
    assert Photos.visible(kept) == :expired
    assert PhotoStore.objects() == %{}
  end

  test "a stalled decoder is stopped and reported as a processing failure" do
    task = Task.Supervisor.async_nolink(Apology.PhotoTasks, fn -> Process.sleep(:infinity) end)
    assert {:error, :processing_failed} = Processor.await(task, 0)
    refute Process.alive?(task.pid)
  end

  test "saturated decoder pool preserves the draft and returns limited", %{
    upload: file,
    owner: owner,
    draft: id
  } do
    tasks =
      for _ <- 1..2,
          do: Task.Supervisor.async_nolink(Apology.PhotoTasks, fn -> Process.sleep(:infinity) end)

    try do
      assert {:error, :limited} = Photos.confirm(owner, id, 1, [file])
      assert is_nil(Repo.get!(Draft, id).exchange_id)
      assert PhotoStore.objects() == %{}
    after
      for task <- tasks, do: Task.shutdown(task, :brutal_kill)
    end
  end

  test "concurrent confirmations keep one receipt and one object", %{
    upload: file,
    owner: owner,
    draft: id
  } do
    tasks = for _ <- 1..2, do: Task.async(fn -> Photos.confirm(owner, id, 1, [file]) end)
    assert [{:ok, one}, {:ok, two}] = Task.await_many(tasks)
    assert one == two
    assert [%Photos{object_key: key}] = Repo.all(Photos)
    assert [^key] = Map.keys(PhotoStore.objects())
  end

  test "a rejected delivery transaction removes staged objects", %{upload: file, owner: owner} do
    id = Ecto.UUID.generate()
    email = "blocked@example.invalid"

    {:ok, _} =
      Draft.save(owner, id, %{
        sender: "Sam",
        recipient: "Kim",
        intent: "offer",
        channel: "email",
        email: email,
        message: "Sorry"
      })

    Repo.insert_all("letter_suppressions", [%{digest: Apology.Delivery.digest(email)}])
    assert {:error, :blocked} = Photos.confirm(owner, id, 1, [file])
    assert PhotoStore.objects() == %{}
    assert Repo.all(Photos) == []
    assert is_nil(Repo.get!(Draft, id).exchange_id)
  end

  test "partial PUT, retry, takedown, seven day deadline and durable cleanup", %{
    upload: f,
    owner: owner,
    draft: id
  } do
    assert {:error, :invalid_photo} = Photos.confirm(owner, id, 1, [f, f, f, f])
    PhotoStore.fail(:second)
    assert {:error, :storage} = Photos.confirm(owner, id, 1, [f, f, f])
    assert PhotoStore.objects() == %{}
    assert is_nil(Repo.get!(Draft, id).exchange_id)
    PhotoStore.fail(nil)
    assert {:ok, receipt} = Photos.confirm(owner, id, 1, [f, f, f])
    eid = Repo.get!(Draft, id).exchange_id
    key = Path.basename(receipt.link)
    {:ok, {letter, _}} = Private.fetch(eid, key)
    assert DateTime.diff(letter.photos_expire_at, letter.created_at, :hour) == 168
    [first, _, _] = Photos.visible(letter)
    assert :ok = Photos.takedown(first.id)
    assert :missing = Photos.fetch(eid, 1, key)
    assert {:ok, _} = Photos.fetch(eid, 2, key)
    assert :missing = Photos.fetch(Ecto.UUID.generate(), 2, key)
    assert :missing = Photos.fetch(eid, 2, String.duplicate("x", 43))
    expired = Repo.update!(Ecto.Changeset.change(letter, photos_expire_at: DateTime.utc_now()))
    assert :expired = Photos.visible(expired)
    for auth <- [key, {:user, owner}], do: assert(:missing == Photos.fetch(eid, 2, auth))
    assert {:ok, {_, _}} = Private.fetch(eid, key)
    PhotoStore.fail(:delete)
    Application.put_env(:apology, :photos, enabled: false)
    Photos.sweep()
    assert Repo.all(Photos) == []
    assert map_size(PhotoStore.objects()) == 2

    assert {2, _} =
             Repo.update_all("pending_photo_deletions",
               set: [next_attempt_at: DateTime.utc_now()]
             )

    PhotoStore.fail(nil)
    Photos.sweep()
    assert PhotoStore.objects() == %{}
    assert Repo.get!(Private.Exchange, eid).message == "The dishes"
  end

  test "R2 requests use scoped S3 signatures and no public URLs" do
    refute R2.configured?()
    assert {:error, :not_configured} = R2.get("photos/test.jpg")

    plug = fn conn ->
      assert conn.host == "example.r2.cloudflarestorage.com"
      assert conn.request_path == "/dev/photos/test.jpg"
      assert [signature] = Plug.Conn.get_req_header(conn, "authorization")
      assert signature =~ "/auto/s3/aws4_request"
      Plug.Conn.send_resp(conn, if(conn.method == "DELETE", do: 404, else: 200), "jpeg")
    end

    Application.put_env(:apology, :photos,
      bucket: "dev",
      account: "example",
      access_key_id: "dummy",
      secret_access_key: "dummy",
      request_options: [plug: plug]
    )

    assert :ok = R2.put("photos/test.jpg", "jpeg")
    assert {:ok, "jpeg"} = R2.get("photos/test.jpg")
    assert :ok = R2.delete("photos/test.jpg")
  end
end
