# Famous Apologies editorial review

[Open the entry-by-entry audit](archive-audit.csv). Page URLs identify the intended production routes. The report describes the local build.

| Coverage | Before | After |
| --- | ---: | ---: |
| Stories with a sender portrait | 32 | 239 |
| Stories with prose context | 57 | 243 |
| Stories with quoted wording | 207 | 230 |
| Stories with a labeled video | 0 | 12 |

These are page counts. A portrait can appear more than once. An excerpt can come from reporting or a translated edition. A video can be related coverage. Neither count implies a complete original transcript.

## Review queue

1. Filter Wording to exclude Excerpt. The 13 remaining summaries have individual research notes. Start with the Monet, Roque, Beethoven and Dickens manuscripts and Ninja’s original post. Keep private conversations in reported speech unless a participant published the words.
2. Seek verified reusable images of Elwin Wilson, Jacqueline Roque, Jaclyn Hill and Chrissey Clarke. Keep a text byline until then. There are also 111 entries without recipient images, including organizations, audiences and private people. Prioritize recurring named recipients such as Sir Horace Mann and H. S. Boyd. Check aliases before adding a new file.
3. Recheck citations that resisted automated retrieval in a regular browser. These include AP, Artnet, Know Your Meme, IntoMobile and two Washington Post links for Messi and Tim Cook. Access restrictions and timeouts are inconclusive. Keep the RTVE recording as independent evidence for Messi.
4. Check playback on the published domain and listen through each clip. The video column links to publishers. The recording scope explains what the viewer will see. Empty video cells mean no selection, not proof that no video exists.
5. The 186 Gutenberg excerpts matched text in 45 volumes after normalizing punctuation, case, spacing and footnote numbers. Confirm each sender, recipient and date against the nearest letter heading and surrounding paragraphs. A quoted third party may be the person apologizing. Preserve old URLs when correcting attribution.

## Acceptance checklist for the next 250

- Select a distinct, documented apology. Exclude severe violence, abuse and atrocities. Check for duplicate incidents across names and dates. Choose a specific title and at least one existing category. Use Love letters only for correspondence between romantic partners.
- Identify who actually apologized and to whom. Record medium and the most precise defensible date. Label publication or reporting dates. Explain what happened and what the person acknowledged in plain language. Only describe a response or resolution when sourced.
- Supply a direct, accessible source with publisher and locator. Prefer the letter, transcript or original recording. Seek independent reporting if relying on a secondary account. Check the linked passage manually. Never promote a paraphrase to a quotation. Preserve original language, label translations and identify omissions. Document any summary exception in the audit script.
- Check both bylines. Verify identity, reuse terms and attribution on the original image page. Save the source, creator, license, checksum and crop in the portrait manifest. Inspect the thumbnail and credits. Document any sender exception. Do not substitute a relative, co-signer or unrelated portrait.
- For modern stories search by incident, name and date in the original language. Prefer the speaker’s channel or a reputable broadcaster. Watch the clip, verify the words and check embedding rights and captions. Distinguish original speech, subsequent response and news coverage. Provide a text alternative and publisher link. Include a sourced blockquote on every video page. Match it to the correct event and label any follow-up. For non-English excerpts set the blockquote language and add a separate English translation using <code>&lt;span class="translation" lang="en"&gt;</code> as on Messi’s page. Check both the expanded phone and the lock-screen dialog. Summaries alone do not generate simulated messages. Use the existing recording figure and click-to-load player. Record any unavailable broadcast exception explicitly during review.
- Review batches of 25. Have a second reader check attribution, links, wording, rights and sensitivity before release. Test a letter, a summary and a video on mobile and desktop, including search, combined filters, reload, keyboard access and the direct source link.

## Build and verify

Edit the articles in `priv/static/brand-entry-archive.html`. Follow the existing portrait workflow in `scripts/portraits.exs` when adding images. From the repository root run

```sh
mix run --no-start scripts/portraits.exs
python3 scripts/share.py
python3 scripts/audit_archive.py
python3 scripts/audit_archive.py --check
mix precommit
```

Review the CSV diff before publishing. The offline check compares generated pages, verifies required fields, known categories, portrait assets, declared omissions and recording markup. It cannot determine authenticity, licensing, link availability or playback. Repeat the manual checks after deployment.
