defmodule ApologyWeb.SiteHeader do
  use ApologyWeb, :html

  def logo(assigns) do
    ~H"""
    <a class="word" href="/" aria-label="Apolojee home">
      <i class="aj" aria-hidden="true"></i>apolojee
    </a>
    """
  end
end
