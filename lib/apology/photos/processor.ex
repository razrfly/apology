defmodule Apology.Photos.Processor do
  @moduledoc "Decode only static JPEG, PNG and WebP. Never persist the input."
  alias Vix.Vips.{Image, Operation}

  def await(task, timeout) do
    case Task.yield(task, timeout) || Task.shutdown(task, :brutal_kill) do
      {:ok, result} -> result
      _ -> {:error, :processing_failed}
    end
  end

  def process(%Plug.Upload{} = file) do
    with {:ok, small} <- decode(file),
         {:ok, bytes} <- encode(small, [84, 72, 55, 38]) do
      {:ok, %{width: Image.width(small), height: Image.height(small), bytes: byte_size(bytes)},
       bytes}
    else
      _ -> {:error, :invalid_photo}
    end
  rescue
    _ -> {:error, :invalid_photo}
  end

  def process(_), do: {:error, :invalid_photo}

  def decode(%Plug.Upload{path: path, content_type: mime}) do
    with {:ok, %{size: size}} when size in 1..10_000_000 <- File.stat(path),
         {:ok, input} <- File.read(path),
         {:ok, {image, _}} <- load(input, mime),
         true <- Image.width(image) * Image.height(image) <= 25_000_000,
         false <- match?({:ok, n} when n > 1, Image.header_value(image, "n-pages")),
         {:ok, {rotated, _}} <- Operation.autorot(image),
         {:ok, small} <-
           Operation.thumbnail_image(rotated, 1600, height: 1600, size: :VIPS_SIZE_DOWN),
         {:ok, converted} <- srgb(small) do
      {:ok, converted}
    else
      _ -> {:error, :invalid_photo}
    end
  rescue
    _ -> {:error, :invalid_photo}
  end

  def decode(_), do: {:error, :invalid_photo}

  defp srgb(image) do
    case Image.header_value(image, "icc-profile-data") do
      {:ok, _} -> Operation.icc_transform(image, "srgb", embedded: true)
      _ -> Operation.colourspace(image, :VIPS_INTERPRETATION_sRGB)
    end
  end

  defp load(<<255, 216, 255, _::binary>> = data, "image/jpeg") do
    # Some decoders recover a partial frame even with fail_on enabled.
    if binary_part(data, byte_size(data) - 2, 2) == <<255, 217>> do
      Operation.jpegload_buffer(data, fail_on: :VIPS_FAIL_ON_WARNING)
    end
  end

  defp load(<<137, "PNG\r\n", 26, 10, chunks::binary>> = data, "image/png") do
    if static_png?(chunks), do: Operation.pngload_buffer(data, fail_on: :VIPS_FAIL_ON_WARNING)
  end

  defp load(<<"RIFF", _::32, "WEBP", "VP8X", _::32, flags, _::binary>>, "image/webp")
       when Bitwise.band(flags, 2) != 0,
       do: :animated

  defp load(<<"RIFF", _::32, "WEBP", _::binary>> = data, "image/webp"),
    do: Operation.webpload_buffer(data, fail_on: :VIPS_FAIL_ON_WARNING)

  defp load(_, _), do: :unsupported

  defp static_png?(<<_::32, "acTL", _::binary>>), do: false
  defp static_png?(<<0::32, "IEND", _::32>>), do: true

  defp static_png?(<<len::32, _::32, _::binary-size(len), _::32, rest::binary>>),
    do: static_png?(rest)

  defp static_png?(_), do: false

  defp encode(_, []), do: {:error, :too_large}

  defp encode(image, [quality | rest]) do
    case Operation.jpegsave_buffer(image, Q: quality, keep: [], background: [255.0]) do
      {:ok, data} when byte_size(data) > 1_000_000 -> encode(image, rest)
      result -> result
    end
  end
end
