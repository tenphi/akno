# @tenphi/akno-core

## 0.22.3

### Patch Changes

- [#269](https://github.com/tenphi/akno/pull/269) [`4fc3316`](https://github.com/tenphi/akno/commit/4fc33163578d0365f830b1a10a8f2a82bdbb61c9) Thanks [@tenphi](https://github.com/tenphi)! - Qualify each Markdown list item and table row on its own. A hedge, plan or report wording in one entry no longer spreads to its siblings, and a long ledger or table no longer exceeds the discourse frame and reports `prose_discourse_unresolved` for every line. An empty sibling list item is no longer read as a setext heading underline. Headings, lead-in paragraphs and table headers still qualify the entries beneath them. The prose projection version changes, so the next index pass requalifies existing pages without rewriting them.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.22.3

## 0.22.2

### Patch Changes

- [#267](https://github.com/tenphi/akno/pull/267) [`dc7adb2`](https://github.com/tenphi/akno/commit/dc7adb21a48cf27e8cadde8e4a8e66e304455914) Thanks [@tenphi](https://github.com/tenphi)! - Stop curate from damaging retained memory. Hygiene and synthesis rewrites were checked only for keeping each `<!-- akno:item -->` marker id, so a rewrite could drop the payload's visible status label (such as `**Reported by the user:**`), reword the retained text, or put a blank line between marker and payload, and still be applied. Each damaged item then left answers, and every `recall` and `graph` result reported `partial_memory_index`, which stops an agent from saying something is not recorded. A rewrite may still move a marker and its payload line, but must keep both byte for byte and adjacent, or it is rejected before verification. `doctor` now warns, with counts only, when retained memory items have no valid payload line, when a memory id is on more than one page, or when the projection is out of step with the index. Before, it reported a healthy service while every recall was degraded.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.22.2

## 0.22.1

### Patch Changes

- [#263](https://github.com/tenphi/akno/pull/263) [`dd5c894`](https://github.com/tenphi/akno/commit/dd5c894bb15c701fab699116df41d6033f6df719) Thanks [@tenphi](https://github.com/tenphi)! - Stop failing whole verification batches when the verifier grounds an email's first-person author through the item's own structure. A frame's structured author label now grounds its explicit author even when the reference cites another frame of the same item, such as the email's `From:` header line, as its name anchor, and a mailbox-style label such as `Ada Marlow <ada.marlow@example.com>` also grounds its display name. Previously both forms failed as `context_witness_invalid`, holding every candidate in the batch as `discourse_uncertain` and marking the receipt `retain_verification_failed`. An explicit name that is not the frame's own author must still occur in its own frame, a cited anchor in another item is still rejected, and part of a display name is not accepted. Replaying recorded live verifier responses with identical model output, 5 of the 8 rejected verdicts in three runs of an invented scheduled email report are now grounded, and none of the 548 verdicts from the 224 recorded benchmark runs changes. The verifier contract is unchanged.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.22.1

## 0.22.0

### Minor Changes

- [#258](https://github.com/tenphi/akno/pull/258) [`fe9a92c`](https://github.com/tenphi/akno/commit/fe9a92c9fc28bba957a31ff46199b2e85805c917) Thanks [@tenphi](https://github.com/tenphi)! - Add `maintenance.retain.stop_words`: names and terms never to retain. Extraction is told to skip them, and any candidate that still names one in its text, subject, destination, support or speaker, along with anything that depends on it, is held as `stop_word` before verification. Applies to extracted and supplied candidates, `remember`, and folder timeline curation.

### Patch Changes

- [#256](https://github.com/tenphi/akno/pull/256) [`67d0642`](https://github.com/tenphi/akno/commit/67d06428403adfedf75d10dde125e55c7dc918aa) Thanks [@tenphi](https://github.com/tenphi)! - Read the answer the ChatGPT subscription backend streams. Its terminal `response.completed` event now carries an empty `output`, and each item arrives only in its own `response.output_item.done` event. Every generative call on the subscription therefore failed with "Responses API response had no output text", and that call never reached the API-key fallback, because the stream itself had completed. The streamed items now stand in for an empty terminal output. A terminal response that carries its own output, as the public API's does, is used unchanged.
- Updated dependencies [[`fe9a92c`](https://github.com/tenphi/akno/commit/fe9a92c9fc28bba957a31ff46199b2e85805c917)]:
  - @tenphi/akno-protocol@0.22.0

## 0.21.0

### Minor Changes

- [#251](https://github.com/tenphi/akno/pull/251) [`b3412ce`](https://github.com/tenphi/akno/commit/b3412ce43c23bd894606dcece490195660ec5143) Thanks [@tenphi](https://github.com/tenphi)! - Add ChatGPT subscription access for the generative roles. A provider with `auth: "chatgpt"` bills the ChatGPT plan Codex is signed in to on this machine instead of an API key. It reads the login from `$CODEX_HOME/auth.json` on every call and never refreshes it, and it sends streamed, stateless Responses calls to the Codex backend. Embeddings and a Decisions or endpoint reranker still need an API-key provider: pointed at the subscription, those roles resolve as unavailable with the fix in the reason. API keys remain the default.

  `fallback` on a subscription provider names an API-key provider that serves a call the subscription cannot: no usable login, a refusal, a usage limit, an outage or a timeout. Every result whose op needed such a call carries a `model_fallback` entry in a new optional `warnings` field, beside an unchanged `status`. The CLI prints it, the service logs fallbacks from background work, and `akno doctor` shows a warning on roles that are falling back. The protocol version is unchanged: the field is optional.

### Patch Changes

- Updated dependencies [[`b3412ce`](https://github.com/tenphi/akno/commit/b3412ce43c23bd894606dcece490195660ec5143)]:
  - @tenphi/akno-protocol@0.21.0

## 0.20.0

### Minor Changes

- [`d0b3232`](https://github.com/tenphi/akno/commit/d0b323227662e32289e913d85ad5cfe23317eee5) Thanks [@tenphi](https://github.com/tenphi)! - Add opt-in fact retrieval. `recall.facts` makes derived facts searchable by full text and claim embedding and shows the lines whose facts matched first on each card, without changing which cards return or their order. `recall({ format: "facts" })` returns a ranked fact list with `slug:line` locators, evidence lines for sources without facts, and a compact `text` rendering. The CLI exposes both as `akno recall --format facts` and `--facts` / `--no-facts`. `index.fact_extraction: "complete"` derives one fact per checkable line. `recall.fact_ranking` and `recall.line_targeting` are measured alternatives, off by default.

  Schema 50 adds a fact search index and fact vectors on upgrade. Every new setting is off by default and the wire protocol is unchanged.

### Patch Changes

- Updated dependencies [[`d0b3232`](https://github.com/tenphi/akno/commit/d0b323227662e32289e913d85ad5cfe23317eee5)]:
  - @tenphi/akno-protocol@0.20.0

## 0.19.5

### Patch Changes

- [#246](https://github.com/tenphi/akno/pull/246) [`f9a3b9d`](https://github.com/tenphi/akno/commit/f9a3b9da3bbbca878b2e26b36ca2fe20aca99be4) Thanks [@tenphi](https://github.com/tenphi)! - Stop refusing a whole-page rewrite over lines it keeps unchanged. Conflict detection checked every line of a `content` write against the page, so two entries the page already held side by side, such as `Blackwater Bay: Origins … 9/10` and `Blackwater Bay: Tides … 8/10`, conflicted with each other, and any rewrite of that page was refused. A rewrite now checks only the lines it adds, and a `replace` skips the context it carries over from `find`. A rewrite that changes a value is still flagged.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.19.5

## 0.19.4

### Patch Changes

- [#244](https://github.com/tenphi/akno/pull/244) [`3bb2033`](https://github.com/tenphi/akno/commit/3bb20336d9b73e380e16a0f7574f8929d3be7ffa) Thanks [@tenphi](https://github.com/tenphi)! - Stop failing an automatically retained source revision when the page an earlier memory from the same source was first written to has since been moved, folded into a folder or removed. Comparing new evidence with earlier memories read every page those memories were originally written to, alongside the page each one lives on now, and a missing original page threw `not_found`. Retain then held the whole revision as `retain_apply_failed`, and every later revision of that source failed the same way. A page that no longer exists now contributes no lines: the earlier memory is compared where it lives now, and one that no page carries any more is skipped as before. Other read failures still fail the revision.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.19.4

## 0.19.3

### Patch Changes

- [#243](https://github.com/tenphi/akno/pull/243) [`683c363`](https://github.com/tenphi/akno/commit/683c36307682cc1cd6a22e5194ce5ad84dc30404) Thanks [@tenphi](https://github.com/tenphi)! - Stop holding automatically retained memories when the verifier grounds a reference through the conversation's own structure. A speakerless assistant or user turn now supplies its role as the first-person author label, and a name stated in an earlier turn by the same author can anchor a later pronoun or short name in that author's turn. Another author's turn, a later turn or a turn without an author label still cannot donate an identity, an explicit name must still occur in its own frame, and every reference keeps its semantic-role and preservation checks. Previously these legitimate references failed as `context_witness_invalid`. Replaying 224 recorded live retention runs with identical model responses, these holds fell from 87 to 34 and written memories rose from 216 to 251, with no previously written memory lost. The verifier contract changes, so `RETAIN_VERIFIER_VERSION` advances to v54.

- [#241](https://github.com/tenphi/akno/pull/241) [`98891f1`](https://github.com/tenphi/akno/commit/98891f13105654d0442033d9105e265ecdde1fd6) Thanks [@tenphi](https://github.com/tenphi)! - Give an automatically retained candidate that the verifier refused only for its wording one chance to be corrected. The rewrite sees the verifier's comparison, mismatches and context audit and the candidate's exact frame; it may change only the readable text, never labels, spans, time, relations or destination, and it may name only what that frame names. The revised text passes the cleaner and a fresh verification bound to the original proposition, and any refusal keeps the first hold. Typed-label disagreements, durability or scope refusals and malformed or unavailable verification are never revised. Receipts report each attempt under `feedback_revision` and its calls under `model_usage.revision` and `model_usage.reverification`. Set `maintenance.retain.verification_revision` to `false` to keep every first refusal final.
- Updated dependencies [[`98891f1`](https://github.com/tenphi/akno/commit/98891f13105654d0442033d9105e265ecdde1fd6)]:
  - @tenphi/akno-protocol@0.19.3

## 0.19.2

### Patch Changes

- [#239](https://github.com/tenphi/akno/pull/239) [`c719a72`](https://github.com/tenphi/akno/commit/c719a724dca836c4d70da10414464344ba920b69) Thanks [@tenphi](https://github.com/tenphi)! - Compare earlier correlated records in bounded batches instead of failing closed on the size of the whole source group. Once a long conversation had retained more than sixteen memories, every later revision with a held candidate reported `deciding_relation_unavailable` and restricted all of the conversation's earlier memories as `pending_correction`. Each model call is still bounded; only a batch that cannot be compared is held, oversized held source text is split at item and line boundaries, and an earlier record whose line no longer exists is skipped. Upgrading to schema 49 releases holds recorded by the old size guard once.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.19.2

## 0.19.1

### Patch Changes

- [#237](https://github.com/tenphi/akno/pull/237) [`aeac4d6`](https://github.com/tenphi/akno/commit/aeac4d6d647a4845005a1cf656d21be0249e85d2) Thanks [@tenphi](https://github.com/tenphi)! - Keep source-grounding refusals as cached maintenance holds without discarding valid sibling verdicts. Reject curator requests to revise sealed managed-item repairs for replanning, preserving exact edit authority and reporting semantic refusals separately from execution failures.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.19.1

## 0.19.0

### Minor Changes

- [#235](https://github.com/tenphi/akno/pull/235) [`3d6e2e2`](https://github.com/tenphi/akno/commit/3d6e2e2c1b0b8f4e53804c3e90d43ea20ae3c6b6) Thanks [@tenphi](https://github.com/tenphi)! - Use OpenAI Decisions API by default in the OpenAI Luna setup for faster reranking without output generation. Add explicit Decisions probability qualification and complete-batch validation; preserve native endpoint and base-model LLM modes. Failed or invalid requests retain candidates with visible degradation.

  Recall qualification now has a Decisions variant, so the wire protocol advances to 5. Upgrade the client and server together and restart long-running hosts.

### Patch Changes

- Updated dependencies [[`3d6e2e2`](https://github.com/tenphi/akno/commit/3d6e2e2c1b0b8f4e53804c3e90d43ea20ae3c6b6)]:
  - @tenphi/akno-protocol@0.19.0

## 0.18.16

### Patch Changes

- [#232](https://github.com/tenphi/akno/pull/232) [`7af9d70`](https://github.com/tenphi/akno/commit/7af9d70d42d5c29fc56e0a9a7ccfa45db4ba860a) Thanks [@tenphi](https://github.com/tenphi)! - Display named timeline senders without repeating their mailbox, match opening attribution against the original source identity, and preserve listing verbs and Markdown-safe email addresses. Existing timeline references can be refreshed through the explicit journalled reconciliation without changing canonical facts or provenance.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.16

## 0.18.15

### Patch Changes

- [#229](https://github.com/tenphi/akno/pull/229) [`71580b2`](https://github.com/tenphi/akno/commit/71580b235dc0ba61d0e0ab176fca9ce8ca5364d0) Thanks [@tenphi](https://github.com/tenphi)! - Verify every inner reporter against the selected proposition using unchanged source frames and same-source name anchors. Unambiguous short names no longer require reconstructed full-name excerpts; unrelated reports, ambiguous aliases and changed readable reporting roles remain withheld.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.15

## 0.18.14

### Patch Changes

- [#226](https://github.com/tenphi/akno/pull/226) [`44547ff`](https://github.com/tenphi/akno/commit/44547fffb680841c23f28632c242b9ae3c613808) Thanks [@tenphi](https://github.com/tenphi)! - Ground automatic retention context checks in immutable original source frames and readable candidate text. Explicit same-source antecedent bindings preserve useful pronoun and short-name context while uncertain identities, omitted roles and foreign source anchors remain withheld. Keep the described property object separate from its reporting wrapper and preserve the source-current status reference.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.14

## 0.18.13

### Patch Changes

- [#223](https://github.com/tenphi/akno/pull/223) [`dd6efd6`](https://github.com/tenphi/akno/commit/dd6efd6a02335732d9f82a29ba7cf4a362b451de) Thanks [@tenphi](https://github.com/tenphi)! - Bind automatic retention temporal audits to immutable owned source frames and the original readable candidate, preventing deciding excerpt paraphrases while preserving independent temporal, semantic and admission checks.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.13

## 0.18.12

### Patch Changes

- [#220](https://github.com/tenphi/akno/pull/220) [`fe56012`](https://github.com/tenphi/akno/commit/fe56012f0f3f886c463176123edceca49954fb22) Thanks [@tenphi](https://github.com/tenphi)! - Expose bounded, content-safe automatic retention verifier diagnostics with distinct transport, JSON, verdict-set and grounded audit failure codes. Preserve per-batch usage and request counts, distinguish elapsed verification time from summed call latency, and keep semantic refusal, source atomicity and replay behavior unchanged. Historical receipts remain readable; targeted partial-receipt recovery remains explicitly unsupported.
- Updated dependencies [[`fe56012`](https://github.com/tenphi/akno/commit/fe56012f0f3f886c463176123edceca49954fb22)]:
  - @tenphi/akno-protocol@0.18.12

## 0.18.11

### Patch Changes

- [#215](https://github.com/tenphi/akno/pull/215) [`407c47e`](https://github.com/tenphi/akno/commit/407c47eba5694a1a8e9796beca4d85249db83de7) Thanks [@tenphi](https://github.com/tenphi)! - Automatic retention now separately checks whether a source supplies lasting knowledge and whether the retained wording makes sense outside its conversation. One-off task complaints and rerun requests cannot become durable preferences or plans solely because their wording is supported; unresolved conversational references are held without guessing their addressee.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.11

## 0.18.10

### Patch Changes

- [#212](https://github.com/tenphi/akno/pull/212) [`ab5a918`](https://github.com/tenphi/akno/commit/ab5a91864ad118274fdc96b63106c38b627a3fc4) Thanks [@tenphi](https://github.com/tenphi)! - Keep an exact structured source speaker from being mistaken for a different reporter after display-label sanitization. Preserve the original sender and provenance; unsupported aliases, cross-speaker support and inner-report evidence still use the existing guards. Apply the optional retention output allowance to verification too, avoiding truncated verifier calls and their repeated full-source requests; phase defaults and model-role ceilings are preserved.

  Add opt-in batch-scoped verification failure for automatic new-source retention: preserve independent verified records while withholding invalid batches and their transitive dependents. Whole-source failure remains the default and is mandatory for replacement corrections.

- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.10

## 0.18.9

### Patch Changes

- [#209](https://github.com/tenphi/akno/pull/209) [`eb266c0`](https://github.com/tenphi/akno/commit/eb266c0afa2e60b912dc805a6c354e0c6e569cef) Thanks [@tenphi](https://github.com/tenphi)! - Allow explicit, replay-safe retries of automatic extraction transport failures that produced no candidates or writes. Add an optional retention-only model deadline and generation output allowance for large reports and repairs, plus opt-in parallel independent verifier batches, and avoid repeated page scans when building the complete folder taxonomy. Admission, verification, evidence, model settings and destination order are unchanged.
- Updated dependencies [[`eb266c0`](https://github.com/tenphi/akno/commit/eb266c0afa2e60b912dc805a6c354e0c6e569cef)]:
  - @tenphi/akno-protocol@0.18.9

## 0.18.8

### Patch Changes

- [#206](https://github.com/tenphi/akno/pull/206) [`df57dcb`](https://github.com/tenphi/akno/commit/df57dcb6945f65ea5cca5a36b99a795615a5cf12) Thanks [@tenphi](https://github.com/tenphi)! - Preserve independently verified answer blocks when another block's audit is unavailable, reporting partial coverage and unavailable block counts separately from semantic rejection. Keep population readings literal and private verdict wording concise under existing model budgets.
- Updated dependencies [[`df57dcb`](https://github.com/tenphi/akno/commit/df57dcb6945f65ea5cca5a36b99a795615a5cf12)]:
  - @tenphi/akno-protocol@0.18.8

## 0.18.7

### Patch Changes

- [#204](https://github.com/tenphi/akno/pull/204) [`a5dafe7`](https://github.com/tenphi/akno/commit/a5dafe74d22b99d0569252a5497383e4f9124dcc) Thanks [@tenphi](https://github.com/tenphi)! - Read candidate case counts and scope without source records before comparing populations, so a verifier cannot reinterpret an asserted two-session sample as four to fit source totals. Keep exact candidate quotations, typed holds and complete model-call accounting.

- [#202](https://github.com/tenphi/akno/pull/202) [`d7e5f98`](https://github.com/tenphi/akno/commit/d7e5f988f0ae3f7ab3c69095ac49ccbf2ea44f16) Thanks [@tenphi](https://github.com/tenphi)! - Preserve distinct case populations when answering from observations and reflected conclusions. Read exact current support independently, compare counts and explicit shared identities in a bounded separate check, and require the ordinary semantic verifier too. Repeated lineage and raw citations cannot inflate or merge the sample; unavailable audits remain typed holds.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.7

## 0.18.6

### Patch Changes

- [#200](https://github.com/tenphi/akno/pull/200) [`c3be7fe`](https://github.com/tenphi/akno/commit/c3be7fe3db71588610807ebff9eb75dd5bcfdc91) Thanks [@tenphi](https://github.com/tenphi)! - Preserve recorded-sample limits when generating and assessing observations and reflected principles. A general-practice claim now requires explicit general-rule support rather than an all-positive checklist over finite recorded cases; useful bounded comparisons remain eligible under the existing evidence, verification and write policies.

  Include current page titles in semantic conflict assessment and its cache so separately recorded dated sessions can coexist without treating competing dates for one event as compatible by default.

  Use `gpt-6-luna` in guided setup and live benchmark defaults. Existing installation settings and historical measurement records are preserved.

- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.6

## 0.18.5

### Patch Changes

- [#197](https://github.com/tenphi/akno/pull/197) [`157b08f`](https://github.com/tenphi/akno/commit/157b08fe7cbecbb7fb9e70f6761740e4256347c2) Thanks [@tenphi](https://github.com/tenphi)! - Give a stale declared overview one bounded draft correction attempt using its validation feedback and unchanged evidence. Repaired drafts still pass every protection, semantic verification, review, and write-budget check; failed attempts remain inspectable and retain normal retry backoff.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.5

## 0.18.4

### Patch Changes

- [#195](https://github.com/tenphi/akno/pull/195) [`a1a1428`](https://github.com/tenphi/akno/commit/a1a1428148933a34c76beb632fd1f4c301a29610) Thanks [@tenphi](https://github.com/tenphi)! - Bind each new reflected principle to its exact observation markers and payloads. Changed or missing leaf support makes only the affected conclusion historical and ineligible as current factual evidence, even when it has no indexed fact row. Read and explicit pins preserve qualified history; current recall, automatic context, and answers respect the dependency boundary. Qualification survives unchanged indexing and rebuild without rewriting knowledge-base files.

  Older generated principles without exact lineage remain inspectable history. A freshly assessed reflection can append a supported replacement. Whole-page summaries cannot bypass conclusion eligibility, and derived reflection payloads are excluded from level-one fact mining.

- Updated dependencies [[`a1a1428`](https://github.com/tenphi/akno/commit/a1a1428148933a34c76beb632fd1f4c301a29610)]:
  - @tenphi/akno-protocol@0.18.4

## 0.18.3

### Patch Changes

- [#193](https://github.com/tenphi/akno/pull/193) [`a890709`](https://github.com/tenphi/akno/commit/a8907093d4e434e0755965a03b5cc78e563011cf) Thanks [@tenphi](https://github.com/tenphi)! - Keep a direct assertion's provenance author separate from its readable actors and reporters when generating and verifying answers. Faithful copies no longer receive a metadata-only requirement to name the author. The independent source reading also binds explicitly named reporters to their reported predicates, so a positive broad verdict cannot excuse an answer-absent reporter or a changed role; source selection, qualification and predicate timing remain required.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.3

## 0.18.2

### Patch Changes

- [#190](https://github.com/tenphi/akno/pull/190) [`9142c21`](https://github.com/tenphi/akno/commit/9142c21075a048891539083bc4bfc9b3f1d8aa0b) Thanks [@tenphi](https://github.com/tenphi)! - Keep dates attached to their stated operation during automatic retention and grounded answers. Compare each selected predicate's timing and status independently, preserve undated completed actions as useful claims, and withhold unsupported date transfers or schedule-to-occurrence changes.

  Raise the default answer-role output ceiling to 4,096 tokens so complete structured audits can fit; ordinary generation budgets and explicit caller-configured lower ceilings remain unchanged.

- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.2

## 0.18.1

### Patch Changes

- [#188](https://github.com/tenphi/akno/pull/188) [`a468f9f`](https://github.com/tenphi/akno/commit/a468f9fa37a0d3f589924663d66add9c08442f4b) Thanks [@tenphi](https://github.com/tenphi)! - Verify deciding relationships against earlier correlated retained assertions, including when the original source was never admitted. Keep displaced copies historical, preserve unchanged independent facts, and persist typed uncertainty when the relationship cannot be established. Allow verified partial answers from independent evidence while a related correction remains pending.
- Updated dependencies [[`a468f9f`](https://github.com/tenphi/akno/commit/a468f9fa37a0d3f589924663d66add9c08442f4b)]:
  - @tenphi/akno-protocol@0.18.1

## 0.18.0

### Minor Changes

- [#181](https://github.com/tenphi/akno/pull/181) [`d8509d7`](https://github.com/tenphi/akno/commit/d8509d76ac58849969a884e239e53e64dccc1b9c) Thanks [@tenphi](https://github.com/tenphi)! - Expose scoped raw page observations with ordered journal applications and undos to trusted hosts. Observations defer while service mutations commit, so external editor feedback never mistakes service writes for user changes.

### Patch Changes

- Updated dependencies []:
  - @tenphi/akno-protocol@0.18.0

## 0.17.2

### Patch Changes

- [#182](https://github.com/tenphi/akno/pull/182) [`86b0597`](https://github.com/tenphi/akno/commit/86b0597ce059d42331e3e387faf0b283af9df499) Thanks [@tenphi](https://github.com/tenphi)! - Keep validated withdrawal intent when a compound correction is held. Preserve earlier Markdown and support, but qualify prior correlated records as pending correction and hold current answers until the correction or retraction is admitted. Older copies remain historical after admission, unchanged replacement-supported facts remain usable, and restricted leaves cannot ground derived observations. The restriction survives replay, restart, rebuild and undo without accepting the held replacement.
- Updated dependencies [[`86b0597`](https://github.com/tenphi/akno/commit/86b0597ce059d42331e3e387faf0b283af9df499)]:
  - @tenphi/akno-protocol@0.17.2

## 0.17.1

### Patch Changes

- [#179](https://github.com/tenphi/akno/pull/179) [`527c33d`](https://github.com/tenphi/akno/commit/527c33d4a538737c1d7d594ae70092bceebe35e4) Thanks [@tenphi](https://github.com/tenphi)! - Let recall and focused automatic context retrieve explicitly requested estimated dates and arrival windows. Preserve tentative scheduled or due claims and events in planning views while keeping factual eligibility, attribution, caller overrides and ambient-history boundaries unchanged.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.17.1

## 0.17.0

### Minor Changes

- [#167](https://github.com/tenphi/akno/pull/167) [`2a0e641`](https://github.com/tenphi/akno/commit/2a0e641b83540014e353d57f00f5578af63997d5) Thanks [@tenphi](https://github.com/tenphi)! - Expose exact committed journal snapshots through `change(id)` and the trusted socket's `changes` command with `change_id`. Advertise `change_details` so hosts can display accurate edit receipts without comparing live files or guessing what a mutation saved.

### Patch Changes

- [#177](https://github.com/tenphi/akno/pull/177) [`6e401d1`](https://github.com/tenphi/akno/commit/6e401d1d197d0efef1628c8e0bfd1575980ae276) Thanks [@tenphi](https://github.com/tenphi)! - Preserve independently useful delivery estimates and other dated clauses during automatic report retention, including distinct item dates, ranges, source context and tentative status. Prevent duplicate dated memory when comparing newly extracted records with stored markers.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.17.0

## 0.16.8

### Patch Changes

- [#165](https://github.com/tenphi/akno/pull/165) [`835f7b7`](https://github.com/tenphi/akno/commit/835f7b763d7202eca52a40aaf5137c6fc53ae3a8) Thanks [@tenphi](https://github.com/tenphi)! - Reconcile retained folder timeline assertions with independently verified same-event and explicit update links. Preserve speakers, date alternatives, source support and original lifecycle; expose the links consistently in ledger Markdown and timeline queries. Preserve successful source caches across unrelated folder-policy changes, migrate exact legacy cache keys without extraction, cache unchanged relationship decisions and refuse stale evidence, unsupported updates and edits beyond owned relationship markers.
- Updated dependencies [[`835f7b7`](https://github.com/tenphi/akno/commit/835f7b763d7202eca52a40aaf5137c6fc53ae3a8)]:
  - @tenphi/akno-protocol@0.16.8

## 0.16.7

### Patch Changes

- [#163](https://github.com/tenphi/akno/pull/163) [`8e332b4`](https://github.com/tenphi/akno/commit/8e332b4eeddad7c5c2d67fe6e0dbc2847546e2cf) Thanks [@tenphi](https://github.com/tenphi)! - Verify unfamiliar documentary reporting relationships from exact source context during automatic retention. Preserve nested attribution and hold uncertain, unsupported or malformed decisions instead of requiring a fixed reporting-verb vocabulary.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.7

## 0.16.6

### Patch Changes

- [#161](https://github.com/tenphi/akno/pull/161) [`8275645`](https://github.com/tenphi/akno/commit/82756451be5e82d878b77dc87411be4e061470d8) Thanks [@tenphi](https://github.com/tenphi)! - Raise the default derive ceiling to 16,384 tokens so complete retention requests are no longer capped at a brief page-summary allowance. Smaller caller requests and explicit lower ceilings remain honored. Give multi-record retention repairs a bounded output allowance proportional to their failed records, while preserving configured model ceilings. Require complete repair transactions so unfinished JSON cannot replace original candidates; independent verification and admitted siblings remain intact.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.6

## 0.16.5

### Patch Changes

- [#158](https://github.com/tenphi/akno/pull/158) [`f4dc3c6`](https://github.com/tenphi/akno/commit/f4dc3c6bcab3f378baa03150fba8162f0a8dcaa4) Thanks [@tenphi](https://github.com/tenphi)! - Compare complete source-backed temporal assertions across writable canonical pages within their owning timeline before creating another memory. Preserve qualifications and existing identity, hold ambiguous or incomplete comparison sets, and keep correlated copy support consistent between Markdown and durable receipts.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.5

## 0.16.4

### Patch Changes

- [#156](https://github.com/tenphi/akno/pull/156) [`3d510de`](https://github.com/tenphi/akno/commit/3d510de4f268943ddbc1bb4e4fd0a1f5d9e27104) Thanks [@tenphi](https://github.com/tenphi)! - Recover unchanged, independently verified timeline candidates from sealed source receipts when older negative caches dropped their frames. Preserve candidate qualification and provenance across contract upgrades, including a held re-extraction, while rejecting stale or mismatched proofs and honoring human decisions and undo.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.4

## 0.16.3

### Patch Changes

- [#154](https://github.com/tenphi/akno/pull/154) [`edf073a`](https://github.com/tenphi/akno/commit/edf073a283875a6696f1055aa031204e4accef14) Thanks [@tenphi](https://github.com/tenphi)! - Scope source-timeline curator decisions to the selected ledger's purpose and distinguish qualified temporal memory from authored event formatting. Reconsider negative decisions once when the decision contract changes, preserving successful source progress and owner undo.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.3

## 0.16.2

### Patch Changes

- [#152](https://github.com/tenphi/akno/pull/152) [`a4b1d29`](https://github.com/tenphi/akno/commit/a4b1d29347e0043f36ba815b5f78791305793947) Thanks [@tenphi](https://github.com/tenphi)! - Reseal independently verified source-timeline prose corrections with their retention receipts and projections. Preserve actionable feedback and unfinished source progress for unsupported corrections, without repeating unchanged model work.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.2

## 0.16.1

### Patch Changes

- [#149](https://github.com/tenphi/akno/pull/149) [`2443446`](https://github.com/tenphi/akno/commit/2443446c3a38571137bd3fd379c46549cf31cd48) Thanks [@tenphi](https://github.com/tenphi)! - Allow longer source documents to progress through timeline curation by keeping one complete evidence snapshot and hashing duplicate page stages. Automatically shrink oversized source batches without repeating extraction, preserve cached continuation and receipt membership across restart, and report irreducible size holds without marking their facts as consumed.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.16.1

## 0.16.0

### Minor Changes

- [#147](https://github.com/tenphi/akno/pull/147) [`aa1a1ed`](https://github.com/tenphi/akno/commit/aa1a1ed5f708947308c5a1b2b0912d79918a7b31) Thanks [@tenphi](https://github.com/tenphi)! - Curate source-backed temporal assertions into declared timelines through verified retention and a ledger-owned memory companion. Keep source bytes and attribution intact, consolidate equivalent assertions without proof inflation, preserve conflicting dates, and track durable source progress so unchanged completed files skip extraction while unfinished work continues.

### Patch Changes

- Updated dependencies [[`aa1a1ed`](https://github.com/tenphi/akno/commit/aa1a1ed5f708947308c5a1b2b0912d79918a7b31)]:
  - @tenphi/akno-protocol@0.16.0

## 0.15.18

### Patch Changes

- [#144](https://github.com/tenphi/akno/pull/144) [`cb6c406`](https://github.com/tenphi/akno/commit/cb6c40664da181019e666d3a0b195c7ea8fd4fd3) Thanks [@tenphi](https://github.com/tenphi)! - Treat a valid timeline declaration as permission to maintain its ledger, including inside source-only
  or remember-denied folders. Keep source document policies intact and honor restrictions on the ledger
  itself. Timeline-history maintenance can now transfer standalone ancestor entries with absolute inline
  citations alongside unrelated generated references, preserving exact text, replay safety, and undo.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.18

## 0.15.17

### Patch Changes

- [#142](https://github.com/tenphi/akno/pull/142) [`15ba34b`](https://github.com/tenphi/akno/commit/15ba34bee2e889f5c5e023aa94a6e956914f98c8) Thanks [@tenphi](https://github.com/tenphi)! - Distinguish reported commitments from proposals during automatic retention and independently verify a generated plan's disposition against its source.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.17

## 0.15.16

### Patch Changes

- [#140](https://github.com/tenphi/akno/pull/140) [`03314ca`](https://github.com/tenphi/akno/commit/03314ca359efea6238c7b03815bdd86ecec08b6d) Thanks [@tenphi](https://github.com/tenphi)! - Show report attribution and temporal status once in retained timeline references. Explicit timeline reconciliation refreshes older references without changing their canonical memories or authored events.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.16

## 0.15.15

### Patch Changes

- [#137](https://github.com/tenphi/akno/pull/137) [`38f2ab9`](https://github.com/tenphi/akno/commit/38f2ab94699ebb6f01e76fabf8f4430e96d80fea) Thanks [@tenphi](https://github.com/tenphi)! - Prevent quoted sentences and unchecked options from being copied into factual synthesis, and guide the curator to use supported factual spans beside protected prose.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.15

## 0.15.14

### Patch Changes

- [#135](https://github.com/tenphi/akno/pull/135) [`4b9e901`](https://github.com/tenphi/akno/commit/4b9e901aba6deb29329692d8686731cc438a410f) Thanks [@tenphi](https://github.com/tenphi)! - Keep standalone events and source-backed retained references in one chronological timeline ledger. Explicit, journalled reconciliation moves older retained blocks into the dated list and can target a single timeline.
- Updated dependencies [[`4b9e901`](https://github.com/tenphi/akno/commit/4b9e901aba6deb29329692d8686731cc438a410f)]:
  - @tenphi/akno-protocol@0.15.14

## 0.15.13

### Patch Changes

- [#133](https://github.com/tenphi/akno/pull/133) [`c3d2911`](https://github.com/tenphi/akno/commit/c3d29113faef5428cccf5cd018765e4b7e4d8425) Thanks [@tenphi](https://github.com/tenphi)! - Render retained timeline references in the same date-and-separator style as authored events, with readable clocks and compact qualifications. Explicit reconciliation upgrades existing managed rows without changing authored content.
- Updated dependencies [[`c3d2911`](https://github.com/tenphi/akno/commit/c3d29113faef5428cccf5cd018765e4b7e4d8425)]:
  - @tenphi/akno-protocol@0.15.13

## 0.15.12

### Patch Changes

- [#131](https://github.com/tenphi/akno/pull/131) [`1fee445`](https://github.com/tenphi/akno/commit/1fee44599c60ccc23213001d560b4e9d934128af) Thanks [@tenphi](https://github.com/tenphi)! - Reconcile valid paragraph-form managed memories into timeline ledgers, matching the existing memory projection rules.
- Updated dependencies [[`1fee445`](https://github.com/tenphi/akno/commit/1fee44599c60ccc23213001d560b4e9d934128af)]:
  - @tenphi/akno-protocol@0.15.12

## 0.15.11

### Patch Changes

- [#128](https://github.com/tenphi/akno/pull/128) [`fb485c2`](https://github.com/tenphi/akno/commit/fb485c2975eb0b6ce3dd4deff40f98660b49114c) Thanks [@tenphi](https://github.com/tenphi)! - Materialize retained dated memories as source-linked references in their declared timeline ledgers. Keep references aligned through retention, retraction, forgetting, moves, and undo, and provide an explicit preview/apply reconciliation for existing memories.
- Updated dependencies [[`fb485c2`](https://github.com/tenphi/akno/commit/fb485c2975eb0b6ce3dd4deff40f98660b49114c)]:
  - @tenphi/akno-protocol@0.15.11

## 0.15.10

### Patch Changes

- [#125](https://github.com/tenphi/akno/pull/125) [`6438734`](https://github.com/tenphi/akno/commit/6438734ef147dd292fe0d6c4c1822e9357c2f2d1) Thanks [@tenphi](https://github.com/tenphi)! - Allow supported factual leads and middle spans to add or remove lines and factual paragraphs while protected qualified blocks keep their bytes, order, and discourse ownership.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.10

## 0.15.9

### Patch Changes

- [#123](https://github.com/tenphi/akno/pull/123) [`621a5f0`](https://github.com/tenphi/akno/commit/621a5f0499056b0de931d8aa326a6e3d9975aebf) Thanks [@tenphi](https://github.com/tenphi)! - Allow evidence-backed synthesis to update existing factual spans between protected qualified blocks in the same Markdown section while preserving protected context and line positions.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.9

## 0.15.8

### Patch Changes

- [#120](https://github.com/tenphi/akno/pull/120) [`b98edbe`](https://github.com/tenphi/akno/commit/b98edbe8196bd02d72d6ddbc466f8ab47b02a672) Thanks [@tenphi](https://github.com/tenphi)! - Reconcile past-dated overview entries across headings and status tables, keep elapsed plans distinct from confirmed completion, and retry rejected scoped overviews after a cooldown.

- [#122](https://github.com/tenphi/akno/pull/122) [`0b07ceb`](https://github.com/tenphi/akno/commit/0b07cebf8daa6e1de905f561c1420305593618c9) Thanks [@tenphi](https://github.com/tenphi)! - Allow in-place, evidence-verified synthesis of an existing factual paragraph before a protected qualified block while preserving its heading, block layout, and discourse context.

- [#121](https://github.com/tenphi/akno/pull/121) [`ce6ad06`](https://github.com/tenphi/akno/commit/ce6ad0665b22d048d4a6dd2b0ae36d9f55c63fd6) Thanks [@tenphi](https://github.com/tenphi)! - Allow synthesis to update an independent factual tail after a protected quotation or plan in the same section, while preserving the qualified block and its deciding context through draft, review, and apply.

- [#118](https://github.com/tenphi/akno/pull/118) [`9f14134`](https://github.com/tenphi/akno/commit/9f14134f9498c3ab2dc514d843c0024f8ec8f401) Thanks [@tenphi](https://github.com/tenphi)! - Verify the last applied writer in journal order for each path in a maintenance run, while retaining checks for surviving paths of earlier managed-item repairs and excluding rolled-back or older plan history.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.8

## 0.15.7

### Patch Changes

- [#116](https://github.com/tenphi/akno/pull/116) [`aa06471`](https://github.com/tenphi/akno/commit/aa06471e7bc4d0600df0681e036eaa83abe090cb) Thanks [@tenphi](https://github.com/tenphi)! - Allow explicitly scoped overviews to include multiple page types with literal exclusions and to reclassify unchanged, dated legacy links using their authored year.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.7

## 0.15.6

### Patch Changes

- [#113](https://github.com/tenphi/akno/pull/113) [`e3092aa`](https://github.com/tenphi/akno/commit/e3092aab223614f9f3fdb49f97ba73c67cca2b8c) Thanks [@tenphi](https://github.com/tenphi)! - Allow synthesis to use eligible facts and targeted events from mixed-content evidence pages while preserving
  their full-page qualifications. Report bounded evidence coverage and exclusions, withhold unsafe summaries,
  filter conflict evidence through the same checks, and revalidate sealed source spans before applying a plan.

- [#115](https://github.com/tenphi/akno/pull/115) [`25f19c7`](https://github.com/tenphi/akno/commit/25f19c7441ae2964672bfba747198f33aeeea1fc) Thanks [@tenphi](https://github.com/tenphi)! - Refresh explicitly scoped synthesis overviews when indexed members change or their schedule boundaries
  pass. Report bounded membership coverage, accept supported temporal section corrections without inferring
  completion, and revalidate membership and schedule phases before applying saved plans.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.6

## 0.15.5

### Patch Changes

- [#111](https://github.com/tenphi/akno/pull/111) [`79b3f67`](https://github.com/tenphi/akno/commit/79b3f67d63d7bcd23af39a1233864457dffe8ca0) Thanks [@tenphi](https://github.com/tenphi)! - Allow opted-in synthesis to update independent existing sections of a page containing qualified prose, while preserving protected sections and their context. Recheck these boundaries during plan revision and application, and expose scoped holds in curation reports.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.5

## 0.15.4

### Patch Changes

- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.4

## 0.15.3

### Patch Changes

- [#107](https://github.com/tenphi/akno/pull/107) [`e9770ef`](https://github.com/tenphi/akno/commit/e9770ef81dcf981e561a2b6c2a163ef6e4818518) Thanks [@tenphi](https://github.com/tenphi)! - Check adoption destination policy before planning and applying filing pages. Skip source, inference, and
  ignored destinations without writing or triggering rollback failures, and omit unavailable adoption actions
  from recall and timeline cards. Recheck approved plans when folder policy changes.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.3

## 0.15.2

### Patch Changes

- [#102](https://github.com/tenphi/akno/pull/102) [`598acfa`](https://github.com/tenphi/akno/commit/598acfa47915c3eb1518b8b8afb724cc4b62c59b) Thanks [@tenphi](https://github.com/tenphi)! - Explain the retained-time and exact-evidence contracts during automatic extraction. Give the bounded correction pass precise span errors and temporal schema diagnostics, including date errors hidden behind an earlier evidence failure, so routine reports can be repaired without weakening validation or independent semantic verification.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.2

## 0.15.1

### Patch Changes

- [#100](https://github.com/tenphi/akno/pull/100) [`2172472`](https://github.com/tenphi/akno/commit/217247222494102e326b3214ebc69d8ec042c60d) Thanks [@tenphi](https://github.com/tenphi)! - Give automatic retention enough bounded output space for multi-event reports and their source qualifications. Keep configured model ceilings and report exhausted output as degraded retention rather than accepting a partial extraction.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.15.1

## 0.15.0

### Minor Changes

- [#98](https://github.com/tenphi/akno/pull/98) [`5355d5f`](https://github.com/tenphi/akno/commit/5355d5f90a061425bf39420060d4b7325ff350c1) Thanks [@tenphi](https://github.com/tenphi)! - Populate declared folder timelines through the existing maintenance review workflow. The new
  `timeline_history` transformation extracts independently verified, actual day-dated events from authored
  knowledge notes and can transfer exact ancestor-ledger entries after semantic ownership assessment.
  Empty declarations initialize only when an approved change is applied. Plans preserve source citations,
  check current evidence and boundaries, share maintenance budgets, and support rollback, restart, and
  exact undo. Retained-memory projections and receipt membership remain unchanged.

### Patch Changes

- Updated dependencies [[`5355d5f`](https://github.com/tenphi/akno/commit/5355d5f90a061425bf39420060d4b7325ff350c1)]:
  - @tenphi/akno-protocol@0.15.0

## 0.14.0

### Minor Changes

- [#96](https://github.com/tenphi/akno/pull/96) [`2cb2349`](https://github.com/tenphi/akno/commit/2cb23495f212acb5bf4c1a6d45ae3a1af68aa7a6) Thanks [@tenphi](https://github.com/tenphi)! - Discover folder-owned timelines from existing `timeline.md` files. Remembered temporal items inherit their owning page's nearest timeline; event writes select that ledger and receipts identify it. Timeline queries and recent-history context default to the root chronology, with explicit selection and combined views. Add timeline discovery, unavailable-boundary reporting, and a read-only preview of legacy ledger entries that need placement review.

  Empty timeline declarations are valid boundaries. Initialize their Markdown structure on the first admitted event write, preserving read-only indexing, write policy, and exact undo.

### Patch Changes

- Updated dependencies [[`2cb2349`](https://github.com/tenphi/akno/commit/2cb23495f212acb5bf4c1a6d45ae3a1af68aa7a6)]:
  - @tenphi/akno-protocol@0.14.0

## 0.13.6

### Patch Changes

- [#93](https://github.com/tenphi/akno/pull/93) [`b970ebf`](https://github.com/tenphi/akno/commit/b970ebf3f810bbe1c46b9dfb50e7c40e0264c7e0) Thanks [@tenphi](https://github.com/tenphi)! - Keep explicitly authored timeline events in the event index when another ledger line contains qualified prose, and rebuild the projection after upgrade.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.13.6

## 0.13.5

### Patch Changes

- [#91](https://github.com/tenphi/akno/pull/91) [`c02b1db`](https://github.com/tenphi/akno/commit/c02b1db8e904b7466c391bd0e7dc078497811ecb) Thanks [@tenphi](https://github.com/tenphi)! - Consider more search results when choosing a writable home for retained memory, so source-heavy topics do not hide an eligible canonical page.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.13.5

## 0.13.4

### Patch Changes

- [#89](https://github.com/tenphi/akno/pull/89) [`881f67b`](https://github.com/tenphi/akno/commit/881f67b202d736da5147b14143d974c625f25be6) Thanks [@tenphi](https://github.com/tenphi)! - Recognize explicit confirmations and emails as reporting relations when validating nested source attribution in retained memory.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.13.4

## 0.13.3

### Patch Changes

- [#87](https://github.com/tenphi/akno/pull/87) [`8dff5de`](https://github.com/tenphi/akno/commit/8dff5de9e31ed3a36de6faa5f41c4f9ba58337bb) Thanks [@tenphi](https://github.com/tenphi)! - Verify retained event time against the same source supplied reference clock used during extraction. This prevents safe dated reports from being held because their timezone was absent from the report prose.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.13.3

## 0.13.2

### Patch Changes

- [#85](https://github.com/tenphi/akno/pull/85) [`6a5b906`](https://github.com/tenphi/akno/commit/6a5b90644f064169f45fb2a0653075971aff0605) Thanks [@tenphi](https://github.com/tenphi)! - Require separate, replayable evidence-scope assessment before admitting new observations and reflected principles, preserving exact bounded wording and explicit provenance through rebuilds.

- [#86](https://github.com/tenphi/akno/pull/86) [`8d98250`](https://github.com/tenphi/akno/commit/8d982501ea651171a84bcef77bc9563ea9a9eedd) Thanks [@tenphi](https://github.com/tenphi)! - Keep documents with duplicate attachment identifiers distinct during indexing, evaluate graph completeness against eligible facts, and migrate unlabeled retained payloads into source files safely.

- [#82](https://github.com/tenphi/akno/pull/82) [`5b36dea`](https://github.com/tenphi/akno/commit/5b36dea8dae3f454a3551124fa5ec8300c919b19) Thanks [@tenphi](https://github.com/tenphi)! - Restore reliable maintenance progress, co-located observation verification, and loaded deployment validation across repeated dream cycles.

- [#84](https://github.com/tenphi/akno/pull/84) [`398f1cf`](https://github.com/tenphi/akno/commit/398f1cf825bf72132a95b41d2036d5d4730df2cb) Thanks [@tenphi](https://github.com/tenphi)! - Add durable actor-scoped idempotency keys for write, move, forget, and folder mutations, including safe replay and explicit interrupted-write recovery.

- [#86](https://github.com/tenphi/akno/pull/86) [`8d98250`](https://github.com/tenphi/akno/commit/8d982501ea651171a84bcef77bc9563ea9a9eedd) Thanks [@tenphi](https://github.com/tenphi)! - Qualify retained facts for durable scope before placement, reject generic destinations, and preserve ambiguous ownership holds while allowing repeated events to add support only after identity is established.
- Updated dependencies [[`6a5b906`](https://github.com/tenphi/akno/commit/6a5b90644f064169f45fb2a0653075971aff0605), [`8d98250`](https://github.com/tenphi/akno/commit/8d982501ea651171a84bcef77bc9563ea9a9eedd), [`5b36dea`](https://github.com/tenphi/akno/commit/5b36dea8dae3f454a3551124fa5ec8300c919b19), [`398f1cf`](https://github.com/tenphi/akno/commit/398f1cf825bf72132a95b41d2036d5d4730df2cb), [`8d98250`](https://github.com/tenphi/akno/commit/8d982501ea651171a84bcef77bc9563ea9a9eedd)]:
  - @tenphi/akno-protocol@0.13.2

## 0.13.1

### Patch Changes

- [#73](https://github.com/tenphi/akno/pull/73) [`20cb951`](https://github.com/tenphi/akno/commit/20cb9515337e8d3a40a4fa45d5f04820f1cb14c1) Thanks [@tenphi](https://github.com/tenphi)! - Recognize bounded English and Russian queries about relayed reports, assistant speculation, unrealized benefits, fictional examples and competing hypotheses. Preserve clause boundaries so unrelated narrative words do not change factual queries into discourse inspection.

- [#73](https://github.com/tenphi/akno/pull/73) [`745a8c4`](https://github.com/tenphi/akno/commit/745a8c45bceb6c03da7d26c3de19a3fae5450760) Thanks [@tenphi](https://github.com/tenphi)! - Preserve ordinary Markdown qualification under indented and closed ATX headings, and correctly end scope
  at empty sibling headings. Reindexing upgrades existing derived classifications without editing source files.

  Use consistent evidence-view precedence for mixed English/Russian queries, so a planning topic cannot hide
  an explicit report, question, discussion, or history request in the other language. Explicit view and answer
  language settings remain authoritative. These deterministic corrections do not establish live-model quality
  or resolve the remaining language and discourse reliability limitations.

- [#73](https://github.com/tenphi/akno/pull/73) [`558954d`](https://github.com/tenphi/akno/commit/558954da1198b309e4c1cbfa0800636a43c6e649) Thanks [@tenphi](https://github.com/tenphi)! - Keep indented headings inside their Markdown list item, preserving enclosing qualifications and rebuilding stale projections. Narrow multilingual routing so device error messages, incidental assistant speculation, conditional rejection and document titles do not hide the requested evidence.

- [#73](https://github.com/tenphi/akno/pull/73) [`60db7e3`](https://github.com/tenphi/akno/commit/60db7e3a962d4e4d6a42f559f223ab0e9392807d) Thanks [@tenphi](https://github.com/tenphi)! - Route bounded Russian requests about rejected proposals, plans and options to history, excluding negated and conditional rejection while preserving clause boundaries and higher-priority report or discussion views.
- Updated dependencies []:
  - @tenphi/akno-protocol@0.13.1

## 0.13.0

### Minor Changes

- [#70](https://github.com/tenphi/akno/pull/70) [`41bd5b0`](https://github.com/tenphi/akno/commit/41bd5b085c676622fb7635f2fc95e76791c7ea5a) Thanks [@tenphi](https://github.com/tenphi)! - Add an opt-in English knowledge-language policy and independent English/Russian answer-language requests.
  Generated prose is checked against the selected language; exact evidence, existing identities and
  caller-provided text keep their original bytes. Provided retention requires an explicit language
  attestation when English knowledge is configured, and revision replay preserves its recorded policy and
  outcome. The default `knowledge_language: null` preserves previous language targeting only; Markdown
  qualification and the updated retention and answer verification also apply when it is unset.

  Qualify a bounded set of English/Russian Markdown reports, hypotheses, examples, questions and proposals
  before selecting excerpts. Preserve enclosing headings and deciding context, keep embedded nonfactual
  claims out of factual derivation and graph inference, and retain qualified inspection. Projection
  upgrades rebuild derived qualifications without editing source files; summaries and maintenance that
  could discard those qualifications are held.

  Check generated retention and answers against their original sources for attribution, action
  roles, polarity, uncertainty, fictional scope and source-relative time. Expose typed hold stages,
  availability failures and answer rejection counts. One structural extraction repair can precede semantic
  verification; a semantic rejection is final. The default answer-role output ceiling becomes 2,400 tokens
  to accommodate verification, while explicit caller and provider-role limits remain authoritative.
  Otherwise-valid relation-free generated reports with unfamiliar wording for personal epistemic limits
  go directly to the existing source verifier, which requires evidence from their own source and current
  text. They no longer undergo a forced report rewrite. Complete-record answers preserve the exact
  spelling of a non-generic source speaker already named in the selected readable record.
  Recognize the prescribed Russian source-clock sentence for day, week, month and year references while
  retaining the independent unknown-date and semantic checks.

  Add an opt-in, versioned language/discourse evaluation with independent source-based grading and separate
  retention, retrieval, useful-answer, safety and availability metrics. Deterministic CI verifies the
  contracts and source-byte preservation; live-model quality remains a separately measured property.

  This is a partial delivery of [#61](https://github.com/tenphi/akno/issues/61)/[#62](https://github.com/tenphi/akno/issues/62), whose reliability acceptance remains open. The frozen comparison
  recorded one unsupported retained set and nine erroneous answer outputs; semantic verification remains
  fallible. Its 1,024-token answer ceiling differs from the shipped 2,400-token default, so the published
  quality score does not validate that default profile. See the
  [evaluated scope](https://github.com/tenphi/akno/blob/main/docs/language-and-discourse.md#current-evaluated-scope)
  for the complete results and limitations.

### Patch Changes

- [#68](https://github.com/tenphi/akno/pull/68) [`1bc0b09`](https://github.com/tenphi/akno/commit/1bc0b09629251ba0cd8decc9d40516f3d3f81510) Thanks [@tenphi](https://github.com/tenphi)! - Give automatic-retention verification enough output budget for reasoning and its verdict. Retry Responses token exhaustion once within the configured role limit, include both attempts in usage, and reject incomplete responses even when their partial text parses.
- Updated dependencies [[`41bd5b0`](https://github.com/tenphi/akno/commit/41bd5b085c676622fb7635f2fc95e76791c7ea5a)]:
  - @tenphi/akno-protocol@0.13.0

## 0.12.0

### Minor Changes

- [#59](https://github.com/tenphi/akno/pull/59) [`c2ac2d1`](https://github.com/tenphi/akno/commit/c2ac2d1988d9f6e8ccaa956e89624015110f47aa) Thanks [@tenphi](https://github.com/tenphi)! - Keep managed facts inside the correct page and folder scope, hold oscillating or page-vacating moves, report
  empty knowledge-page shells, and catch up one missed nightly maintenance window when the user service loads.

### Patch Changes

- Updated dependencies [[`c2ac2d1`](https://github.com/tenphi/akno/commit/c2ac2d1988d9f6e8ccaa956e89624015110f47aa)]:
  - @tenphi/akno-protocol@0.12.0

## 0.11.0

### Minor Changes

- [#57](https://github.com/tenphi/akno/pull/57) [`3016c02`](https://github.com/tenphi/akno/commit/3016c0276aa848e7506d93da0a54206c38fa3860) Thanks [@tenphi](https://github.com/tenphi)! - Qualify automatic retention destinations by canonical page ownership instead of treating semantic similarity
  as write authority. Routing now searches across admitted folders, excludes incompatible period buckets using
  typed time or an unambiguous explicit date, resolves unambiguous supplied subjects, detects exact managed
  duplicates across pages, and immediately rebuilds retained-memory projections after keyed writes. Date-prefixed
  named events remain eligible for their related preparation and follow-up memory.

  Managed-item curation now audits reports, plans, questions, and other non-factual retained memories through the
  managed-memory projection. Configured fallback pages are treated as temporary queues whose items must move to
  one unambiguous existing canonical page or remain held. Canonical subject strength prevents page oscillation and
  can require a unique narrower owner when an item sits on a broad profile. `forget --memory` removes any exact
  sealed managed item, including one without a derived fact id. A managed-item move also removes a unique source
  heading when the moved block was the section's only content, preventing orphan headings without touching
  authored sections.

### Patch Changes

- Updated dependencies [[`3016c02`](https://github.com/tenphi/akno/commit/3016c0276aa848e7506d93da0a54206c38fa3860)]:
  - @tenphi/akno-protocol@0.11.0

## 0.10.1

### Patch Changes

- [#54](https://github.com/tenphi/akno/pull/54) [`1e84050`](https://github.com/tenphi/akno/commit/1e84050cb50bf90326fd755aab92efd56fb4e7dc) Thanks [@tenphi](https://github.com/tenphi)! - Bind auto-recall pronouns, possessives, and omitted-subject question fragments to one identity from bounded
  recent conversation. Ambiguous or unresolved references now abstain with a typed resolution receipt, and model
  qualification cannot substitute a different conversational subject.
- Updated dependencies [[`1e84050`](https://github.com/tenphi/akno/commit/1e84050cb50bf90326fd755aab92efd56fb4e7dc)]:
  - @tenphi/akno-protocol@0.10.1

## 0.10.0

### Minor Changes

- [#51](https://github.com/tenphi/akno/pull/51) [`494fdb0`](https://github.com/tenphi/akno/commit/494fdb069f623ae29f1fb88b9aacf08eec1fc8bb) Thanks [@tenphi](https://github.com/tenphi)! - Quarantine deterministic Markdown conflicts before indexing. Complete merge blocks, owner-configured
  sync-conflict paths, and duplicate stable page ids remain outside recall, derivation, graph, maintenance, and
  automatic writes until file repair clears the typed conflict state.

### Patch Changes

- Updated dependencies [[`494fdb0`](https://github.com/tenphi/akno/commit/494fdb069f623ae29f1fb88b9aacf08eec1fc8bb)]:
  - @tenphi/akno-protocol@0.10.0

## 0.9.0

### Minor Changes

- [#49](https://github.com/tenphi/akno/pull/49) [`4425945`](https://github.com/tenphi/akno/commit/44259453e8fde2967baee21da150ef39f58b9ec4) Thanks [@tenphi](https://github.com/tenphi)! - Complete source-native retention: retain from indexed source pages and documents, optionally archive inline
  sources atomically, replace exact earlier support in corrected revisions, and prune inactive private evidence
  after its dependency-aware grace. `remember` now writes through the shared retention engine while preserving
  its public compatibility response.

### Patch Changes

- Updated dependencies [[`4425945`](https://github.com/tenphi/akno/commit/44259453e8fde2967baee21da150ef39f58b9ec4)]:
  - @tenphi/akno-protocol@0.9.0

## 0.8.0

### Minor Changes

- [#47](https://github.com/tenphi/akno/pull/47) [`d89df8c`](https://github.com/tenphi/akno/commit/d89df8c5934a056f18ae5824608dd8a953b7e07a) Thanks [@tenphi](https://github.com/tenphi)! - Add intent-aware retained-memory retrieval across recall, grounded answers, automatic context, and the evidence
  graph. Factual, historical, planning, report, question, and discussion views now qualify isolated managed
  memory before candidate budgeting, preserve contextual noncanonical matches without promoting them to facts,
  and expose evidence-bound typed memory relations through the graph.

  Keep every model request on its configured provider origin with explicit bounded redirect handling. Same-origin
  307/308 redirects preserve POST bodies; cross-origin, method-rewriting, malformed, credential-bearing, looping,
  and excessive redirects fail safely, while retries and API compatibility never fall through to another
  provider.

### Patch Changes

- Updated dependencies [[`d89df8c`](https://github.com/tenphi/akno/commit/d89df8c5934a056f18ae5824608dd8a953b7e07a)]:
  - @tenphi/akno-protocol@0.8.0

## 0.7.0

### Minor Changes

- [#44](https://github.com/tenphi/akno/pull/44) [`51529b4`](https://github.com/tenphi/akno/commit/51529b472bac914ecfde4b1fa15dd5fc01ce3d90) Thanks [@tenphi](https://github.com/tenphi)! - Co-locate evidence-backed level-two observations on exact-subject pages with independent proof lineage,
  planned lifecycle transitions, level-aware recall, leaf-expanded answer citations, graph projection, indexed
  reflection, and an explicit reversible migration for legacy detached observation lines.

### Patch Changes

- Updated dependencies [[`51529b4`](https://github.com/tenphi/akno/commit/51529b472bac914ecfde4b1fa15dd5fc01ce3d90)]:
  - @tenphi/akno-protocol@0.7.0

## 0.6.0

### Minor Changes

- [#42](https://github.com/tenphi/akno/pull/42) [`0c09ba7`](https://github.com/tenphi/akno/commit/0c09ba7ff4cc6e6591c3908a60a5949dab4799e8) Thanks [@tenphi](https://github.com/tenphi)! - Add one clock-relative timeline across authored events, retained states, plans and deadlines, and document date evidence. Timeline reads now support explicit clocks, temporal and actionability filters, bounded recurrence, and grouped counts; recall, answers, and automatic context preserve temporal eligibility instead of treating planned or expired memory as current fact. The wire protocol advances to version 2 because timeline adds a retained-memory result variant and required clock metadata.

### Patch Changes

- Updated dependencies [[`0c09ba7`](https://github.com/tenphi/akno/commit/0c09ba7ff4cc6e6591c3908a60a5949dab4799e8)]:
  - @tenphi/akno-protocol@0.6.0

## 0.5.0

### Minor Changes

- [#41](https://github.com/tenphi/akno/pull/41) [`40bea09`](https://github.com/tenphi/akno/commit/40bea091395336c96d9beceacc0b4c0cf1006081) Thanks [@tenphi](https://github.com/tenphi)! - Add replay-safe automatic retention for coherent text and structured source items, with independent semantic
  verification, automatic admitted placement, typed holds and model receipts, and retrieval qualification that
  keeps noncanonical memory searchable without using it as ordinary factual answer evidence.

### Patch Changes

- Updated dependencies [[`40bea09`](https://github.com/tenphi/akno/commit/40bea091395336c96d9beceacc0b4c0cf1006081)]:
  - @tenphi/akno-protocol@0.5.0

## 0.4.0

### Minor Changes

- [#32](https://github.com/tenphi/akno/pull/32) [`6cc1c8a`](https://github.com/tenphi/akno/commit/6cc1c8ac3ee8ef858539b6b316a86d74717481bc) Thanks [@alex-arzner-pro](https://github.com/alex-arzner-pro)! - Add Linux document extraction through Poppler, Tesseract, and LibreOffice with explicit provenance and actionable degradation when native tools are unavailable.

- [#32](https://github.com/tenphi/akno/pull/32) [`6cc1c8a`](https://github.com/tenphi/akno/commit/6cc1c8ac3ee8ef858539b6b316a86d74717481bc) Thanks [@alex-arzner-pro](https://github.com/alex-arzner-pro)! - Add the Linux runtime foundation with XDG config, state, and socket defaults while preserving macOS paths and explicit overrides.

### Patch Changes

- Updated dependencies [[`6cc1c8a`](https://github.com/tenphi/akno/commit/6cc1c8ac3ee8ef858539b6b316a86d74717481bc), [`6cc1c8a`](https://github.com/tenphi/akno/commit/6cc1c8ac3ee8ef858539b6b316a86d74717481bc)]:
  - @tenphi/akno-protocol@0.4.0

## 0.3.0

### Minor Changes

- [#25](https://github.com/tenphi/akno/pull/25) [`0fdccd3`](https://github.com/tenphi/akno/commit/0fdccd3b52f9c216498486d48eac98bda83b6f75) Thanks [@tenphi](https://github.com/tenphi)! - Make rebuild, undo, generated frontmatter, URL ingestion, MCP forwarding, and HTTP access fail closed at their data and authority boundaries. Rebuild now preserves durable workflow state; undo refuses stale files atomically; URL ingest blocks private destinations and DNS rebinding; MCP keeps the service allowlist; and HTTP uses read-only loopback defaults plus server-owned bearer identities.

### Patch Changes

- Updated dependencies [[`0fdccd3`](https://github.com/tenphi/akno/commit/0fdccd3b52f9c216498486d48eac98bda83b6f75)]:
  - @tenphi/akno-protocol@0.3.0

## 0.2.0

### Minor Changes

- [#21](https://github.com/tenphi/akno/pull/21) [`7095fdc`](https://github.com/tenphi/akno/commit/7095fdc9e0edcdc04b0045e9986c4abbe593bfc9) Thanks [@tenphi](https://github.com/tenphi)! - Add replay-safe provided-exact retention and source-scoped retraction with typed v2 memory markers, deterministic noncanonical fact exclusion, reversible user-forget support, and an explicit dry-runnable and undoable brain migration for legacy managed items.

### Patch Changes

- Updated dependencies [[`7095fdc`](https://github.com/tenphi/akno/commit/7095fdc9e0edcdc04b0045e9986c4abbe593bfc9)]:
  - @tenphi/akno-protocol@0.2.0

## 0.1.1

### Patch Changes

- [#2](https://github.com/tenphi/akno/pull/2) [`e9a89d6`](https://github.com/tenphi/akno/commit/e9a89d640412e7c30f17f575c1bf7eac7f306fd4) Thanks [@tenphi](https://github.com/tenphi)! - Keep resumed dream plans scoped to the current run when verifying changes and writing audit receipts. Earlier
  applied items remain visible as plan history without being re-certified or reported as new work.
- Updated dependencies [[`e9a89d6`](https://github.com/tenphi/akno/commit/e9a89d640412e7c30f17f575c1bf7eac7f306fd4)]:
  - @tenphi/akno-protocol@0.1.1

## 0.1.0

### Minor Changes

- [`7cbbb05`](https://github.com/tenphi/akno/commit/7cbbb05a18dbcb623b5fd32f122f386ea7e9c36b) Thanks [@tenphi](https://github.com/tenphi)! - Initial public release of Akno: an inspectable, autonomous memory layer for agents over a Markdown knowledge
  base.

### Patch Changes

- Updated dependencies [[`7cbbb05`](https://github.com/tenphi/akno/commit/7cbbb05a18dbcb623b5fd32f122f386ea7e9c36b)]:
  - @tenphi/akno-protocol@0.1.0
