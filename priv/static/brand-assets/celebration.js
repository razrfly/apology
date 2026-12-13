export function artwork(photos = ["/brand-assets/demo-1.webp", "/brand-assets/demo-2.webp"], positions) {
  const pieces = Array.from({length: positions?.length ?? 34}, (_, i) =>
    `<i style="left:${positions?.[i][0] ?? (i*37)%99}%;top:${positions?.[i][1] ?? (i*53)%98}%;--angle:${i*71}deg;animation-delay:-${i*.37}s"></i>`
  ).join("")
  return `<div class="reunion" role="img" aria-label="Jeff and Cindy. We’re good again.">
    <div class="reunion-art">
      <div class="reunion-pair"><img alt="" src="${photos[0]}"><img alt="" src="${photos[1]}"></div>
      <div class="reunion-title">We’re<br>good again.</div>
      <div class="reunion-names">Jeff &amp; Cindy</div>
      <div class="reunion-mark">apolojee</div>
      ${pieces}
    </div>
  </div>`
}

const example = document.querySelector("#celebrate")
if (example) {
  example.insertAdjacentHTML("beforeend", artwork())
  example.hidden = false
}
