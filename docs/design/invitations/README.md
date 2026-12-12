# Apolojee invitation library

Open [the visual gallery](index.html) locally. These are frozen examples with fictional names. Never add real exchanges, invitation URLs or recipient data here.

- [Original comparison](original/compare.png) includes both directions of A through D. The folder contains the full PNGs, HTML, simulated WhatsApp and Messenger views, the original neutral card, and the design source. To reproduce the studies use a scratch copy of the folder and run `node render.cjs` with Playwright available and Chrome installed.
- [Light](canonical/light-offer.png) and [Dark](canonical/dark-offer.png) combine A and B. Use `MIX_ENV=test mix run --no-start scripts/preview_share_cards.exs` from the repository root to regenerate six samples under tmp/cards. Keep these reference files intact when exploring new variants.
- [Email](email/index.html) includes both shipped designs plus the initial four directions and four envelope studies for each message type. The study generator is email/letter_designs.py. The mailer preview generator lives in scripts/preview_letters.exs.

Only Light and Dark appear in the product. This directory is outside priv/static and the public Worker build.
