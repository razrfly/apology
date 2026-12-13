# Animated Stories

The accepted-letter picker uses four silent, looping six-second MP4s. The picker uses the first whitespace-delimited word of each display name in sender order. On selection it draws both names above the wordmark on every frame. Playback, download and file sharing use the same local MP4, discarded on close or style change. Only the unnamed templates under `priv/static/brand-assets/stories` are public. Letter contents, profile photos and credentials never enter the render. The small PNGs are thumbnails only. Reduced motion starts the preview paused. The single **Share to Instagram** action opens the device share sheet where supported and downloads the MP4 otherwise. The Instagram glyph comes from [Simple Icons](https://github.com/simple-icons/simple-icons/blob/develop/icons/instagram.svg).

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

## Sharing limits and alternatives

- [Meta’s Reels publishing specs](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-44282184-4e45-416a-97df-37f581b8679b) inform our export settings. They do not guarantee that a phone offers an Instagram target. The reader calls [Web Share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) with just one file after checking support for that file. If Instagram is missing, save to Photos or Gallery and select the clip inside Instagram. Add music in Instagram if desired.
- Test Safari on iPhone and Chrome on Android with a fictional exchange. Check saving, moving a download from Files to Photos, importing into Story and Reel editors, overlays and cancellation. Stop before posting. The lab intercepts sharing and cannot certify either editor.
- For a native app, evaluate [Sharing to Stories](https://developers.facebook.com/docs/instagram-platform/sharing-to-stories/) and [Sharing to Reels](https://developers.facebook.com/docs/ios/sharing-to-reels-instagram/). These are user-confirmed editing handoffs. Professional publishing APIs do not cover ordinary personal accounts.
- [Eventasaurus #6026](https://github.com/razrfly/eventasaurus/issues/6026) and [#6159](https://github.com/razrfly/eventasaurus/issues/6159) discuss FFmpeg, native rendering and sharing. With four fixed scenes we render once offline. [Remotion](https://www.remotion.dev/docs/terms) is worth reconsidering for a larger library of React compositions after checking licensing and renderer requirements. The picker asks the sharer to check consent for names. It does not collect separate approval. See [#74](https://github.com/razrfly/apology/issues/74) for optional portrait permissions.
