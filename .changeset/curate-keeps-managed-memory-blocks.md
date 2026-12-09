---
'@tenphi/akno-core': patch
---

Stop curate from damaging retained memory. Hygiene and synthesis rewrites were checked only for keeping each `<!-- akno:item -->` marker id, so a rewrite could drop the payload's visible status label (such as `**Reported by the user:**`), reword the retained text, or put a blank line between marker and payload, and still be applied. Each damaged item then left answers, and every `recall` and `graph` result reported `partial_memory_index`, which stops an agent from saying something is not recorded. A rewrite may still move a marker and its payload line, but must keep both byte for byte and adjacent, or it is rejected before verification. `doctor` now warns, with counts only, when retained memory items have no valid payload line, when a memory id is on more than one page, or when the projection is out of step with the index. Before, it reported a healthy service while every recall was degraded.
