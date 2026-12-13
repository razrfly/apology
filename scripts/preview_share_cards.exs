# MIX_ENV=test mix run --no-start scripts/preview_share_cards.exs
alias Apology.ShareCard
dir = "tmp/cards"
File.mkdir_p!(dir)

for theme <- ~w(light dark), kind <- ~w(offer request neutral) do
  {lead, subject} = ShareCard.copy(if(kind != "neutral", do: "Jeff"), kind)
  png = ShareCard.render(theme, lead, subject) || raise "rsvg-convert required to export images"
  File.write!(Path.join(dir, "#{theme}-#{kind}.png"), png)
end
