defmodule ApologyWeb.Router do
  use ApologyWeb, :router

  pipeline :browser do
    plug :accepts, ["html"]
    plug :fetch_session
    plug :fetch_live_flash
    plug :put_root_layout, html: {ApologyWeb.Layouts, :root}
    plug :protect_from_forgery
    plug :put_secure_browser_headers
  end

  pipeline :private_photo do
    plug :fetch_session
  end

  if Application.compile_env(:apology, :dev_routes, false) or
       Application.compile_env(:apology, :invitation_test_routes, false) do
    scope "/api/fixtures", ApologyWeb do
      pipe_through :api
      put "/letters/:id", LetterController, :create_fixture, log: false
    end
  end

  scope "/api/thread", ApologyWeb do
    pipe_through :private_photo
    get "/:id/photos/:position", PhotoController, :show, log: false
  end

  pipeline :api do
    plug :accepts, ["json"]
  end

  scope "/", ApologyWeb do
    pipe_through :browser

    get "/", PageController, :home
    get "/write/auth", ComposerController, :auth, log: false
    get "/write/session", DraftController, :session, log: false
    post "/write/session", DraftController, :login, log: false
    delete "/write/session", DraftController, :logout, log: false
    post "/write/drafts/:id", DraftController, :confirm, log: false
    put "/write/drafts/:id", DraftController, :save, log: false
    get "/write/drafts/:id", DraftController, :show, log: false
    get "/privacy", PageController, :privacy
    get "/mark", PageController, :mark
    get "/encryption", PageController, :encryption
    get "/data-deletion", PageController, :data_deletion
    post "/write", ComposerController, :letter, log: false
    get "/write", ComposerController, :index, log: false
    get "/accountability/change-org", PageController, :change_org
    get "/accountability", PageController, :accountability
    get "/famous-apologies", PageController, :old_archive
    get "/famous-apologies/:slug", PageController, :old_archive
    get "/famous/:slug", PageController, :archive_story
    get "/famous", PageController, :archive
    get "/why-we-exist", PageController, :why_we_exist
    get "/psychology-of-apology", PageController, :psychology
    get "/how-apologies-work", PageController, :apology_guide
    get "/social-media-and-apologies", PageController, :social_essay
    get "/how-it-works", PageController, :how_it_works
    get "/brand/signal", PageController, :signal_editions
    get "/brand", PageController, :brand_hub
    get "/brand/logo/postscript", PageController, :brand_postscript
    get "/brand/studies/:study", PageController, :old_mockup
    get "/brand/mockups/:study", PageController, :mockup
    get "/brand/logo/studies", PageController, :brand_explorations
    get "/brand/logo", PageController, :brand_logo
    get "/brand/flows/thread", PageController, :old_thread
    get "/branding", PageController, :branding
    get "/branding/:edition", PageController, :edition
    get "/about", PageController, :about
    get "/story", PageController, :story
  end

  pipeline :campaigns do
    plug :campaign_access
    plug :put_root_layout, html: {ApologyWeb.Layouts, :campaign}
  end

  defp campaign_access(conn, _) do
    conn =
      conn
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("referrer-policy", "no-referrer")
      |> put_resp_header("x-robots-tag", "noindex")

    allowed =
      case conn.path_info do
        ["i", "anthropic", action] when action in ["login", "logout"] ->
          Apology.Campaigns.enabled?() and ApologyWeb.CampaignSession.lab?()

        ["i", slug] ->
          Apology.Campaigns.published?(slug)

        _ ->
          Apology.Campaigns.enabled?()
      end

    if allowed, do: conn, else: conn |> send_resp(404, "Not found") |> halt()
  end

  scope "/", ApologyWeb do
    pipe_through [:browser, :campaigns]

    if Application.compile_env(:apology, :dev_routes, false) or
         Application.compile_env(:apology, :invitation_test_routes, false) do
      post "/i/anthropic/login", CampaignLabController, :login, log: false
      post "/i/anthropic/logout", CampaignLabController, :logout, log: false
    end

    get "/i/:slug/art/:version/:size", CampaignController, :artwork
    get "/campaigns", CampaignController, :index
    get "/campaigns/sign-in", CampaignController, :login, log: false
    get "/campaigns/return", CampaignController, :resume, log: false
    get "/campaigns/drafts", CampaignController, :drafts, log: false
    get "/campaigns/new", CampaignController, :new, log: false
    post "/campaigns/drafts", CampaignController, :create, log: false
    get "/campaigns/drafts/:slug", CampaignController, :edit, log: false
    put "/campaigns/drafts/:slug", CampaignController, :update, log: false
    delete "/campaigns/drafts/:slug", CampaignController, :delete, log: false

    live_session :campaigns, root_layout: {ApologyWeb.Layouts, :campaign} do
      live "/i/:slug", InitiativeLive.Campaign, :show
    end
  end

  scope "/", ApologyWeb do
    get "/thread/card/:id/image.png", LetterController, :image, log: false
    get "/thread/card/:id", LetterController, :card, log: false
    get "/thread", LetterController, :index, log: false
    post "/thread", LetterController, :open, log: false

    if Application.compile_env(:apology, :dev_routes, false) or
         Application.compile_env(:apology, :invitation_test_routes, false) do
      get "/letter/:invitation", LetterController, :index, log: false
      post "/letter/:invitation", LetterController, :open, log: false
      get "/invite/:invitation", LetterController, :index, log: false
      post "/invite/:invitation", LetterController, :open, log: false
    end
  end

  scope "/api/thread", ApologyWeb do
    pipe_through :api
    put "/:id", LetterController, :retry, log: false
    get "/:id", LetterController, :show, log: false
    post "/:id", LetterController, :respond, log: false
  end

  # Other scopes may use custom stacks.
  # scope "/api", ApologyWeb do
  #   pipe_through :api
  # end

  # Enable LiveDashboard and Swoosh mailbox preview in development
  if Application.compile_env(:apology, :dev_routes) do
    # If you want to use the LiveDashboard in production, you should put
    # it behind authentication and allow only admins to access it.
    # If your application does not have an admins-only section yet,
    # you can use Plug.BasicAuth to set up some basic authentication
    # as long as you are also using SSL (which you should anyway).
    import Phoenix.LiveDashboard.Router

    scope "/dev" do
      pipe_through :browser

      live_dashboard "/dashboard", metrics: ApologyWeb.Telemetry
      forward "/mailbox", Plug.Swoosh.MailboxPreview
    end
  end
end
