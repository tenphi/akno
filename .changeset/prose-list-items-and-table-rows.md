---
'@tenphi/akno-core': patch
---

Qualify each Markdown list item and table row on its own. A hedge, plan or report wording in one entry no longer spreads to its siblings, and a long ledger or table no longer exceeds the discourse frame and reports `prose_discourse_unresolved` for every line. An empty sibling list item is no longer read as a setext heading underline. Headings, lead-in paragraphs and table headers still qualify the entries beneath them. The prose projection version changes, so the next index pass requalifies existing pages without rewriting them.
