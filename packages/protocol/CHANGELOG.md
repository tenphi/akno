# @tenphi/akno-protocol

## 0.22.3

## 0.22.2

## 0.22.1

## 0.22.0

### Minor Changes

- [#258](https://github.com/tenphi/akno/pull/258) [`fe9a92c`](https://github.com/tenphi/akno/commit/fe9a92c9fc28bba957a31ff46199b2e85805c917) Thanks [@tenphi](https://github.com/tenphi)! - Add `maintenance.retain.stop_words`: names and terms never to retain. Extraction is told to skip them, and any candidate that still names one in its text, subject, destination, support or speaker, along with anything that depends on it, is held as `stop_word` before verification. Applies to extracted and supplied candidates, `remember`, and folder timeline curation.

## 0.21.0

### Minor Changes

- [#251](https://github.com/tenphi/akno/pull/251) [`b3412ce`](https://github.com/tenphi/akno/commit/b3412ce43c23bd894606dcece490195660ec5143) Thanks [@tenphi](https://github.com/tenphi)! - Add ChatGPT subscription access for the generative roles. A provider with `auth: "chatgpt"` bills the ChatGPT plan Codex is signed in to on this machine instead of an API key. It reads the login from `$CODEX_HOME/auth.json` on every call and never refreshes it, and it sends streamed, stateless Responses calls to the Codex backend. Embeddings and a Decisions or endpoint reranker still need an API-key provider: pointed at the subscription, those roles resolve as unavailable with the fix in the reason. API keys remain the default.

  `fallback` on a subscription provider names an API-key provider that serves a call the subscription cannot: no usable login, a refusal, a usage limit, an outage or a timeout. Every result whose op needed such a call carries a `model_fallback` entry in a new optional `warnings` field, beside an unchanged `status`. The CLI prints it, the service logs fallbacks from background work, and `akno doctor` shows a warning on roles that are falling back. The protocol version is unchanged: the field is optional.

## 0.20.0

### Minor Changes

- [`d0b3232`](https://github.com/tenphi/akno/commit/d0b323227662e32289e913d85ad5cfe23317eee5) Thanks [@tenphi](https://github.com/tenphi)! - Add opt-in fact retrieval. `recall.facts` makes derived facts searchable by full text and claim embedding and shows the lines whose facts matched first on each card, without changing which cards return or their order. `recall({ format: "facts" })` returns a ranked fact list with `slug:line` locators, evidence lines for sources without facts, and a compact `text` rendering. The CLI exposes both as `akno recall --format facts` and `--facts` / `--no-facts`. `index.fact_extraction: "complete"` derives one fact per checkable line. `recall.fact_ranking` and `recall.line_targeting` are measured alternatives, off by default.

  Schema 50 adds a fact search index and fact vectors on upgrade. Every new setting is off by default and the wire protocol is unchanged.

## 0.19.5

## 0.19.4

## 0.19.3

### Patch Changes

- [#241](https://github.com/tenphi/akno/pull/241) [`98891f1`](https://github.com/tenphi/akno/commit/98891f13105654d0442033d9105e265ecdde1fd6) Thanks [@tenphi](https://github.com/tenphi)! - Give an automatically retained candidate that the verifier refused only for its wording one chance to be corrected. The rewrite sees the verifier's comparison, mismatches and context audit and the candidate's exact frame; it may change only the readable text, never labels, spans, time, relations or destination, and it may name only what that frame names. The revised text passes the cleaner and a fresh verification bound to the original proposition, and any refusal keeps the first hold. Typed-label disagreements, durability or scope refusals and malformed or unavailable verification are never revised. Receipts report each attempt under `feedback_revision` and its calls under `model_usage.revision` and `model_usage.reverification`. Set `maintenance.retain.verification_revision` to `false` to keep every first refusal final.

## 0.19.2

## 0.19.1

## 0.19.0

### Minor Changes

- [#235](https://github.com/tenphi/akno/pull/235) [`3d6e2e2`](https://github.com/tenphi/akno/commit/3d6e2e2c1b0b8f4e53804c3e90d43ea20ae3c6b6) Thanks [@tenphi](https://github.com/tenphi)! - Use OpenAI Decisions API by default in the OpenAI Luna setup for faster reranking without output generation. Add explicit Decisions probability qualification and complete-batch validation; preserve native endpoint and base-model LLM modes. Failed or invalid requests retain candidates with visible degradation.

  Recall qualification now has a Decisions variant, so the wire protocol advances to 5. Upgrade the client and server together and restart long-running hosts.

## 0.18.16

## 0.18.15

## 0.18.14

## 0.18.13

## 0.18.12

### Patch Changes

- [#220](https://github.com/tenphi/akno/pull/220) [`fe56012`](https://github.com/tenphi/akno/commit/fe56012f0f3f886c463176123edceca49954fb22) Thanks [@tenphi](https://github.com/tenphi)! - Expose bounded, content-safe automatic retention verifier diagnostics with distinct transport, JSON, verdict-set and grounded audit failure codes. Preserve per-batch usage and request counts, distinguish elapsed verification time from summed call latency, and keep semantic refusal, source atomicity and replay behavior unchanged. Historical receipts remain readable; targeted partial-receipt recovery remains explicitly unsupported.

## 0.18.11

## 0.18.10

## 0.18.9

### Patch Changes

- [#209](https://github.com/tenphi/akno/pull/209) [`eb266c0`](https://github.com/tenphi/akno/commit/eb266c0afa2e60b912dc805a6c354e0c6e569cef) Thanks [@tenphi](https://github.com/tenphi)! - Allow explicit, replay-safe retries of automatic extraction transport failures that produced no candidates or writes. Add an optional retention-only model deadline and generation output allowance for large reports and repairs, plus opt-in parallel independent verifier batches, and avoid repeated page scans when building the complete folder taxonomy. Admission, verification, evidence, model settings and destination order are unchanged.

## 0.18.8

### Patch Changes

- [#206](https://github.com/tenphi/akno/pull/206) [`df57dcb`](https://github.com/tenphi/akno/commit/df57dcb6945f65ea5cca5a36b99a795615a5cf12) Thanks [@tenphi](https://github.com/tenphi)! - Preserve independently verified answer blocks when another block's audit is unavailable, reporting partial coverage and unavailable block counts separately from semantic rejection. Keep population readings literal and private verdict wording concise under existing model budgets.

## 0.18.7

## 0.18.6

## 0.18.5

## 0.18.4

### Patch Changes

- [#195](https://github.com/tenphi/akno/pull/195) [`a1a1428`](https://github.com/tenphi/akno/commit/a1a1428148933a34c76beb632fd1f4c301a29610) Thanks [@tenphi](https://github.com/tenphi)! - Bind each new reflected principle to its exact observation markers and payloads. Changed or missing leaf support makes only the affected conclusion historical and ineligible as current factual evidence, even when it has no indexed fact row. Read and explicit pins preserve qualified history; current recall, automatic context, and answers respect the dependency boundary. Qualification survives unchanged indexing and rebuild without rewriting knowledge-base files.

  Older generated principles without exact lineage remain inspectable history. A freshly assessed reflection can append a supported replacement. Whole-page summaries cannot bypass conclusion eligibility, and derived reflection payloads are excluded from level-one fact mining.

## 0.18.3

## 0.18.2

## 0.18.1

### Patch Changes

- [#188](https://github.com/tenphi/akno/pull/188) [`a468f9f`](https://github.com/tenphi/akno/commit/a468f9fa37a0d3f589924663d66add9c08442f4b) Thanks [@tenphi](https://github.com/tenphi)! - Verify deciding relationships against earlier correlated retained assertions, including when the original source was never admitted. Keep displaced copies historical, preserve unchanged independent facts, and persist typed uncertainty when the relationship cannot be established. Allow verified partial answers from independent evidence while a related correction remains pending.

## 0.18.0

## 0.17.2

### Patch Changes

- [#182](https://github.com/tenphi/akno/pull/182) [`86b0597`](https://github.com/tenphi/akno/commit/86b0597ce059d42331e3e387faf0b283af9df499) Thanks [@tenphi](https://github.com/tenphi)! - Keep validated withdrawal intent when a compound correction is held. Preserve earlier Markdown and support, but qualify prior correlated records as pending correction and hold current answers until the correction or retraction is admitted. Older copies remain historical after admission, unchanged replacement-supported facts remain usable, and restricted leaves cannot ground derived observations. The restriction survives replay, restart, rebuild and undo without accepting the held replacement.

## 0.17.1

## 0.17.0

## 0.16.8

### Patch Changes

- [#165](https://github.com/tenphi/akno/pull/165) [`835f7b7`](https://github.com/tenphi/akno/commit/835f7b763d7202eca52a40aaf5137c6fc53ae3a8) Thanks [@tenphi](https://github.com/tenphi)! - Reconcile retained folder timeline assertions with independently verified same-event and explicit update links. Preserve speakers, date alternatives, source support and original lifecycle; expose the links consistently in ledger Markdown and timeline queries. Preserve successful source caches across unrelated folder-policy changes, migrate exact legacy cache keys without extraction, cache unchanged relationship decisions and refuse stale evidence, unsupported updates and edits beyond owned relationship markers.

## 0.16.7

## 0.16.6

## 0.16.5

## 0.16.4

## 0.16.3

## 0.16.2

## 0.16.1

## 0.16.0

### Minor Changes

- [#147](https://github.com/tenphi/akno/pull/147) [`aa1a1ed`](https://github.com/tenphi/akno/commit/aa1a1ed5f708947308c5a1b2b0912d79918a7b31) Thanks [@tenphi](https://github.com/tenphi)! - Curate source-backed temporal assertions into declared timelines through verified retention and a ledger-owned memory companion. Keep source bytes and attribution intact, consolidate equivalent assertions without proof inflation, preserve conflicting dates, and track durable source progress so unchanged completed files skip extraction while unfinished work continues.

## 0.15.18

## 0.15.17

## 0.15.16

## 0.15.15

## 0.15.14

### Patch Changes

- [#135](https://github.com/tenphi/akno/pull/135) [`4b9e901`](https://github.com/tenphi/akno/commit/4b9e901aba6deb29329692d8686731cc438a410f) Thanks [@tenphi](https://github.com/tenphi)! - Keep standalone events and source-backed retained references in one chronological timeline ledger. Explicit, journalled reconciliation moves older retained blocks into the dated list and can target a single timeline.

## 0.15.13

### Patch Changes

- [#133](https://github.com/tenphi/akno/pull/133) [`c3d2911`](https://github.com/tenphi/akno/commit/c3d29113faef5428cccf5cd018765e4b7e4d8425) Thanks [@tenphi](https://github.com/tenphi)! - Render retained timeline references in the same date-and-separator style as authored events, with readable clocks and compact qualifications. Explicit reconciliation upgrades existing managed rows without changing authored content.

## 0.15.12

### Patch Changes

- [#131](https://github.com/tenphi/akno/pull/131) [`1fee445`](https://github.com/tenphi/akno/commit/1fee44599c60ccc23213001d560b4e9d934128af) Thanks [@tenphi](https://github.com/tenphi)! - Reconcile valid paragraph-form managed memories into timeline ledgers, matching the existing memory projection rules.

## 0.15.11

### Patch Changes

- [#128](https://github.com/tenphi/akno/pull/128) [`fb485c2`](https://github.com/tenphi/akno/commit/fb485c2975eb0b6ce3dd4deff40f98660b49114c) Thanks [@tenphi](https://github.com/tenphi)! - Materialize retained dated memories as source-linked references in their declared timeline ledgers. Keep references aligned through retention, retraction, forgetting, moves, and undo, and provide an explicit preview/apply reconciliation for existing memories.

## 0.15.10

## 0.15.9

## 0.15.8

## 0.15.7

## 0.15.6

## 0.15.5

## 0.15.4

## 0.15.3

## 0.15.2

## 0.15.1

## 0.15.0

### Minor Changes

- [#98](https://github.com/tenphi/akno/pull/98) [`5355d5f`](https://github.com/tenphi/akno/commit/5355d5f90a061425bf39420060d4b7325ff350c1) Thanks [@tenphi](https://github.com/tenphi)! - Populate declared folder timelines through the existing maintenance review workflow. The new
  `timeline_history` transformation extracts independently verified, actual day-dated events from authored
  knowledge notes and can transfer exact ancestor-ledger entries after semantic ownership assessment.
  Empty declarations initialize only when an approved change is applied. Plans preserve source citations,
  check current evidence and boundaries, share maintenance budgets, and support rollback, restart, and
  exact undo. Retained-memory projections and receipt membership remain unchanged.

## 0.14.0

### Minor Changes

- [#96](https://github.com/tenphi/akno/pull/96) [`2cb2349`](https://github.com/tenphi/akno/commit/2cb23495f212acb5bf4c1a6d45ae3a1af68aa7a6) Thanks [@tenphi](https://github.com/tenphi)! - Discover folder-owned timelines from existing `timeline.md` files. Remembered temporal items inherit their owning page's nearest timeline; event writes select that ledger and receipts identify it. Timeline queries and recent-history context default to the root chronology, with explicit selection and combined views. Add timeline discovery, unavailable-boundary reporting, and a read-only preview of legacy ledger entries that need placement review.

  Empty timeline declarations are valid boundaries. Initialize their Markdown structure on the first admitted event write, preserving read-only indexing, write policy, and exact undo.

## 0.13.6

## 0.13.5

## 0.13.4

## 0.13.3

## 0.13.2

### Patch Changes

- [#85](https://github.com/tenphi/akno/pull/85) [`6a5b906`](https://github.com/tenphi/akno/commit/6a5b90644f064169f45fb2a0653075971aff0605) Thanks [@tenphi](https://github.com/tenphi)! - Require separate, replayable evidence-scope assessment before admitting new observations and reflected principles, preserving exact bounded wording and explicit provenance through rebuilds.

- [#86](https://github.com/tenphi/akno/pull/86) [`8d98250`](https://github.com/tenphi/akno/commit/8d982501ea651171a84bcef77bc9563ea9a9eedd) Thanks [@tenphi](https://github.com/tenphi)! - Keep documents with duplicate attachment identifiers distinct during indexing, evaluate graph completeness against eligible facts, and migrate unlabeled retained payloads into source files safely.

- [#82](https://github.com/tenphi/akno/pull/82) [`5b36dea`](https://github.com/tenphi/akno/commit/5b36dea8dae3f454a3551124fa5ec8300c919b19) Thanks [@tenphi](https://github.com/tenphi)! - Restore reliable maintenance progress, co-located observation verification, and loaded deployment validation across repeated dream cycles.

- [#84](https://github.com/tenphi/akno/pull/84) [`398f1cf`](https://github.com/tenphi/akno/commit/398f1cf825bf72132a95b41d2036d5d4730df2cb) Thanks [@tenphi](https://github.com/tenphi)! - Add durable actor-scoped idempotency keys for write, move, forget, and folder mutations, including safe replay and explicit interrupted-write recovery.

- [#86](https://github.com/tenphi/akno/pull/86) [`8d98250`](https://github.com/tenphi/akno/commit/8d982501ea651171a84bcef77bc9563ea9a9eedd) Thanks [@tenphi](https://github.com/tenphi)! - Qualify retained facts for durable scope before placement, reject generic destinations, and preserve ambiguous ownership holds while allowing repeated events to add support only after identity is established.

## 0.13.1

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

## 0.12.0

### Minor Changes

- [#59](https://github.com/tenphi/akno/pull/59) [`c2ac2d1`](https://github.com/tenphi/akno/commit/c2ac2d1988d9f6e8ccaa956e89624015110f47aa) Thanks [@tenphi](https://github.com/tenphi)! - Keep managed facts inside the correct page and folder scope, hold oscillating or page-vacating moves, report
  empty knowledge-page shells, and catch up one missed nightly maintenance window when the user service loads.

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

## 0.10.1

### Patch Changes

- [#54](https://github.com/tenphi/akno/pull/54) [`1e84050`](https://github.com/tenphi/akno/commit/1e84050cb50bf90326fd755aab92efd56fb4e7dc) Thanks [@tenphi](https://github.com/tenphi)! - Bind auto-recall pronouns, possessives, and omitted-subject question fragments to one identity from bounded
  recent conversation. Ambiguous or unresolved references now abstain with a typed resolution receipt, and model
  qualification cannot substitute a different conversational subject.

## 0.10.0

### Minor Changes

- [#51](https://github.com/tenphi/akno/pull/51) [`494fdb0`](https://github.com/tenphi/akno/commit/494fdb069f623ae29f1fb88b9aacf08eec1fc8bb) Thanks [@tenphi](https://github.com/tenphi)! - Quarantine deterministic Markdown conflicts before indexing. Complete merge blocks, owner-configured
  sync-conflict paths, and duplicate stable page ids remain outside recall, derivation, graph, maintenance, and
  automatic writes until file repair clears the typed conflict state.

## 0.9.0

### Minor Changes

- [#49](https://github.com/tenphi/akno/pull/49) [`4425945`](https://github.com/tenphi/akno/commit/44259453e8fde2967baee21da150ef39f58b9ec4) Thanks [@tenphi](https://github.com/tenphi)! - Complete source-native retention: retain from indexed source pages and documents, optionally archive inline
  sources atomically, replace exact earlier support in corrected revisions, and prune inactive private evidence
  after its dependency-aware grace. `remember` now writes through the shared retention engine while preserving
  its public compatibility response.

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

## 0.7.0

### Minor Changes

- [#44](https://github.com/tenphi/akno/pull/44) [`51529b4`](https://github.com/tenphi/akno/commit/51529b472bac914ecfde4b1fa15dd5fc01ce3d90) Thanks [@tenphi](https://github.com/tenphi)! - Co-locate evidence-backed level-two observations on exact-subject pages with independent proof lineage,
  planned lifecycle transitions, level-aware recall, leaf-expanded answer citations, graph projection, indexed
  reflection, and an explicit reversible migration for legacy detached observation lines.

## 0.6.0

### Minor Changes

- [#42](https://github.com/tenphi/akno/pull/42) [`0c09ba7`](https://github.com/tenphi/akno/commit/0c09ba7ff4cc6e6591c3908a60a5949dab4799e8) Thanks [@tenphi](https://github.com/tenphi)! - Add one clock-relative timeline across authored events, retained states, plans and deadlines, and document date evidence. Timeline reads now support explicit clocks, temporal and actionability filters, bounded recurrence, and grouped counts; recall, answers, and automatic context preserve temporal eligibility instead of treating planned or expired memory as current fact. The wire protocol advances to version 2 because timeline adds a retained-memory result variant and required clock metadata.

## 0.5.0

### Minor Changes

- [#41](https://github.com/tenphi/akno/pull/41) [`40bea09`](https://github.com/tenphi/akno/commit/40bea091395336c96d9beceacc0b4c0cf1006081) Thanks [@tenphi](https://github.com/tenphi)! - Add replay-safe automatic retention for coherent text and structured source items, with independent semantic
  verification, automatic admitted placement, typed holds and model receipts, and retrieval qualification that
  keeps noncanonical memory searchable without using it as ordinary factual answer evidence.

## 0.4.0

### Minor Changes

- [#32](https://github.com/tenphi/akno/pull/32) [`6cc1c8a`](https://github.com/tenphi/akno/commit/6cc1c8ac3ee8ef858539b6b316a86d74717481bc) Thanks [@alex-arzner-pro](https://github.com/alex-arzner-pro)! - Add Linux document extraction through Poppler, Tesseract, and LibreOffice with explicit provenance and actionable degradation when native tools are unavailable.

- [#32](https://github.com/tenphi/akno/pull/32) [`6cc1c8a`](https://github.com/tenphi/akno/commit/6cc1c8ac3ee8ef858539b6b316a86d74717481bc) Thanks [@alex-arzner-pro](https://github.com/alex-arzner-pro)! - Add the Linux runtime foundation with XDG config, state, and socket defaults while preserving macOS paths and explicit overrides.

## 0.3.0

### Minor Changes

- [#25](https://github.com/tenphi/akno/pull/25) [`0fdccd3`](https://github.com/tenphi/akno/commit/0fdccd3b52f9c216498486d48eac98bda83b6f75) Thanks [@tenphi](https://github.com/tenphi)! - Make rebuild, undo, generated frontmatter, URL ingestion, MCP forwarding, and HTTP access fail closed at their data and authority boundaries. Rebuild now preserves durable workflow state; undo refuses stale files atomically; URL ingest blocks private destinations and DNS rebinding; MCP keeps the service allowlist; and HTTP uses read-only loopback defaults plus server-owned bearer identities.

## 0.2.0

### Minor Changes

- [#21](https://github.com/tenphi/akno/pull/21) [`7095fdc`](https://github.com/tenphi/akno/commit/7095fdc9e0edcdc04b0045e9986c4abbe593bfc9) Thanks [@tenphi](https://github.com/tenphi)! - Add replay-safe provided-exact retention and source-scoped retraction with typed v2 memory markers, deterministic noncanonical fact exclusion, reversible user-forget support, and an explicit dry-runnable and undoable brain migration for legacy managed items.

## 0.1.1

### Patch Changes

- [#2](https://github.com/tenphi/akno/pull/2) [`e9a89d6`](https://github.com/tenphi/akno/commit/e9a89d640412e7c30f17f575c1bf7eac7f306fd4) Thanks [@tenphi](https://github.com/tenphi)! - Keep resumed dream plans scoped to the current run when verifying changes and writing audit receipts. Earlier
  applied items remain visible as plan history without being re-certified or reported as new work.

## 0.1.0

### Minor Changes

- [`7cbbb05`](https://github.com/tenphi/akno/commit/7cbbb05a18dbcb623b5fd32f122f386ea7e9c36b) Thanks [@tenphi](https://github.com/tenphi)! - Initial public release of Akno: an inspectable, autonomous memory layer for agents over a Markdown knowledge
  base.
