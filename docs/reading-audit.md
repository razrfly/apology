# Archive wording audit · 12 December 2026

[Issue 35](https://github.com/razrfly/apology/issues/35) sets the rubric. [The CSV](reading-audit.csv) compares main at 5badcbf with wording-2. This is a pipeline audit of every indexed record. Only 12 have curated readings. It does not establish accuracy.

| Evidence | Before | After |
|---|---:|---:|
| Action |204|168|
| Regret or request for pardon |462|461|
| Ownership |11|17|
| Impact |3|11|
| Repair |2|1|
| Prevention |1|0|

Of 500 entries, 13 have no quotation. Among the 487 with text, 16 have no marked phrase, 289 have one, 177 have two and five have three. Blank cells mean unresolved. The separate file lafcadio-hearn-thanks-in-haste.html is outside the index. Check its provenance before deciding whether to restore it.

Lincoln's full letter names his mistaken recommendation and accepts error. Gratitude and credit to Grant do not establish regret or harm. The older matcher also dropped negation after “for not” and could count “life” in “for my life” as an action. Promising to try to do better gives no specific remedy. Musk's outage statement names work on the cause, but its desired outcome alone does not establish another preventive step. Zero prevention matches is a review priority, never an estimate of prevalence.

## Repeatable checks

Run these in a clean checkout before publishing archive changes. The first command emits one JSON object per indexed entry and a summary on stderr. No server, model download or private messages are required.

    node scripts/audit_readings.mjs > /tmp/reading-run.jsonl
    node --test test/readings_test.mjs
    mix precommit

The audit compares archive and detail text, checks one record per slug, verifies evidence positions, and warns about extra files. Offsets are UTF-16 indices in trimmed blockquote textContent. The extractor assumes the current generated HTML. Update fixtures if adding nested markup, entities or multiple quotations. The one full letter retains its layout. Card previews can be shorter. Translations, editorial summaries and surrounding context are excluded.

## Recommended rollout

1. Run the same audit in CI and a server batch job. Save version, source hash, language, scope, model revision, evidence offsets and reviewer decisions for public material. Diff by slug and hash. Require re-review of changed curated text, show newly empty results and block invalid spans. Current curated entries override rules when their phrases match. Bind future overrides to the full hash. Publish a reviewed manifest atomically and retain the prior version for rollback.
2. Start with the 16 unmarked quotations, all repair and prevention candidates, disputed readings, non-English texts, and a stratified random sample. Use two independent readers, resolve disagreements and keep a separate blind test set. Include fictional drafts, courtesy, negation, conditional harm, jokes, reported speech and hard negatives. Check reuse rights. Group translations, speakers and related events together before splitting. Use native speakers for each supported language.
3. Label clauses in context. Record each feature as present, not expressed, unclear or not applicable. Save exact spans for presence and reasons for exclusions. The current detector supports only present and unclear and one span per feature. Separate apology act, scope, blame transfer, response demands and a proposed vs completed remedy. A request for forgiveness can coexist with ownership. Keep abstention available. For internal research only, divide present by present plus not expressed on complete comparable drafts with fixed applicability and no unresolved features. Never show a sincerity score.
4. Benchmark these rules against character and word TF-IDF with six independent logistic regressions. Then fine-tune [multilingual MiniLM](https://huggingface.co/microsoft/Multilingual-MiniLM-L12-H384) for clause labels with evidence extraction, comparing [XLM-R base](https://huggingface.co/FacebookAI/xlm-roberta-base) offline. Use overlapping paragraphs for long letters, deduplicate offsets, and retain contradictions. Neither checkpoint comes trained on this rubric. Do not treat automatic labels as ground truth. Report per-feature precision, recall, span F1, abstention, uncertainty intervals, reviewer agreement, latency and memory by language and source scope. Require improvement over rules on held-out data before switching. Keep rare labels manual until independently validated.
5. For private drafts, use an optional “Review my wording” before Send. Call assess(text) locally with no archive slug. Start with a checklist and fictional test cases. Show a quoted observation and at most one optional question. For “I’m sorry you were upset,” ask “Would you like to name what happened?” Avoid prompting on condolences or courtesies. Clear results on edit or exit. Never block sending. Test that a unique fictional draft, labels and embeddings never reach storage, logs, analytics, network or recipient UI. No private training data. Server inference on private drafts needs a separate privacy decision.
