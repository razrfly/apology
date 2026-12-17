# Animated Stories

The accepted-letter picker uses four silent, looping six-second MP4s. The picker uses the first whitespace-delimited word of each display name in sender order. Each template includes a tilted sticker with the site’s Postscript mark and Apolojee.com in Georgia. The picker adds both names above the logo on every frame. Regenerate all four templates and thumbnails when changing the shared branding. Playback, download and file sharing use the same local MP4, discarded on close or style change. Only the unnamed templates under `priv/static/brand-assets/stories` are public. Letter contents, profile photos and credentials never enter the render. The small PNGs are thumbnails only. Reduced motion starts the preview paused. **Share video** opens the system share sheet where MP4 sharing is supported. **Save video** remains available for manual import into Instagram Stories even if Instagram is missing from the sheet.

## How to change a loop

Edit the corresponding scene in [the renderer](../scripts/stories/render.cjs). It draws 180 frames with Skia through @napi-rs/canvas. The time parameter runs from zero to just below one. Match the end to the beginning. Keep important elements clear of Instagram overlays.

Run from the repo root on macOS with Georgia and Helvetica Neue installed, Node 22 and FFmpeg with libx264 on PATH. The tool is only needed to regenerate assets. Phoenix needs no video tooling. The browser uses WebCodecs and the locally hosted [Mediabunny 1.66.7 source](https://github.com/Vanilagy/mediabunny/tree/v1.66.7) (MPL-2.0). The vendored JS is the unmodified dist/bundles/mediabunny.min.mjs from that npm release, renamed to .js. It loads only when the picker opens. If H.264 encoding is unavailable, the picker explains the limitation and keeps sharing disabled.

```sh
npm install --prefix tmp/story-render --no-save @napi-rs/canvas@1.2.1
NODE_PATH="$PWD/tmp/story-render/node_modules" node scripts/stories/render.cjs
# To replace just one loop
NODE_PATH="$PWD/tmp/story-render/node_modules" node scripts/stories/render.cjs reunion
```

[FFmpeg](https://ffmpeg.org/ffmpeg-formats.html#rawvideo) encodes the RGBA frames into 1080 × 1920 H.264, 30 fps, yuv420p with fast start. Review the full loop and commit the resulting video with the source. Refresh the thumbnail with `ffmpeg -ss 3.5 -i reunion.mp4 -vf scale=180:320 -frames:v 1 -y reunion.png` in the stories directory, substituting the style name. Use [Screen Lab](screen-lab.md#testing-story-cards) for playback and payload tests.

## Reunion portraits

The two rows of `thumbs.png` are four sender and four recipient designs from [DiceBear Thumbs](https://www.dicebear.com/styles/thumbs/) (CC0 1.0). Both readers select the same pair from 16 combinations using a hash of the exchange ID. A new exchange can have a different pair. No participant data goes to DiceBear. The thumbnail and MP4 draw the two portraits and heart over the plain animated background. The reader draws simple smiles if the sprite fails to load.

To regenerate the sheet locally, use Node 22.18+, librsvg and ImageMagick 7.

```sh
npm install --prefix tmp/avatar74 --no-save @dicebear/core@11.2.0 @dicebear/styles@11.2.0
NODE_PATH="$PWD/tmp/avatar74/node_modules" node scripts/stories/avatars.cjs
```

### Participant choices

The Reunion editor changes only the authenticated sender or recipient slot for an accepted letter. Guest links are bearer credentials. Anyone with a link has that role’s permissions. The same choices appear in My Letters. Guests and signed-in participants use the existing thread and writer POST endpoints. Switching back to a preset replaces any saved photo.

The original file remains in the browser. The editor masks the corners and sends a 480 × 480 JPEG only after approval. Phoenix checks dimensions, re-encodes without metadata and stores the crop in PostgreSQL for seven days. The hourly sweep removes expired or revoked records, and deleting a letter removes the participant’s choice. These crops are separate from private letter attachments and included in database backups. Opening Reunion fetches the pair. Before sharing a photo the reader checks that the current portraits still match. Previously saved files cannot be recalled.

## Sharing limits and alternatives

- [Meta’s Reels publishing specs](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-44282184-4e45-416a-97df-37f581b8679b) inform our export settings. They do not guarantee that a phone offers an Instagram target. The reader calls [Web Share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) with just one file after checking support for that file. If Instagram is missing, save to Photos or Gallery and select the clip inside Instagram. Add music in Instagram if desired.
- Test Safari on iPhone and Chrome on Android with a fictional exchange. Check saving, moving a download from Files to Photos, importing into Story and Reel editors, overlays and cancellation. Stop before posting. The lab intercepts sharing and cannot certify either editor.
- For a native app, evaluate [Sharing to Stories](https://developers.facebook.com/docs/instagram-platform/sharing-to-stories/) and [Sharing to Reels](https://developers.facebook.com/docs/ios/sharing-to-reels-instagram/). These are user-confirmed editing handoffs. Professional publishing APIs do not cover ordinary personal accounts.
- [Eventasaurus #6026](https://github.com/razrfly/eventasaurus/issues/6026) and [#6159](https://github.com/razrfly/eventasaurus/issues/6159) discuss FFmpeg, native rendering and sharing. With four fixed scenes we render once offline. [Remotion](https://www.remotion.dev/docs/terms) is worth reconsidering for a larger library of React compositions after checking licensing and renderer requirements. The picker asks the sharer to check consent for names. It does not collect separate approval. See [#74](https://github.com/razrfly/apology/issues/74) for optional portrait permissions.
