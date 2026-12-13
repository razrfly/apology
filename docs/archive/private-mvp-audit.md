# Private MVP review · 12 December 2026

> **Historical · archived 13 December 2026.** This review predates the shipped writer. It names #24 and #30 as authoritative and describes a homepage that routed to /thread. Neither is true now. Launch status lives in [#44](https://github.com/razrfly/apology/issues/44). Start from the [application map](../../AGENTS.md#where-things-are) instead.

Scope is the local main checkout including pending edits. [#24](https://github.com/razrfly/apology/issues/24) governs launch and [#30](https://github.com/razrfly/apology/issues/30) governs walkthroughs. This is a source and local test audit. No live accounts, external mail, deployment or device behavior verified.

**Start with the [flow index](https://apolojee.com/brand/mockups/flows)** or the same path on local Phoenix. Use fictional data. The review pages run a JavaScript simulation. The actual homepage routes to /thread, which writes to Postgres immediately on “Create private links”. Do not use real letters for review.

## Walk through both sides

1. [Mock Home](https://apolojee.com/brand/mockups/home) → Write an apology → Jeff takes responsibility → preview exactly what Cindy sees → email → new sender verifies email → confirm display name and destination → explicitly send → queued → delivered. Cindy opens the invitation without signing in, accepts and apologizes back, reviews and submits once. Jeff signs back in to see the response. Cindy reopening sees the recorded reply. Also run accept alone, decline and no reply.
2. [Mock Home](https://apolojee.com/brand/mockups/home) → Request an apology → describe the event and desired acknowledgment → link → cancel sign-in → edit → switch provider → confirm unchanged preview → create link → copy or share. Cindy opens, leaves, returns and offers a conditional apology. Jeff opens it and accepts, declines or writes a response. Cindy sees the final answer. End here. Repeat with a simple apology and a decline, both ending after Cindy’s turn.
3. Returning Jeff signs in on Home, writes either kind, skips the challenge and still confirms. Sign out, open the return URL as someone else, then switch back. Only Jeff should see the exchange. A recipient starting a separate letter becomes a new sender.

These are target journeys. The following table separates what can be reviewed today from what still needs a mock. Each row can reuse a screen with different states.

| Screen | Present in review | Remaining states and expected transitions |
|---|---|---|
| Home, Why, How | Two intents, orientation, sign-in explanation | Connect voluntary sign-in to signed-in Home and return. Put the send requirement before typing on the actual site. Explain forwarding and expiry. |
| Write | Fixed Jeff and Cindy, sample text, intent switch | Blank start, editable sender, optional recipient, prompts by intent, whitespace and length errors. Preserve edits on Back and intent change. Confirm discard. |
| Draft recovery | In-memory only | Show saved-in-this-tab status, save failure, clear, reload, warning before proposed 30 idle minutes, Continue editing, expired and start again. |
| Preview | Edit, channel switch, email field, sample headline | Show exact names and content, invalid or missing single address, named vs neutral chat card and long names. Keep the address when switching back. Never deliver to it in link mode. |
| Sign in | Four simulated buttons, cancel and switch | New vs returning, consent denied, blocked popup, offline, email code, resend, expired challenge, session expiry, account mismatch, confirm or switch, sign out. Other-device verification directs back to original tab. |
| Review and send | Separate simulated confirmation | Restore all fields including card choice. Confirm visible name separately from account identity. Edit returns to preview. Pending disables repeat taps. After timeout check status first. Retry the same operation only if needed. |
| Email receipt | Simulated sent | Queued, delivered, bounced, correction and resend. Show correct address. Retire the earlier invitation on replacement. Delivery does not imply a read. |
| Link receipt | Simulated ready | Copy success, manual copy fallback, native share, dismiss and reopen. Link ready does not imply shared. Warn that forwarding grants access and previews can persist. |
| Recipient entry | Invitation, open, expired sample | Email button, fallback and chat link converge. No account. Forwarded holder can act. Incomplete, malformed, revoked, blocked, expired and wrong-role states disclose no letter. No action on preview fetch. |
| Read and reply | Leave and resume, six choices across both kinds | Optional note for accept or decline. Require text for apology back or offered apology, plus a condition when conditional. Add review, edit, submit, pending, offline, timeout reconciliation, already answered and read-only receipt. Silence remains waiting until expiry. |
| Sender return | Simulated result, conditional follow-up | Owner sign-in, waiting, received, expired, wrong account, new letter. Review and confirm the last conditional answer. Show final state on both devices. |
| Report and block | Missing | Offer from invitation and letter, confirmation, cancel, report receipt, block future contact and show unavailable after blocking. Define how a guest blocks across separate direct links. |
| PWA | Mobile mockups | Browser and standalone launch, offline entry, interrupted verification, reconnect and status check. Never queue a private send offline. Test keyboard, Back, focus, rotation, text scaling and screen reader. |
| Editorial | Archive and accountability routes exist | Compare /famous and /accountability with #23’s archive and complaint guide. Update stale pending links in the index after review. |

Review [email and chat examples](https://apolojee.com/brand/mockups/recipient-previews) alongside the separate account verification message. Check light and dark, narrow inbox, plain text, fallback, expiry and unexpected-message help. Add actor, type, before/after state, direct fixture and approval status to each index row. Walk through on two devices before release.

## What Phoenix already does

- [Review script](../../priv/static/brand-assets/thread-review.js) resets to fixtures on reload. [Real client](../../priv/static/thread-assets/thread.js) creates a UUID and participant key, calls PUT, offers two copyable links and renders changes. The two experiences do not share draft or login state.
- [Private context](../../lib/apology/private.ex) and [controller](../../lib/apology_web/controllers/thread_controller.ex) implement creation retries, a creation quota, distinct holder roles, locked turns and a 90-day lifetime with hourly cleanup. Both role links currently grant access by possession. A verified sender account is absent.
- [Tests](../../test/apology_web/controllers/thread_controller_test.exs) exercise both kinds, conditional answers, retries, expiry, invalid input and quota. The full local suite passed 20 tests. It does not prove browser recovery, provider redirects, actual delivery or installation.

## Proposed data changes after walkthrough approval

| Boundary | Keep | Add or decide |
|---|---|---|
| Accounts | users, unique clerk_id and required unique email, display_name, avatar_url, existing lookup helpers | Map verified identity server-side. Handle missing email and email collisions explicitly. Never merge by email alone. Keep each letter’s displayed name fixed after send. |
| Guest draft | No permanent table required for same-tab scope | Save kind, names, message, channel, email, preview preference and last edit in tab session storage. Use a short-lived opaque handoff for redirect continuity. Clear on confirmed send, discard, sign-out or expiry. No text in redirect state, logs or analytics. Cross-device recovery would change scope. |
| Exchange | private_exchanges UUID, kind, message, name snapshots, response and answer maps, expiry | Add sender_user_id FK and owner index, sent timestamp and revocation. Relax recipient_name in both migration and changeset, handle blank display. Preserve existing rows under an explicit legacy policy. Require owner for new sends and sender reads/actions. |
| Invitation | Existing recipient hash and fragment-based entry | Support revocation and replacement, unique public preview ID and approved preview mode. Store only a verifier for access where possible. Decide how to recover a copyable link after re-login or for mail retries, since current invitation generation depends on the sender key. |
| Delivery | Local/test Swoosh configuration | Add deliveries with exchange FK, channel, protected destination, unique operation key, provider ID, status and timestamps. Commit exchange and queued delivery together. Retry via durable worker, deduplicate provider events, handle late events and purge sensitive delivery data. |
| Safety | Creation quota | Add reports and suppression records with scope, timestamps and retention rules. Define report handling before allowing real mail. |
| Public | Existing campaign tables | No campaign, signature, chat stream or general messages schema required for the fixed turns. |

## Build and release order

1. Finish #30 first. Decide if this-tab recovery is sufficient, how Jeff returns after closing the tab (recommend a signed-in Sent list), whether to send a neutral reply notification, and what blocking means for an anonymous link. Keep neutral previews as the proposed default.
2. Confirm whether a Clerk development instance exists. Configure email, Google, Facebook and Apple per #24, test return destinations in browser and installed mode. LinkedIn is outside current scope. No active Clerk integration was found in the checkout. Verify session on final creation, bind owner from server identity and recheck sender access. A callback only restores review. Authentication does not establish a display name’s truth.
3. Implement a link-only vertical slice for both kinds, including recovery, expiry and blocking. Then add verified-domain Resend, signed delivery updates, retries and bounce correction. Test real Gmail and Apple Mail, WhatsApp and Messenger previews, scanner visits and signed-out opening. Keep letter, recipient and credentials out of public cards.
4. Add install manifest, icons, standalone launch and offline fallback. Cache only public resources. Stage over HTTPS. Verify iPhone, Android and desktop. [Worker](../../cloudflare/worker.js) forwards Thread to Phoenix. Follow the [migration plan](../../README.md) for D1 links, preserving issuing origins through rollback and legacy hosts for at least 90 days after last legacy creation.

## Issue disposition

- Keep #24 and #30. Record foundation approval from #24 in #30. The public pages and flow index exist. Their existence alone does not establish walkthrough approval.
- Keep #21 for private implementation and #7 for the identity mapping work if narrowed. Reconcile older requirements with #24. Keep #23 pending review. Extract any relevant release checks from #13 before deferring signature work.
- #10 is a candidate to close as a historical audit. #20 can be retired as the active roadmap after linking #24 and preserving future work. Defer #8, #9’s campaign-specific work and #18. Keep #1–6 as reference or triage separately. No additional umbrella issue needed.
