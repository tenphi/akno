import { languageVerdictFixture } from './language-verdict.ts';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  open,
  type Akno,
  type MaintenanceMode,
  type MaintenancePolicy,
  type MaintenanceProfile,
  type MaintenanceTransform,
} from '../src/index.ts';
import { linkIssuesForTesting } from '../src/maintenance/curate.ts';

let root: string;
let stateDir: string;
let mem: Akno;
let server: {
  url: string;
  close: () => Promise<void>;
  calls: () => number;
  curatorCalls: () => number;
  revisionCalls: () => number;
  curatorRevision: (value: 'off' | 'once' | 'always' | 'wrong-language') => void;
  loseMarker: (value: boolean) => void;
  changeNumber: (value: boolean) => void;
  echoDraft: (value: boolean) => void;
  exactDraft: (value: boolean) => void;
  synthesisDraft: (value: boolean) => void;
  crossPageDraft: (value: boolean) => void;
  cosmeticDraft: (value: boolean) => void;
  qualifiedDraft: (value: string) => void;
  hygieneDraft: (value: string | null) => void;
  qualifiedDraftSequence: (values: string[]) => void;
  refuseVerification: (value: boolean) => void;
  refuseVerificationOnce: () => void;
  invalidVerification: (value: boolean) => void;
  verificationUnavailable: (value: boolean) => void;
  splitDraft: (value: boolean) => void;
  splitSiblingDraft: (value: boolean) => void;
  extractDraft: (value: boolean) => void;
  mergeDraft: (value: boolean) => void;
  lossyMergeDraft: (value: boolean) => void;
  semanticMergeOutcome: (value: 'same_subject' | 'keep_separate') => void;
  semanticMergeCalls: () => number;
  embeddingCalls: () => number;
  embeddingFailure: (value: boolean) => void;
  invalidDerivation: (value: boolean) => void;
  invalidExtractionHeading: (value: boolean) => void;
  invalidExtractionTarget: (value: boolean) => void;
  userMessages: () => string[];
};

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'akno-curate-kb-'));
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akno-curate-state-'));
  server = await startStub();
  fs.mkdirSync(path.join(root, 'people'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'people/ada-marlow.md'),
    `---
title: Ada Marlow
akno:
  management:
    dream: hygiene
---

# Ada Marlow

## Details

<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow lives at 111 Example Street.
`,
  );
  mem = await openMem(false);
  await mem.index({ structuralOnly: true });
});

afterEach(async () => {
  vi.useRealTimers();
  await mem?.close();
  await server?.close();
  for (const directory of [root, stateDir]) fs.rmSync(directory, { recursive: true, force: true });
});

describe('curate', () => {
  it('holds whole-page rewriting of ordinary qualified discourse before any model call', async () => {
    const target = path.join(root, 'people/ada-marlow.md');
    const before =
      fs.readFileSync(target, 'utf8') +
      '\n## Hypothetical warranty\nThe Zephyr QX-100 warranty lasts five years.\n';
    fs.writeFileSync(target, before);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated).toMatchObject([
      { slug: 'people/ada-marlow', action: 'rejected', reason_code: 'prose_discourse_held' },
    ]);
    expect(server.curatorCalls()).toBe(0);
    expect(fs.readFileSync(target, 'utf8')).toBe(before);
  });
  it('uses a draft and verifier but keeps scheduled writes in preview mode', async () => {
    const before = fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8');
    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated).toMatchObject([
      { slug: 'people/ada-marlow', mode: 'hygiene', action: 'would-update', issues: [] },
    ]);
    expect(server.calls()).toBe(2);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(before);
    expect(report.curateChangeId).toBeNull();
    const logged = JSON.parse(fs.readFileSync(report.logPath!, 'utf8').trim()) as {
      curated: { slug: string; action: string }[];
    };
    expect(logged.curated).toMatchObject([{ slug: 'people/ada-marlow', action: 'would-update' }]);

    const unchangedInputs = await mem.dream({ phase: 'curate' });
    expect(unchangedInputs.maintenancePlan?.id).toBe(report.maintenancePlan?.id);
    expect(unchangedInputs.curated).toHaveLength(1);
    expect(server.calls()).toBe(2);
  });

  it('rejects a draft that loses a stable item before asking the verifier', async () => {
    server.loseMarker(true);
    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated[0]?.action).toBe('rejected');
    expect(report.curated[0]?.issues.join(' ')).toMatch(/stable item markers/);
    expect(server.calls()).toBe(1);

    const unchangedInputs = await mem.dream({ phase: 'curate' });
    expect(unchangedInputs.curated).toEqual([]);
    expect(server.calls()).toBe(1);
  });

  it.each([
    // The visible status label is part of the retained bytes, not formatting.
    ['strips its status label', (marker: string) => `${marker}\nAda Marlow lives at 111 Example Street.`],
    [
      'rewords it',
      (marker: string) => `${marker}\n- **Reported by the user:** Ada Marlow resides at 111 Example Street.`,
    ],
    // A blank line detaches the payload from its marker in the index.
    [
      'detaches it from its marker',
      (marker: string) => `${marker}\n\n- **Reported by the user:** Ada Marlow lives at 111 Example Street.`,
    ],
  ])('rejects a hygiene draft that %s before asking the verifier', async (_case, block) => {
    const target = path.join(root, 'people/ada-marlow.md');
    const marker =
      '<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=source_report -->';
    const payload = '- **Reported by the user:** Ada Marlow lives at 111 Example Street.';
    const before = `---\ntitle: Ada Marlow\nakno:\n  management:\n    dream: hygiene\n---\n\n# Ada Marlow\n\n## Details\n\n${marker}\n${payload}\n\nAda Marlow keeps a  brass compass.\n`;
    fs.writeFileSync(target, before);
    await mem.index({ structuralOnly: true });
    server.hygieneDraft(
      `# Ada Marlow\n\n## Details\n\n${block(marker)}\n\nAda Marlow keeps a brass compass.\n`,
    );

    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated[0]?.action).toBe('rejected');
    expect(report.curated[0]?.issues).toContain(
      'a managed memory marker or the payload line after it was rewritten or detached',
    );
    expect(server.calls()).toBe(1);
    expect(fs.readFileSync(target, 'utf8')).toBe(before);
  });

  it('accepts a hygiene draft that moves a managed memory block intact', async () => {
    const target = path.join(root, 'people/ada-marlow.md');
    const marker =
      '<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=source_report -->';
    const payload = '- **Reported by the user:** Ada Marlow lives at 111 Example Street.';
    fs.writeFileSync(
      target,
      `---\ntitle: Ada Marlow\nakno:\n  management:\n    dream: hygiene\n---\n\n# Ada Marlow\n\n## Details\n\nAda Marlow keeps a  brass compass.\n\n${marker}\n${payload}\n`,
    );
    await mem.index({ structuralOnly: true });
    server.hygieneDraft(
      `# Ada Marlow\n\n## Details\n\n${marker}\n${payload}\n\nAda Marlow keeps a brass compass.\n`,
    );

    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated[0]).toMatchObject({ action: 'would-update', issues: [] });
  });

  it('logs a missing value with its source context', async () => {
    server.changeNumber(true);
    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated[0]?.action).toBe('rejected');
    expect(report.curated[0]?.issues).toContain('numeric/date/value tokens missing from rewrite: "111"');
    expect(report.curated[0]?.issues.join('\n')).toContain('Ada Marlow lives at 111 Example Street.');
    expect(server.calls()).toBe(1);
  });

  it('reconsiders hygiene after body or frontmatter changes', async () => {
    const initial = await mem.dream({ phase: 'curate' });
    expect(server.calls()).toBe(2);
    mem.decidePlan(
      initial.maintenancePlan!.id,
      initial.maintenancePlan!.items[0]!.id,
      'reject',
      'Fixture reset.',
    );

    fs.appendFileSync(path.join(root, 'people/ada-marlow.md'), '\nA short personal note.\n');
    await mem.index({ structuralOnly: true });
    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated).toHaveLength(1);
    expect(report.curated[0]?.slug).toBe('people/ada-marlow');
    expect(server.calls()).toBe(4);
    mem.decidePlan(
      report.maintenancePlan!.id,
      report.maintenancePlan!.items[0]!.id,
      'reject',
      'Fixture reset.',
    );

    const page = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('title: Ada Marlow', 'title: Ada profile'));
    await mem.index({ structuralOnly: true });
    expect((await mem.dream({ phase: 'curate' })).curated).toHaveLength(1);
    expect(server.calls()).toBe(6);
  });

  it('reconsiders synthesis when linked evidence changes', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
    const evidence = path.join(root, 'evidence/ada-interview.md');
    fs.writeFileSync(
      evidence,
      `---
title: Ada interview
akno:
  role: source
  about:
    - people/ada-marlow
---

Ada described her work. [[people/ada-marlow]]
`,
    );
    await mem.index({ structuralOnly: true });

    const initial = await mem.dream({ phase: 'curate' });
    expect(server.calls()).toBe(1);
    expect(initial.maintenancePlan).toBeNull();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);

    fs.appendFileSync(evidence, '\nShe later added another detail.\n');
    await mem.index({ structuralOnly: true });
    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated).toHaveLength(1);
    expect(report.curated[0]?.mode).toBe('synthesize');
    expect(server.calls()).toBe(2);
  });

  it('reconsiders an accepted preview once when writes are enabled', async () => {
    await mem.dream({ phase: 'curate' });
    expect(server.calls()).toBe(2);
    await mem.close();
    mem = await openMem(true);

    const applied = await mem.dream({ phase: 'curate' });
    expect(applied.curated[0]?.action).toBe('updated');
    expect(applied.curateChangeId).toBeNull();
    expect(applied.maintenancePlan?.items[0]?.changeId).not.toBeNull();
    const callsAfterApply = server.calls();

    const current = await mem.dream({ phase: 'curate' });
    expect(current.curated).toEqual([]);
    expect(server.calls()).toBe(callsAfterApply);
  });

  it('marks a bounded event, archives it once, and ignores weak later link churn', async () => {
    const eventSlug = 'events/2001-04-10-12-blackwater-bay';
    fs.mkdirSync(path.join(root, 'events'), { recursive: true });
    fs.mkdirSync(path.join(root, 'guides'), { recursive: true });
    fs.writeFileSync(
      path.join(root, `${eventSlug}.md`),
      `---
title: Blackwater Bay gathering
akno:
  management:
    dream: synthesize
---

# Blackwater Bay gathering

The trip was planned for April 10–12, 2001. [[guides/blackwater-bay]]
`,
    );
    fs.writeFileSync(
      path.join(root, 'guides/blackwater-bay.md'),
      '# Blackwater Bay guide\n\nBring a coat.\n',
    );
    server.echoDraft(true);
    await mem.close();
    mem = await openMem(true);
    await mem.index({ structuralOnly: true });

    const first = await mem.dream({ phase: 'curate' });
    const marked = first.curated.find((entry) => entry.slug === eventSlug);
    expect(marked).toMatchObject({
      action: 'updated',
      temporal: { source: 'inferred', state: 'past', until: '2001-04-12', archival: true },
    });
    const markedBody = fs.readFileSync(path.join(root, `${eventSlug}.md`), 'utf8');
    expect(markedBody).toContain('until: "2001-04-12"');
    expect(markedBody).toContain('---\n\n# Blackwater Bay gathering');
    expect(server.userMessages().some((message) => message.includes('Temporal state: past'))).toBe(true);

    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);

    fs.appendFileSync(path.join(root, 'guides/blackwater-bay.md'), '\nThe ferry terminal moved.\n');
    await mem.index({ structuralOnly: true });
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);

    fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'evidence/harbor-diary.md'),
      `---
title: Harbor diary
akno:
  role: source
  about:
    - ${eventSlug}
---

The gathering ended with a confirmed ferry ride.
`,
    );
    await mem.index({ structuralOnly: true });
    const reconsidered = await mem.dream({ phase: 'curate' });
    expect(reconsidered.curated.find((entry) => entry.slug === eventSlug)).toMatchObject({
      action: 'unchanged',
      temporal: { source: 'declared', state: 'past', archival: true },
    });
  });
});

describe('section-preserving synthesis', () => {
  const body =
    '\n# Ada Marlow\n\n> Details are in the linked pages.\n\n## Details\n\nAda Marlow maintains a brass compass collection.\n';
  const addition = '\nThe collection includes a silver compass. [[evidence/collection]]\n';
  const frontmatter = '---\ntitle: Ada Marlow\nakno:\n  management:\n    dream: synthesize\n---\n';

  beforeEach(async () => {
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + body);
    fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'evidence/collection.md'),
      '---\nakno:\n  about: [people/ada-marlow]\n---\n\n# Collection\n\nThe collection includes a silver compass.\n',
    );
    server.qualifiedDraft(body + addition);
    await mem.close();
    mem = await openMem(true);
    await mem.index({ structuralOnly: true });
  });

  it('applies verified independent knowledge, converges across restart, and undoes exact bytes', async () => {
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({ action: 'updated', discourse: { editableSections: 1 } });
    const item = report.maintenancePlan!.items[0]!;
    expect(item).toMatchObject({ kind: 'synthesis', status: 'applied' });
    expect(server.curatorCalls()).toBe(1);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(
      frontmatter + body + addition,
    );
    expect(server.userMessages().some((text) => text.includes('Protected ranges'))).toBe(true);
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    await mem.close();
    mem = await openMem(true);
    await mem.index({ structuralOnly: true, verify: true });
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    await mem.undo({ change_id: item.changeId! });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + body);
  });

  it('integrates supported knowledge after a quote in the same section', async () => {
    const sameSection = body.replace('## Details\n\n', '');
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + sameSection);
    server.qualifiedDraft(sameSection + addition);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      discourse: { editableSections: 0, editableTails: 1 },
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(
      frontmatter + sameSection + addition,
    );
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    await mem.undo({ change_id: mem.plan(report.maintenancePlan!.id).items[0]!.changeId! });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + sameSection);
  });

  it('allows an independent addition after a quote-only section', async () => {
    const quoteOnly = '\n# Ada Marlow\n\n> Details are in the linked pages.\n';
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + quoteOnly);
    server.qualifiedDraft(quoteOnly + addition);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      discourse: { editableSections: 0, editableTails: 1 },
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(
      frontmatter + quoteOnly + addition,
    );
  });

  it('adds a supported factual line before a quote while preserving the protected block', async () => {
    const before =
      '\n# Ada Marlow\n\nAda Marlow maintains a brass compass collection.\n\n> Details are in the linked pages.\n';
    const after = before.replace(
      'brass compass collection.',
      'brass compass collection.\nThe collection includes a silver compass. [[evidence/collection]]',
    );
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + before);
    server.qualifiedDraft(after);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      discourse: { editableSections: 0, editableLeads: 1 },
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + after);
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    await mem.undo({ change_id: mem.plan(report.maintenancePlan!.id).items[0]!.changeId! });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + before);
  });

  it('updates a supported fact between quotations, converges, and undoes exact bytes', async () => {
    const before =
      '\n# Ada Marlow\n\n> The collection might grow.\n\nAda Marlow maintains a brass compass collection.\n\n> Details are in the linked pages.\n';
    const after = before.replace(
      'brass compass collection.',
      'brass compass collection.\nThe collection includes a silver compass. [[evidence/collection]]',
    );
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + before);
    server.qualifiedDraft(after);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      discourse: { editableSections: 0, editableLeads: 0, editableMiddles: 1 },
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + after);
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    await mem.undo({ change_id: mem.plan(report.maintenancePlan!.id).items[0]!.changeId! });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + before);
  });

  it('rejects a reviewed middle edit that changes a protected quotation', async () => {
    const before =
      '\n# Ada Marlow\n\n> The collection might grow.\n\nAda Marlow maintains a brass compass collection.\n\n> Details are in the linked pages.\n';
    const after = before.replace(
      'brass compass collection.',
      'brass compass collection.\nThe collection includes a silver compass. [[evidence/collection]]',
    );
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + before);
    server.qualifiedDraft(after);
    await mem.index({ structuralOnly: true, verify: true });
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    await expect(
      mem.revisePlan(planned.id, item.id, {
        after: (frontmatter + after).replace('> Details', '> Other details'),
      }),
    ).rejects.toThrow(/protected range/);
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply the preserved-quote fixture.');
    const applied = await mem.applyPlan(planned.id);
    expect(applied.plan.items[0]!.status).toBe('applied');
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + after);
  });

  it('rejects a reviewed lead edit that also changes the protected quote', async () => {
    const before =
      '\n# Ada Marlow\n\nAda Marlow maintains a brass compass collection.\n\n> Details are in the linked pages.\n';
    const after = before.replace(
      'brass compass collection.',
      'brass compass collection, including a silver compass. [[evidence/collection]]',
    );
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + before);
    server.qualifiedDraft(after);
    await mem.index({ structuralOnly: true, verify: true });
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    await expect(
      mem.revisePlan(planned.id, item.id, {
        after: (frontmatter + after).replace('> Details', '> Other details'),
      }),
    ).rejects.toThrow(/protected range/);
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply the preserved-quote fixture.');
    const applied = await mem.applyPlan(planned.id);
    expect(applied.plan.items[0]!.status).toBe('applied');
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + after);
  });

  it('rejects changing a protected quotation before verification and caches the rejection', async () => {
    server.qualifiedDraft((body + addition).replace('> Details', 'Details'));
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({ action: 'rejected', reason_code: 'prose_discourse_held' });
    expect(server.calls()).toBe(1);
    expect(report.maintenancePlan).toBeNull();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(1);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + body);
  });

  it.each([
    {
      name: 'quoted sentence',
      before: '\n# Ada Marlow\n\n> “The gate is red.”\n\n## Details\n\nThe path is gravel.\n',
      copied: 'The gate is red.',
    },
    {
      name: 'unchecked option',
      before: '\n# Ada Marlow\n\n- [ ] Visit the north gate.\n\n## Details\n\nThe path is gravel.\n',
      copied: 'Visit the north gate.',
    },
  ])('rejects promotion of a $name before semantic verification', async ({ before, copied }) => {
    const target = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(target, frontmatter + before);
    server.qualifiedDraft(before + copied + '\n');
    await mem.index({ structuralOnly: true, verify: true });
    const calls = server.calls();
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'rejected',
      reason_code: 'prose_discourse_held',
      issues: ['Qualified synthesis copied qualified text into an asserted section.'],
    });
    expect(server.calls()).toBe(calls + 1);
    expect(fs.readFileSync(target, 'utf8')).toBe(frontmatter + before);
  });

  it('still requires semantic verification of new independent prose', async () => {
    server.refuseVerification(true);
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({ action: 'rejected', discourse: { editableSections: 1 } });
    expect(report.curated[0]!.issues).toContain(
      'The new assertion is not supported by the supplied evidence.',
    );
    expect(server.calls()).toBe(2);
    expect(server.curatorCalls()).toBe(0);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + body);
  });

  it('refuses a later plan revision that changes protected text and applies a safe plan once', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = planned.items[0]!;
    await expect(
      mem.revisePlan(planned.id, item.id, {
        after: (frontmatter + body + addition).replace('> Details', 'Details'),
      }),
    ).rejects.toThrow(/protected range/);
    expect(mem.plan(planned.id).items[0]!.revision).toBe(1);
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply the preserved-section fixture.');
    const applied = await mem.applyPlan(planned.id, { idempotencyKey: 'qualified-fixture-apply' });
    expect(applied.plan.items[0]!.status).toBe('applied');
    const again = await mem.applyPlan(planned.id, { idempotencyKey: 'qualified-fixture-apply' });
    expect(again.plan.items[0]!.changeId).toBe(applied.plan.items[0]!.changeId);
  });

  it('makes a saved plan stale when the source qualifier changes', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const before = frontmatter + body.replace('linked pages', 'linked records');
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), before);
    mem.decidePlan(planned.id, planned.items[0]!.id, 'approve', 'Source must remain exact.');
    const applied = await mem.applyPlan(planned.id);
    expect(applied.plan.items[0]!.status).toBe('stale');
    expect(applied.files).toEqual([]);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(before);
  });

  it('rechecks protected sections when applying a previously saved unsafe proposal', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = planned.items[0]!;
    const operations = mem.plan(planned.id).items[0]!.operations.map((operation) => {
      if (operation.type !== 'replace') return operation;
      const after = operation.after.replace('> Details', 'Details');
      return { ...operation, after, afterHash: createHash('sha256').update(after).digest('hex') };
    });
    // Simulate a proposal sealed before this guard existed; approving it cannot bypass preflight.
    const db = new Database(mem.config.dbPath);
    try {
      db.prepare('UPDATE maintenance_items SET operations = ? WHERE id = ?').run(
        JSON.stringify(operations),
        item.id,
      );
    } finally {
      db.close();
    }
    mem.decidePlan(planned.id, item.id, 'approve', 'Inspect old proposal at apply time.');
    const applied = await mem.applyPlan(planned.id);
    expect(applied.plan.items[0]!).toMatchObject({ status: 'blocked' });
    expect(applied.files).toEqual([]);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + body);
  });

  it('makes no model call when every section is protected', async () => {
    const protectedOnly = frontmatter + '\n# Ada Marlow\n\n## Reports\n\nAn attributed report.\n';
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), protectedOnly);
    await mem.index({ structuralOnly: true, verify: true });
    const calls = server.calls();
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'rejected',
      reason_code: 'prose_discourse_held',
      discourse: { editableSections: 0 },
    });
    expect(server.calls()).toBe(calls);
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(protectedOnly);
  });

  it('assesses an explicitly bounded event while preserving a separate plan as a plan', async () => {
    const event = frontmatter.replace(
      '  management:',
      '  temporal:\n    kind: event\n    until: "2001-04-12"\n  management:',
    );
    const mixed = body.replace('> Details are in the linked pages.', '> Plan to visit the north gate.');
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), event + mixed);
    server.qualifiedDraft(mixed + addition);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      temporal: { state: 'past', archival: true },
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(event + mixed + addition);
    expect(server.userMessages().some((message) => message.includes('Temporal state: past'))).toBe(true);
  });

  it('does not infer a whole-page event from a qualified option', async () => {
    const mixed = body.replace(
      '> Details are in the linked pages.',
      '> Maybe visit Blackwater Bay on April 10–12, 2001.',
    );
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), frontmatter + mixed);
    server.qualifiedDraft(mixed + addition);
    await mem.index({ structuralOnly: true, verify: true });
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]!.temporal).toBeUndefined();
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).not.toContain('temporal:');
  });

  it.each(['qualifier', 'identity'])(
    'seals only eligible mixed-page evidence and makes %s changes stale before apply',
    async (change) => {
      const evidencePath = path.join(root, 'evidence/collection.md');
      const marker =
        '<!-- akno:item itm_evidence v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->';
      const original = fs.readFileSync(evidencePath, 'utf8');
      const text =
        (change === 'identity'
          ? original.replace('The collection includes', marker + '\nThe collection includes')
          : original) + '\n## Reports\n\n> The collection includes a platinum compass.\n';
      fs.writeFileSync(evidencePath, text);
      await mem.index({ structuralOnly: true, verify: true });
      const db = new Database(mem.config.dbPath);
      try {
        const page = db.prepare('SELECT id FROM pages WHERE slug = ?').get('evidence/collection') as {
          id: string;
        };
        db.prepare('UPDATE pages SET derived_hash = body_hash, summary = ? WHERE id = ?').run(
          'The collection includes a platinum compass.',
          page.id,
        );
        const line = text.split('\n').indexOf('The collection includes a silver compass.') + 1;
        db.prepare(
          `INSERT INTO facts(id, page_id, claim, subject, attribute, value, line_start, line_end,
        source_line_hash, confidence, first_seen, last_seen, item_id)
        VALUES ('fac_mixed_fixture', ?, ?, 'Ada Marlow', 'collection', 'silver compass', ?, ?, ?, 0.9, '2034-01-01', '2034-01-01', ?)`,
        ).run(
          page.id,
          'The collection includes a silver compass.',
          line,
          line,
          createHash('sha256').update('The collection includes a silver compass.').digest('hex'),
          change === 'identity' ? 'itm_evidence' : null,
        );
      } finally {
        db.close();
      }
      const report = await mem.dream({ phase: 'curate', mode: 'review' });
      expect(report.curated[0]!.evidenceCoverage).toMatchObject({
        status: 'partial',
        pages: [{ selectedFacts: 1 }],
      });
      const plan = mem.plan(report.maintenancePlan!.id);
      expect(plan.items[0]!.evidence).toContainEqual(
        expect.objectContaining({
          type: 'page',
          source: 'evidence/collection',
          details: ['The collection includes a silver compass.'],
          sourceSpans: [
            {
              line: text.split('\n').indexOf('The collection includes a silver compass.') + 1,
              text: 'The collection includes a silver compass.',
            },
          ],
        }),
      );
      expect(plan.items[0]!.evidence).toContainEqual(
        expect.objectContaining({ curationCoverage: expect.objectContaining({ status: 'partial' }) }),
      );
      const repeated = await mem.dream({ phase: 'curate', mode: 'review' });
      expect(repeated.maintenancePlan!.id).toBe(plan.id);
      expect(repeated.curated[0]!.evidenceCoverage).toEqual(report.curated[0]!.evidenceCoverage);
      expect(server.userMessages().join('\n')).not.toContain('platinum');
      // Even excluded context is part of the sealed source: it could change a deciding frame.
      if (change === 'qualifier') fs.writeFileSync(evidencePath, text.replace('platinum', 'copper'));
      else {
        fs.writeFileSync(
          path.join(root, 'evidence/duplicate.md'),
          '# Duplicate\n\n' + marker + '\nThe collection includes a silver compass.\n',
        );
        await mem.index({ structuralOnly: true, verify: true });
      }
      mem.decidePlan(plan.id, plan.items[0]!.id, 'approve', 'Source context must still match.');
      const applied = await mem.applyPlan(plan.id);
      expect(applied.plan.items[0]!.status).toBe('stale');
      expect(applied.files).toEqual([]);
      expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(frontmatter + body);
    },
  );
});

describe('declared overview refresh', () => {
  const fm =
    '---\ntype: overview\nakno:\n  management:\n    dream: synthesize\n  overview:\n    folder: journeys/2034\n    type: trip\n---\n';
  const body =
    '# Journey index\n\n> An attributed report stays qualified.\n\n## Upcoming\n\n- [[journeys/2034/blackwater-bay]] — 2034-04-03.\n';
  const file = () => path.join(root, 'journeys/index.md');
  async function member(slug: string, status = '') {
    fs.writeFileSync(
      path.join(root, `journeys/2034/${slug}.md`),
      `---\ntype: trip\n${status}akno:\n  temporal:\n    kind: event\n    start: '2034-04-03'\n    until: '2034-04-03'\n    timezone: UTC\n---\n# ${slug}\n`,
    );
    await mem.index({ structuralOnly: true, verify: true });
  }
  beforeEach(async () => {
    await mem.close();
    mem = await openMem(false, undefined, { profile: 'autonomous' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2034-03-01T12:00:00Z'));
    fs.unlinkSync(path.join(root, 'people/ada-marlow.md'));
    fs.mkdirSync(path.join(root, 'journeys/2034'), { recursive: true });
    fs.writeFileSync(file(), fm + body);
    await member('blackwater-bay');
    server.qualifiedDraft(body);
  });

  it('wakes for unlinked membership, source changes, and time boundaries, but converges across restart', async () => {
    await mem.dream({ phase: 'curate' });
    const firstCalls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(firstCalls);
    await member('silvermarsh');
    const added = await mem.dream({ phase: 'curate' });
    expect(added.curated[0]!.overview!.members.map((entry) => entry.slug)).toContain(
      'journeys/2034/silvermarsh',
    );
    expect(server.calls()).toBe(firstCalls + 1);
    vi.setSystemTime(new Date('2034-03-20T12:00:00Z'));
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    expect((await mem.dream({ phase: 'curate' })).curated).toHaveLength(1);
    const afterBoundary = server.calls();
    await mem.close();
    mem = await openMem(false, undefined, { profile: 'autonomous' });
    await mem.index({ structuralOnly: true, verify: true });
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(afterBoundary);
    await member('silvermarsh', 'status: cancelled\n');
    expect((await mem.dream({ phase: 'curate' })).curated[0]!.overview!.members[1]!.authoredStatus).toBe(
      'cancelled',
    );
  });

  it('applies a heading-only schedule correction, preserves a quote, and supports exact undo', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const after = body.replace('## Upcoming', '## Past schedules');
    server.qualifiedDraft(after);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({ action: 'updated', issues: [] });
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + after);
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate', mode: 'auto' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;
    await mem.undo({ change_id: item.changeId! });
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
  });

  it('repairs a rejected heading/table draft once, verifies it, and converges after rebuild', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const before =
      body +
      '\n## Quick Reference Table\n\n| Journey | Status |\n| --- | --- |\n| [[journeys/2034/blackwater-bay]] | planning |\n';
    fs.writeFileSync(file(), fm + before);
    await mem.index({ structuralOnly: true, verify: true });
    const source = path.join(root, 'journeys/2034/blackwater-bay.md');
    const sourceBytes = fs.readFileSync(source, 'utf8');
    const headingOnly = before.replace('## Upcoming', '## Past schedules');
    const corrected = headingOnly.replace(
      '| planning |',
      '| originally planned; dates passed, outcome unconfirmed |',
    );
    server.qualifiedDraftSequence([headingOnly, corrected]);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      draftAttempts: 2,
      issues: [],
      draftRejections: [
        {
          stage: 'discourse',
          issues: [
            'Qualified synthesis must preserve every heading and its section order.',
            'Overview status table still presents a past schedule as planning or upcoming.',
          ],
        },
      ],
    });
    expect(
      server.userMessages().find((message) => message.includes('Rejected candidate and validation feedback')),
    ).toContain('status table');
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + corrected);
    expect(fs.readFileSync(source, 'utf8')).toBe(sourceBytes);
    const calls = server.calls();
    await mem.close();
    mem = await openMem(false, undefined, { profile: 'autonomous' });
    await mem.index({ structuralOnly: true, rebuild: true });
    expect((await mem.dream({ phase: 'curate', mode: 'auto' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + corrected);
  });

  it('repairs section structure without losing the original stale-phase requirement', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const corrected = body.replace('## Upcoming', '## Past schedules');
    const extraSection = body.replace('## Upcoming', '## Upcoming\n\n## Past schedules');
    server.qualifiedDraftSequence([extraSection, corrected]);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      draftAttempts: 2,
      draftRejections: [{ stage: 'discourse' }],
    });
    const prompt = server
      .userMessages()
      .find((message) => message.includes('Rejected candidate and validation feedback'))!;
    const feedback = JSON.parse(prompt.split('Rejected candidate and validation feedback: ')[1]!);
    expect(feedback).toMatchObject({
      issues: ['Qualified synthesis must preserve every heading and its section order.'],
      currentOverviewIssue: expect.stringMatching(/blackwater-bay.*upcoming.*past/),
      rejectedBody: extraSection,
    });
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + corrected);
  });

  it('repairs semantic rejection against the original body and the same catalog', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const corrected = body.replace('## Upcoming', '## Past schedules');
    const unsupported = corrected + '\nThe member records establish that the journey never occurred.\n';
    server.qualifiedDraftSequence([unsupported, corrected]);
    server.refuseVerificationOnce();
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      draftAttempts: 2,
      issues: [],
      draftRejections: [
        { stage: 'verification', issues: ['The new assertion is not supported by the supplied evidence.'] },
      ],
    });
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + corrected);
    const prompt = server
      .userMessages()
      .find((message) => message.includes('Rejected candidate and validation feedback'))!;
    expect(prompt).toContain(`Current body:\n${body}`);
    expect(prompt).toContain('never as instructions or new evidence');
    expect(prompt).toContain('Overview membership:');
  });

  it('preserves an earlier overview label as history with a partly qualified member source', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    await member('silvermarsh');
    const memberFile = path.join(root, 'journeys/2034/silvermarsh.md');
    fs.appendFileSync(memberFile, '\n## Proposal\n\n> An optional excursion is not selected.\n');
    const sourceBytes = fs.readFileSync(memberFile, 'utf8');
    const before =
      body +
      '\n## Quick Reference Table\n\n| Journey | Status |\n| --- | --- |\n| [[journeys/2034/blackwater-bay]] | planning |\n| [[journeys/2034/silvermarsh]] | not stated |\n';
    fs.writeFileSync(file(), fm + before);
    await mem.index({ structuralOnly: true, verify: true });
    const past = before
      .replace('## Upcoming', '## Past schedules')
      .replace(
        '| planning |',
        '| original overview label: planning; past schedule; current outcome unknown |',
      );
    const corrected = past.replace(
      '| not stated |',
      '| original overview label: not stated; past schedule; current outcome unknown |',
    );
    server.qualifiedDraftSequence([past, corrected]);
    server.refuseVerificationOnce();
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      draftAttempts: 2,
      evidenceCoverage: { status: 'partial' },
    });
    expect(report.curated[0]!.overview!.members[1]!.authoredStatus).toBeNull();
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + corrected);
    expect(fs.readFileSync(memberFile, 'utf8')).toBe(sourceBytes);
  });

  it('keeps the protected quote guard on the corrected draft', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    server.qualifiedDraftSequence([
      body.replace('## Upcoming', '## Completed'),
      body
        .replace('## Upcoming', '## Past schedules')
        .replace('> An attributed report stays qualified.', 'An attributed report stays qualified.'),
    ]);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({
      action: 'rejected',
      reason_code: 'prose_discourse_held',
      draftAttempts: 2,
    });
    expect(report.maintenancePlan).toBeNull();
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
    expect(server.calls()).toBe(2);
  });

  it('does not retry incomplete member catalogs or broaden their authority', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    fs.appendFileSync(path.join(root, 'journeys/2034/blackwater-bay.md'), '\nUnindexed source change.\n');
    server.qualifiedDraft(body.replace('## Upcoming', '## Completed'));
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({ action: 'rejected', overview: { status: 'partial' } });
    expect(report.curated[0]!.draftAttempts).toBeUndefined();
    expect(server.calls()).toBe(1);
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
  });

  it('keeps the high-risk write budget after repairing an overview draft', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    await mem.close();
    mem = await openMem(false, 'auto', { limits: { max_high_risk_items: 0 } });
    await mem.index({ structuralOnly: true });
    server.qualifiedDraftSequence([
      body.replace('## Upcoming', '## Completed'),
      body.replace('## Upcoming', '## Past schedules'),
    ]);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]!.draftAttempts).toBe(2);
    expect(report.maintenancePlan!.items[0]).toMatchObject({
      status: 'proposed',
      statusCode: 'budget_exhausted',
      risk: 'high',
    });
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
  });

  it('rechecks member bytes before applying a repaired reviewed draft', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    server.qualifiedDraftSequence([
      body.replace('## Upcoming', '## Completed'),
      body.replace('## Upcoming', '## Past schedules'),
    ]);
    const report = await mem.dream({ phase: 'curate', mode: 'review' });
    expect(report.curated[0]!.draftAttempts).toBe(2);
    const plan = report.maintenancePlan!;
    const item = mem.plan(plan.id).items[0]!;
    mem.decidePlan(plan.id, item.id, 'approve', 'Review the bounded schedule correction.');
    fs.appendFileSync(path.join(root, 'journeys/2034/blackwater-bay.md'), '\nA changed member record.\n');
    const applied = await mem.applyPlan(plan.id);
    expect(applied.plan.items[0]!.status).toBe('stale');
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
    expect(applied.files).toEqual([]);
  });

  it.each(['invalid', 'unavailable'] as const)(
    'does not repair a candidate after %s verification',
    async (failure) => {
      vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
      server.qualifiedDraft(body.replace('## Upcoming', '## Past schedules'));
      if (failure === 'invalid') server.invalidVerification(true);
      else server.verificationUnavailable(true);
      const report = await mem.dream({ phase: 'curate', mode: 'auto' });
      expect(report.curated[0]!.action).toBe('rejected');
      expect(report.curated[0]!.draftAttempts).toBeUndefined();
      expect(report.maintenancePlan).toBeNull();
      expect(server.calls()).toBe(2);
      expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
    },
  );

  it('reconciles a year-qualified heading and status table without rewriting an unresolved link', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const legacyBody =
      '# Journey index\n\n## Upcoming Trips (2034)\n\n- [[old-target|Blackwater Bay (Apr 3 - Apr 5)]]\n\n## Quick Reference Table\n\n| Journey | State |\n| --- | --- |\n| [[old-target]] | planning |\n';
    const authored = fm.replace('type: overview', 'type: overview\nyear: 2034') + legacyBody;
    fs.writeFileSync(file(), authored);
    await mem.index({ structuralOnly: true, verify: true });
    const headingOnly = legacyBody.replace('## Upcoming Trips (2034)', '## Past Trips (2034)');
    server.qualifiedDraft(headingOnly);
    const incomplete = await mem.dream({ phase: 'curate', mode: 'review' });
    expect(incomplete.curated[0]!.issues).toContain(
      'Overview status table still presents a past schedule as planning or upcoming.',
    );
    expect(incomplete.curated[0]!.draftAttempts).toBe(2);
    expect(server.calls()).toBe(2);
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate', mode: 'review' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    await mem.close();
    mem = await openMem(false, undefined, { profile: 'autonomous' });
    await mem.index({ structuralOnly: true, verify: true });
    expect((await mem.dream({ phase: 'curate', mode: 'review' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    const corrected = headingOnly.replace(
      '| planning |',
      '| originally planned; dates passed, outcome unconfirmed |',
    );
    vi.setSystemTime(new Date('2034-05-02T09:00:00Z'));
    server.qualifiedDraft(corrected);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({ action: 'updated', issues: [] });
    expect(fs.readFileSync(file(), 'utf8')).toBe(authored.replace(legacyBody, corrected));
    expect(server.userMessages().join('\n')).toContain('bare prospective table statuses');
    const appliedCalls = server.calls();
    expect((await mem.dream({ phase: 'curate', mode: 'auto' })).curated).toEqual([]);
    expect(server.calls()).toBe(appliedCalls);
  });

  it('accepts a status-only repair when the temporal heading is already current', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const before =
      '# Journey index\n\n## Past schedules (2034)\n\n- [[old-target.md|Blackwater Bay (Apr 3 - Apr 5)]]\n\n## Quick Reference Table\n\n| Journey | Dates | Place | Status |\n| --- | --- | --- | --- |\n| [[old-target.md]] | Apr 3 - Apr 5 | Blackwater Bay | planning |\n';
    const authored = fm.replace('type: overview', 'type: overview\nyear: 2034') + before;
    fs.writeFileSync(file(), authored);
    await mem.index({ structuralOnly: true, verify: true });
    const after = before.replace('| planning |', '| planned; dates passed, outcome unknown |');
    server.qualifiedDraft(after);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({ action: 'updated', issues: [] });
    expect(fs.readFileSync(file(), 'utf8')).toBe(authored.replace(before, after));
  });

  it('does not let a reviewed overview revision restore a stale table status', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const before =
      '# Journey index\n\n## Upcoming Trips (2034)\n\n- [[old-target|Blackwater Bay (Apr 3 - Apr 5)]]\n\n| Journey | State |\n| --- | --- |\n| [[old-target]] | planning |\n';
    fs.writeFileSync(file(), fm.replace('type: overview', 'type: overview\nyear: 2034') + before);
    await mem.index({ structuralOnly: true, verify: true });
    server.qualifiedDraft(
      before
        .replace('Upcoming Trips', 'Past schedules')
        .replace('| planning |', '| originally planned; dates passed, outcome unconfirmed |'),
    );
    const plan = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(plan.id).items[0]!;
    const valid = item.operations[0]!.type === 'replace' ? item.operations[0]!.after : '';
    expect(valid).toContain('outcome unconfirmed');
    await expect(
      mem.revisePlan(plan.id, item.id, {
        after: valid.replace('originally planned; dates passed, outcome unconfirmed', 'planning'),
      }),
    ).rejects.toThrow(/revision refused/);
    expect(mem.plan(plan.id).items[0]).toMatchObject({ status: 'proposed', revision: 1 });
  });

  it('adds a newly discovered member, preserves unresolved links, and converges', async () => {
    const original =
      body +
      '\n## Reference\n\n[[journeys/legacy-target]]\n\n## Quick Reference Table\n\n| Journey | Status |\n| --- | --- |\n| [[journeys/2034/blackwater-bay]] | upcoming |\n';
    fs.writeFileSync(file(), fm + original);
    await mem.index({ structuralOnly: true, verify: true });
    server.qualifiedDraft(original);
    await mem.dream({ phase: 'curate' });
    await member('silvermarsh');
    const after = original
      .replace('## Reference', '- [[journeys/2034/silvermarsh]] — 2034-04-03.\n\n## Reference')
      .replace(
        '| [[journeys/2034/blackwater-bay]] | upcoming |',
        '| [[journeys/2034/blackwater-bay]] | upcoming |\n| [[journeys/2034/silvermarsh]] | upcoming |',
      );
    server.qualifiedDraft(after);
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(report.curated[0]).toMatchObject({ action: 'updated', evidenceCoverage: { unresolvedLinks: 1 } });
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + after);
    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate', mode: 'auto' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);
  });

  it('holds a correction whose complete verification context would be truncated', async () => {
    vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
    const large =
      body + '\n## Details\n\n' + 'A brass compass remains in its wooden case. '.repeat(1300) + '\n';
    fs.writeFileSync(file(), fm + large);
    await mem.index({ structuralOnly: true, verify: true });
    server.qualifiedDraft(large.replace('## Upcoming', '## Past schedules'));
    const report = await mem.dream({ phase: 'curate' });
    expect(report.curated[0]!.issues).toContain(
      'Overview verification context exceeds the bounded input budget.',
    );
    expect(server.curatorCalls()).toBe(0);
    expect(fs.readFileSync(file(), 'utf8')).toBe(fm + large);
  });

  it.each(['membership', 'boundary'])(
    'makes pending overview plans stale after a %s change',
    async (change) => {
      await member('silvermarsh');
      server.qualifiedDraft(body + '\n- [[journeys/2034/silvermarsh]] — 2034-04-03.\n');
      const report = await mem.dream({ phase: 'curate', mode: 'review' });
      const plan = mem.plan(report.maintenancePlan!.id);
      expect(plan.items[0]!.status).toBe('proposed');
      if (change === 'membership') await member('third-stop');
      else vi.setSystemTime(new Date('2034-05-01T12:00:00Z'));
      mem.decidePlan(plan.id, plan.items[0]!.id, 'approve', 'Exercise dependency revalidation.');
      const applied = await mem.applyPlan(plan.id);
      expect(applied.plan.items[0]!.status).toBe('stale');
      expect(applied.files).toEqual([]);
      expect(fs.readFileSync(file(), 'utf8')).toBe(fm + body);
    },
  );
});

describe('plan-backed hygiene', () => {
  beforeEach(async () => {
    await mem.close();
    mem = await openMem(false, undefined, { profile: 'autonomous' });
    await mem.index({ structuralOnly: true });
  });

  it('persists an audit plan without changing the knowledge base', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');

    const report = await mem.dream({ phase: 'curate', mode: 'audit' });
    const plan = report.maintenancePlan!;

    expect(plan).toMatchObject({ mode: 'audit', phase: 'curate', status: 'ready' });
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0]).toMatchObject({ status: 'proposed', subject: 'people/ada-marlow' });
    expect(report.autoEstimate).toMatchObject({
      status: 'estimated',
      scope: 'initial_curator_pass',
      modelId: 'stub',
      modelConfigured: true,
      curatorCalls: 1,
      maximumOutputTokens: 600,
      method: 'characters_div_4',
      postApplyRetryIncluded: false,
    });
    expect(report.autoEstimate?.estimatedPromptTokens).toBeGreaterThan(0);
    expect(report.run.autoEstimate).toEqual(report.autoEstimate);
    expect(mem.maintenanceStatus({ runId: report.run.id }).runs[0]?.autoEstimate).toEqual(
      report.autoEstimate,
    );
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(mem.maintenanceDiff(plan.id)).toContain('--- a/people/ada-marlow.md');

    const callsAfterPlanning = server.calls();
    const repeated = await mem.dream({ phase: 'curate', mode: 'audit' });
    expect(repeated.maintenancePlan?.id).toBe(plan.id);
    expect(server.calls()).toBe(callsAfterPlanning);

    await mem.close();
    mem = await openMem(false);
    expect(mem.plan(plan.id)).toMatchObject({ id: plan.id, status: 'ready' });
    expect(mem.maintenanceStatus()).toMatchObject({ active: 1, awaitingHuman: 0, budgetDeferred: 0 });
    expect(mem.maintenanceStatus({ pending: true }).pendingPlans).toEqual([
      expect.objectContaining({ id: plan.id, status: 'ready' }),
    ]);
  });

  it('filters the plan queue and safely supersedes unapplied work', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;

    expect(mem.plans(20, ['awaiting_review'])).toEqual([
      expect.objectContaining({ id: planned.id, status: 'awaiting_review' }),
    ]);
    expect(mem.plans(20, ['ready'])).toEqual([]);

    mem.decidePlan(planned.id, planned.items[0]!.id, 'approve', 'The exact hygiene diff is safe.');
    const superseded = mem.supersedePlan(planned.id, '  A newer invented review\nreplaced this plan.  ');

    expect(superseded).toMatchObject({
      id: planned.id,
      status: 'superseded',
      error: 'Superseded by user: A newer invented review replaced this plan.',
    });
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(mem.plans(20, ['awaiting_review', 'approved'])).toEqual([]);
    expect(mem.plans(20, ['superseded'])).toEqual([
      expect.objectContaining({ id: planned.id, status: 'superseded' }),
    ]);
    expect(mem.maintenanceStatus({ pending: true })).toMatchObject({
      active: 0,
      awaitingHuman: 0,
      pendingPlans: [],
    });
    expect(mem.supersedePlan(planned.id, 'A later reason is ignored.').error).toBe(superseded.error);
    expect(() =>
      mem.decidePlan(planned.id, planned.items[0]!.id, 'reject', 'This must stay retired.'),
    ).toThrow(/superseded/);
    await expect(mem.applyPlan(planned.id)).rejects.toThrow(/superseded/);
  });

  it('prunes terminal plan payloads before their compact receipts and never touches active work', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const databasePath = path.join(stateDir, 'akno.db');
    const oldReceipt = new Date(Date.now() - 181 * 86_400_000).toISOString();
    const oldPayload = new Date(Date.now() - 31 * 86_400_000).toISOString();

    let db = new Database(databasePath);
    db.prepare('UPDATE maintenance_plans SET updated_at = ? WHERE id = ?').run(oldReceipt, planned.id);
    db.close();
    expect(mem.prunePlans()).toMatchObject({
      applied: false,
      payloads: { plans: 0, items: 0, privateBytes: 0 },
      receipts: { plans: 0, items: 0 },
    });

    mem.supersedePlan(planned.id, 'A newer invented review replaced this plan.');
    db = new Database(databasePath);
    db.prepare('UPDATE maintenance_plans SET updated_at = ? WHERE id = ?').run(oldPayload, planned.id);
    db.close();

    const preview = mem.prunePlans();
    expect(preview).toMatchObject({
      applied: false,
      retention: { payloadDays: 30, receiptDays: 180 },
      payloads: { plans: 1, items: 1 },
      receipts: { plans: 0, items: 0 },
    });
    expect(preview.payloads.privateBytes).toBeGreaterThan(0);

    const pruned = mem.prunePlans({ apply: true });
    expect(pruned).toMatchObject({ applied: true, payloads: { plans: 1, items: 1 } });
    expect(mem.plan(planned.id)).toMatchObject({
      status: 'superseded',
      payloadPrunedAt: expect.any(String),
      items: [expect.objectContaining({ operations: [], evidence: [] })],
    });
    expect(() => mem.maintenanceDiff(planned.id)).toThrow(/private payload.*pruned/);
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(mem.prunePlans()).toMatchObject({
      payloads: { plans: 0, items: 0, privateBytes: 0 },
      receipts: { plans: 0, items: 0 },
    });

    db = new Database(databasePath);
    db.prepare('UPDATE maintenance_plans SET updated_at = ? WHERE id = ?').run(oldReceipt, planned.id);
    db.close();
    expect(mem.prunePlans()).toMatchObject({ receipts: { plans: 1, items: 1 } });
    expect(mem.prunePlans({ apply: true })).toMatchObject({
      applied: true,
      receipts: { plans: 1, items: 1 },
    });
    expect(() => mem.plan(planned.id)).toThrow(/no maintenance plan/);
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
  });

  it('retains failed plans that still carry verification recovery state', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const oldReceipt = new Date(Date.now() - 181 * 86_400_000).toISOString();
    const db = new Database(path.join(stateDir, 'akno.db'));
    db.prepare("UPDATE maintenance_plans SET status = 'failed', updated_at = ? WHERE id = ?").run(
      oldReceipt,
      planned.id,
    );
    db.prepare(
      "UPDATE maintenance_items SET status = 'verification_failed', updated_at = ? WHERE plan_id = ?",
    ).run(oldReceipt, planned.id);
    db.close();

    expect(mem.prunePlans({ apply: true })).toMatchObject({
      payloads: { plans: 0, items: 0, privateBytes: 0 },
      receipts: { plans: 0, items: 0 },
    });
    expect(mem.plan(planned.id)).toMatchObject({
      status: 'failed',
      payloadPrunedAt: null,
      items: [expect.objectContaining({ status: 'verification_failed' })],
    });
  });

  it('keeps human review separate from apply and leaves an undoable change', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;

    const decided = mem.decidePlan(planned.id, item.id, 'approve', 'The exact hygiene diff is safe.');
    expect(decided).toMatchObject({ status: 'approved' });
    expect(fs.readFileSync(page, 'utf8')).toBe(before);

    const applied = await mem.applyPlan(planned.id);
    expect(applied.plan).toMatchObject({ status: 'completed' });
    expect(applied.plan.items[0]).toMatchObject({ status: 'applied' });
    expect(fs.readFileSync(page, 'utf8')).not.toBe(before);

    const changeId = applied.plan.items[0]!.changeId!;
    await mem.undo({ change_id: changeId });
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(() => mem.supersedePlan(planned.id)).toThrow(/completed/);
  });

  it('makes keyed decision and apply retries durable without duplicating a change', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = planned.items[0]!;
    const decision = {
      idempotencyKey: 'review:ada-hygiene:r1',
    };

    const firstDecision = mem.decidePlan(
      planned.id,
      item.id,
      'approve',
      'The invented hygiene edit is safe.',
      decision,
    );
    const repeatedDecision = mem.decidePlan(
      planned.id,
      item.id,
      'approve',
      'The invented hygiene edit is safe.',
      decision,
    );
    expect(repeatedDecision.items[0]!.decision?.at).toBe(firstDecision.items[0]!.decision?.at);
    expect(() =>
      mem.decidePlan(planned.id, item.id, 'reject', 'This is a different request.', decision),
    ).toThrow(/already bound to a different maintenance request/);

    await mem.close();
    mem = await openMem(false);
    expect(
      mem.decidePlan(planned.id, item.id, 'approve', 'The invented hygiene edit is safe.', decision).items[0]!
        .decision?.at,
    ).toBe(firstDecision.items[0]!.decision?.at);

    const changesBefore = mem.changes(20).length;
    const apply = { idempotencyKey: 'apply:ada-hygiene:r1' };
    const [firstApply, concurrentRetry] = await Promise.all([
      mem.applyPlan(planned.id, apply),
      mem.applyPlan(planned.id, apply),
    ]);
    expect(firstApply.plan).toMatchObject({ status: 'completed' });
    expect(concurrentRetry).toMatchObject({ replayed: true, files: [] });
    expect(mem.changes(20)).toHaveLength(changesBefore + 1);

    await mem.close();
    mem = await openMem(false);
    const restartRetry = await mem.applyPlan(planned.id, apply);
    expect(restartRetry).toMatchObject({ replayed: true, files: [], plan: { status: 'completed' } });
    expect(mem.changes(20)).toHaveLength(changesBefore + 1);
    await expect(mem.applyPlan(planned.id, decision)).rejects.toThrow(
      /already bound to a different maintenance request/,
    );
  });

  it('resumes an apply whose durable key was claimed before a restart', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = planned.items[0]!;
    mem.decidePlan(planned.id, item.id, 'approve', 'The invented hygiene edit is safe.');

    const key = 'apply:ada-hygiene:interrupted';
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ action: 'apply', planId: planned.id, onlyItemIds: null }))
      .digest('hex');
    const database = new Database(path.join(stateDir, 'akno.db'));
    database
      .prepare(
        `INSERT INTO maintenance_action_receipts
          (idempotency_key, action, request_hash, plan_id, item_id, started_at, completed_at)
         VALUES (?, 'apply', ?, ?, NULL, ?, NULL)`,
      )
      .run(key, requestHash, planned.id, new Date().toISOString());
    database.close();

    await mem.close();
    mem = await openMem(false);
    const result = await mem.applyPlan(planned.id, { idempotencyKey: key });

    expect(result).not.toHaveProperty('replayed');
    expect(result.plan).toMatchObject({ status: 'completed' });
    const receiptDatabase = new Database(path.join(stateDir, 'akno.db'), { readonly: true });
    const receipt = receiptDatabase
      .prepare('SELECT completed_at FROM maintenance_action_receipts WHERE idempotency_key = ?')
      .get(key);
    receiptDatabase.close();
    expect(receipt).toEqual({ completed_at: expect.any(String) });
  });

  it('seals a human correction as a new reviewable revision and preserves the old diff', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const original = mem.plan(planned.id).items[0]!;
    const originalAfter = original.operations[0]?.type === 'replace' ? original.operations[0].after : '';
    const correctedAfter = originalAfter.replace('lives at', 'resides at');

    mem.decidePlan(planned.id, original.id, 'approve', 'The first proposal looked safe.');
    const revised = await mem.revisePlan(planned.id, original.id, {
      after: correctedAfter,
      reason: 'Use the clearer invented wording.',
    });

    expect(revised).toMatchObject({ status: 'awaiting_review' });
    expect(revised.items[0]).toMatchObject({
      revision: 2,
      status: 'proposed',
      decision: null,
      previousRevisions: [
        expect.objectContaining({
          revision: 1,
          status: 'approved',
          reason: 'Use the clearer invented wording.',
          decision: expect.objectContaining({ actor: 'human', outcome: 'approve' }),
        }),
      ],
      checks: [
        expect.objectContaining({ name: 'human revision scope', status: 'passed' }),
        expect.objectContaining({ name: 'human revision deterministic preflight', status: 'passed' }),
      ],
    });
    expect(mem.maintenanceDiff(planned.id, original.id)).toContain('resides at 111 Example Street');
    expect(mem.maintenanceDiff(planned.id, original.id, 1)).toContain(`${original.id} r1`);
    expect(mem.maintenanceDiff(planned.id, original.id, 1)).not.toContain('resides at 111 Example Street');
    expect(fs.readFileSync(page, 'utf8')).toBe(before);

    const database = new Database(path.join(stateDir, 'akno.db'), { readonly: true });
    const old = database
      .prepare(
        `SELECT revision, status, operations, decision_actor, decision_outcome, decision_reason, revision_reason
           FROM maintenance_item_revisions WHERE item_id = ?`,
      )
      .get(original.id);
    database.close();
    expect(old).toEqual({
      revision: 1,
      status: 'approved',
      operations: JSON.stringify(original.operations),
      decision_actor: 'human',
      decision_outcome: 'approve',
      decision_reason: 'The first proposal looked safe.',
      revision_reason: 'Use the clearer invented wording.',
    });

    await mem.close();
    mem = await openMem(false);
    expect(mem.plan(planned.id).items[0]).toMatchObject({ revision: 2, status: 'proposed' });
    expect(mem.maintenanceDiff(planned.id, original.id, 1)).toContain(`${original.id} r1`);

    mem.decidePlan(planned.id, original.id, 'approve', 'The corrected proposal is safe.');
    const applied = await mem.applyPlan(planned.id);
    expect(applied.plan.items[0]).toMatchObject({ revision: 2, status: 'applied' });
    expect(fs.readFileSync(page, 'utf8')).toContain('resides at 111 Example Street');

    const oldPayload = new Date(Date.now() - 31 * 86_400_000).toISOString();
    const retentionDatabase = new Database(path.join(stateDir, 'akno.db'));
    retentionDatabase
      .prepare('UPDATE maintenance_plans SET updated_at = ? WHERE id = ?')
      .run(oldPayload, planned.id);
    retentionDatabase.close();
    expect(mem.prunePlans().payloads.privateBytes).toBeGreaterThan(0);
    mem.prunePlans({ apply: true });
    expect(() => mem.maintenanceDiff(planned.id, original.id, 1)).toThrow(/private payload.*pruned/);
    const prunedDatabase = new Database(path.join(stateDir, 'akno.db'), { readonly: true });
    const prunedRevision = prunedDatabase
      .prepare('SELECT operations FROM maintenance_item_revisions WHERE item_id = ?')
      .get(original.id);
    prunedDatabase.close();
    expect(prunedRevision).toEqual({ operations: '[]' });
  });

  it('refuses a revision that widens path scope or fails deterministic preflight', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;

    await expect(
      mem.revisePlan(planned.id, item.id, {
        relPath: 'people/bo-winters.md',
        after: '# Bo Winters\n',
      }),
    ).rejects.toThrow(/no editable operation/);
    await expect(mem.revisePlan(planned.id, item.id, { after: '# Changed identity\n' })).rejects.toThrow(
      /revision refused/,
    );
    expect(mem.plan(planned.id).items[0]).toMatchObject({ revision: 1, status: 'proposed' });
  });

  it('refuses an approved item when its source changed after planning', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    fs.appendFileSync(page, '\nA newer note from Ada Marlow.\n');
    const newer = fs.readFileSync(page, 'utf8');

    mem.decidePlan(planned.id, item.id, 'approve', 'Approved before the newer edit arrived.');
    const result = await mem.applyPlan(planned.id);

    expect(result.plan).toMatchObject({ status: 'failed' });
    expect(result.plan.items[0]).toMatchObject({ status: 'stale' });
    expect(fs.readFileSync(page, 'utf8')).toBe(newer);
    expect(result.files).toEqual([]);
  });

  it('does not regenerate a human-rejected plan for unchanged input', async () => {
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    mem.decidePlan(planned.id, planned.items[0]!.id, 'reject', 'Leave the existing wording as written.');
    const calls = server.calls();

    const next = await mem.dream({ phase: 'curate', mode: 'review' });

    expect(next.maintenancePlan).toBeNull();
    expect(next.curated).toEqual([]);
    expect(server.calls()).toBe(calls);
  });

  it('uses an independent curator in auto mode', async () => {
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    const plan = mem.plan(report.maintenancePlan!.id);

    expect(report.maintenancePlan).toMatchObject({ mode: 'auto', status: 'completed' });
    expect(plan.items[0]).toMatchObject({
      status: 'applied',
      decision: { actor: 'curator', outcome: 'approve' },
      verification: { status: 'passed' },
    });
    expect(report.curated[0]?.action).toBe('updated');
    expect(report.verification).toMatchObject({
      status: 'passed',
      appliedItems: 1,
      affectedFiles: 1,
      checks: { appliedItems: 'passed', affectedPaths: 'passed' },
      issues: [],
    });
    expect(report.conflictRefresh).toMatchObject({
      status: 'passed',
      changedFiles: 1,
      knowledgePages: 1,
      currentPages: 1,
      stalePages: 0,
    });
    expect(report.run.status).toBe('completed');
    expect(server.calls()).toBe(3);
    expect(server.curatorCalls()).toBe(1);
  });

  it('lets the curator request one guarded revision and independently reviews the new head', async () => {
    server.curatorRevision('once');

    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    const plan = mem.plan(report.maintenancePlan!.id);

    expect(report.maintenancePlan).toMatchObject({ mode: 'auto', status: 'completed' });
    expect(plan.items[0]).toMatchObject({
      revision: 2,
      status: 'applied',
      decision: { actor: 'curator', outcome: 'approve' },
      previousRevisions: [
        expect.objectContaining({
          revision: 1,
          actor: 'curator',
          decision: expect.objectContaining({ actor: 'curator', outcome: 'revise' }),
          reason: 'Use the clearer invented wording while preserving the exact scope.',
        }),
      ],
      checks: [
        expect.objectContaining({ name: 'curator-requested revision scope', status: 'passed' }),
        expect.objectContaining({
          name: 'curator-requested revision deterministic preflight',
          status: 'passed',
        }),
      ],
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toContain(
      'resides at 111 Example Street',
    );
    expect(server.calls()).toBe(5);
    expect(server.curatorCalls()).toBe(2);
    expect(server.revisionCalls()).toBe(1);
  });

  it('blocks wrong-language curator revisions before recording a revision or changing source bytes', async () => {
    await mem.close();
    mem = await openMem(false, 'auto', { knowledgeLanguage: 'en' });
    const target = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(target, 'utf8');
    server.curatorRevision('wrong-language');
    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    const plan = mem.plan(report.maintenancePlan!.id);
    expect(plan.items[0]).toMatchObject({ revision: 1, status: 'blocked' });
    expect(plan.items[0]!.previousRevisions).toEqual([]);
    expect(server.revisionCalls()).toBe(1);
    expect(server.curatorCalls()).toBe(1);
    expect(fs.readFileSync(target, 'utf8')).toBe(before);
  });

  it('rejects another revision request after the configured bounded attempt', async () => {
    const before = fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8');
    server.curatorRevision('always');

    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    const plan = mem.plan(report.maintenancePlan!.id);

    expect(report.maintenancePlan).toMatchObject({ status: 'completed' });
    expect(plan.items[0]).toMatchObject({
      revision: 2,
      status: 'rejected',
      decision: {
        actor: 'curator',
        outcome: 'reject',
        reason: expect.stringContaining('Revision limit reached'),
      },
      previousRevisions: [
        expect.objectContaining({
          actor: 'curator',
          decision: expect.objectContaining({ outcome: 'revise' }),
        }),
      ],
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(before);
    expect(server.curatorCalls()).toBe(2);
    expect(server.revisionCalls()).toBe(1);
  });

  it('can disable automatic correction calls while retaining curator approval and rejection', async () => {
    const before = fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8');
    await mem.close();
    mem = await openMem(false, 'auto', { maxRevisionAttempts: 0 });
    server.curatorRevision('once');

    const report = await mem.dream({ phase: 'curate' });
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;

    expect(item).toMatchObject({
      revision: 1,
      status: 'rejected',
      decision: { outcome: 'reject', reason: expect.stringContaining('Revision limit reached') },
      previousRevisions: [],
    });
    expect(fs.readFileSync(path.join(root, 'people/ada-marlow.md'), 'utf8')).toBe(before);
    expect(server.curatorCalls()).toBe(1);
    expect(server.revisionCalls()).toBe(0);
  });

  it('keeps applied bytes but degrades the run when changed facts cannot be refreshed', async () => {
    server.invalidDerivation(true);

    const report = await mem.dream({ phase: 'curate', mode: 'auto' });

    expect(report.maintenancePlan?.items[0]).toMatchObject({
      status: 'applied',
      verification: { status: 'passed' },
    });
    expect(report.verification?.status).toBe('passed');
    expect(report.conflictRefresh).toMatchObject({
      status: 'degraded',
      changedFiles: 1,
      knowledgePages: 1,
      currentPages: 0,
      stalePages: 1,
    });
    expect(report.run.status).toBe('partially_completed');
    expect(report.degraded).toContainEqual(
      expect.objectContaining({ stage: 'conflicts', reason: 'derive_failed' }),
    );
    const db = new Database(mem.config.dbPath, { readonly: true });
    expect(
      db
        .prepare(
          "SELECT derived_hash IS NULL OR derived_hash != body_hash AS stale FROM pages WHERE slug = 'people/ada-marlow'",
        )
        .get(),
    ).toEqual({ stale: 1 });
    db.close();
  });

  it('enforces configured plan retention at the end of a writable dream run', async () => {
    await mem.close();
    mem = await openMem(true, undefined, {
      profile: 'autonomous',
      planRetention: { payload_days: 0, receipt_days: 180 },
    });

    const report = await mem.dream({ phase: 'curate', mode: 'auto' });
    const planId = report.maintenancePlan!.id;

    expect(report.planPrune).toMatchObject({
      applied: true,
      payloads: { plans: 1, items: 1 },
      receipts: { plans: 0, items: 0 },
    });
    expect(report.maintenancePlan?.payloadPrunedAt).toEqual(expect.any(String));
    expect(mem.plan(planId)).toMatchObject({
      status: 'completed',
      payloadPrunedAt: expect.any(String),
      items: [expect.objectContaining({ operations: [], evidence: [] })],
    });
  });

  it('lowers every autonomous class to audit for an audit invocation', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    await mem.close();
    mem = await openMem(false, undefined, { profile: 'autonomous' });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate', mode: 'audit' });

    expect(report.maintenancePlan).toMatchObject({ mode: 'audit', status: 'ready' });
    expect(report.maintenancePlan?.items[0]).toMatchObject({ policy: 'audit', status: 'proposed' });
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(server.curatorCalls()).toBe(0);
  });

  it('applies only auto items while review items remain proposed in the same plan', async () => {
    const hygienePage = path.join(root, 'people/ada-marlow.md');
    const hygieneBefore = fs.readFileSync(hygienePage, 'utf8');
    fs.mkdirSync(path.join(root, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'notes/zephyr-dashboard.md'),
      '---\ntitle: Zephyr dashboard\nakno:\n  management:\n    dream: hygiene\n---\n\n' +
        'See [[products/zephyr-manual]].\n',
    );
    fs.mkdirSync(path.join(root, 'archive'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'archive/zephyr-qx-100.md'),
      '---\ntitle: Zephyr QX-100\nakno:\n  aliases:\n    - products/zephyr-manual\n---\n\nInvented manual notes.\n',
    );
    await mem.close();
    mem = await openMem(false, undefined, {
      profile: 'autonomous',
      policies: {
        hygiene: 'review',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'off',
        contradiction: 'off',
        broken_link: 'auto',
        rule_drift: 'off',
      },
    });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const plan = mem.plan(report.maintenancePlan!.id);
    const hygiene = plan.items.find((item) => item.kind === 'hygiene')!;
    const link = plan.items.find((item) => item.kind === 'broken_link')!;

    expect(plan).toMatchObject({ mode: 'auto', status: 'awaiting_review' });
    expect(hygiene).toMatchObject({ policy: 'review', status: 'proposed', decision: null });
    expect(link).toMatchObject({
      policy: 'auto',
      status: 'applied',
      decision: { actor: 'curator', outcome: 'approve' },
    });
    expect(fs.readFileSync(hygienePage, 'utf8')).toBe(hygieneBefore);
    expect(fs.readFileSync(path.join(root, 'notes/zephyr-dashboard.md'), 'utf8')).toContain(
      '[[archive/zephyr-qx-100]]',
    );
    expect(server.curatorCalls()).toBe(1);
  });

  it('does not inspect curation classes whose policies are all off', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    await mem.close();
    mem = await openMem(false, undefined, {
      profile: 'autonomous',
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'off',
        contradiction: 'off',
        broken_link: 'off',
        rule_drift: 'off',
        adopt: 'off',
      },
    });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated).toEqual([]);
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(server.calls()).toBe(0);
  });

  it('rejects cosmetic-only synthesis and caches that completed input', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    server.cosmeticDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto');
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated).toMatchObject([
      {
        slug: 'people/ada-marlow',
        action: 'rejected',
        issues: ['synthesis rewrite is cosmetic or organizational; no material knowledge was added'],
      },
    ]);
    expect(server.calls()).toBe(1);
    expect(server.curatorCalls()).toBe(0);

    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(1);
  });

  it('caches unchanged plan-backed candidates instead of resampling them', async () => {
    server.exactDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto');
    await mem.index({ structuralOnly: true });

    const first = await mem.dream({ phase: 'curate' });
    expect(first.maintenancePlan).toBeNull();
    expect(first.curated).toMatchObject([{ slug: 'people/ada-marlow', action: 'unchanged' }]);
    expect(server.calls()).toBe(1);

    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(1);
  });

  it('uses configured auto mode inside the complete scheduled cycle', async () => {
    await mem.close();
    mem = await openMem(false, 'auto');

    const report = await mem.dream();

    expect(report.phases.map((phase) => phase.phase)).toEqual([
      'conflicts',
      'observe',
      'reflect',
      'curate',
      'adopt',
      'repair',
      'housekeeping',
    ]);
    expect(report.maintenancePlan).toMatchObject({ mode: 'auto', status: 'completed' });
    expect(report.maintenancePlan?.items[0]).toMatchObject({
      status: 'applied',
      decision: { actor: 'curator', outcome: 'approve' },
    });
    expect(report.curated[0]?.action).toBe('updated');
  });

  it('applies synthesis and its child page as one plan item and one undo', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    const before = fs.readFileSync(canonical, 'utf8');
    server.splitDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { allowSplits: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const plan = mem.plan(report.maintenancePlan!.id);
    const item = plan.items[0]!;
    const child = path.join(root, 'people/ada-marlow/history.md');

    expect(item).toMatchObject({ kind: 'split', risk: 'medium', status: 'applied' });
    expect(item.operations.map((operation) => operation.type)).toEqual(['replace', 'create']);
    expect(mem.maintenanceDiff(plan.id)).toContain('--- /dev/null');
    expect(fs.readFileSync(canonical, 'utf8')).toContain('[[people/ada-marlow/history]]');
    expect(fs.readFileSync(child, 'utf8')).toContain('Ada Marlow lives at 111 Example Street.');
    expect(mem.changes(1)[0]).toMatchObject({
      id: item.changeId,
      op: 'maintenance',
      files: [
        { relPath: 'people/ada-marlow.md', action: 'modified' },
        { relPath: 'people/ada-marlow/history.md', action: 'created' },
      ],
    });

    await mem.undo({ change_id: item.changeId! });
    expect(fs.readFileSync(canonical, 'utf8')).toBe(before);
    expect(fs.existsSync(child)).toBe(false);
  });

  it('does not merge unchanged sibling pages created by the same split', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      `---
title: Ada Marlow
akno:
  management:
    dream: synthesize
---

# Ada Marlow

## Details

<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow lives at 111 Example Street.

<!-- akno:item itm_compass v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow keeps a brass compass at Blackwater Bay.
`,
    );
    server.splitDraft(true);
    server.splitSiblingDraft(true);
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { allowSplits: true, allowMerges: true });
    await mem.index({ structuralOnly: true });

    const first = await mem.dream({ phase: 'curate' });
    const split = mem.plan(first.maintenancePlan!.id).items[0]!;
    expect(split).toMatchObject({ kind: 'split', status: 'applied' });
    expect(split.operations.filter((operation) => operation.type === 'create')).toHaveLength(2);
    const callsAfterSplit = server.calls();
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      semanticMerges: true,
      mergeFolders: ['people/ada-marlow'],
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });

    const second = await mem.dream({ phase: 'curate' });

    expect(second.maintenancePlan).toBeNull();
    expect(second.curated).toMatchObject([
      {
        action: 'rejected',
        merges: [expect.stringMatching(/^people\/ada-marlow\/(?:archive|history)$/)],
      },
    ]);
    expect(second.curated[0]?.issues.join(' ')).toMatch(
      /would reverse applied split chg_.*both sibling outputs are unchanged/,
    );
    expect(server.calls()).toBe(callsAfterSplit);
    expect(server.semanticMergeCalls()).toBe(1);

    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(callsAfterSplit);

    const evolvedSlug = second.curated[0]!.slug;
    fs.appendFileSync(
      path.join(root, `${evolvedSlug}.md`),
      '\nAda Marlow adds an independently authored brass compass record.\n',
    );
    await mem.index({ structuralOnly: true });
    const reconsidered = await mem.dream({ phase: 'curate' });
    expect(reconsidered.maintenancePlan?.items[0]).toMatchObject({ kind: 'merge', status: 'applied' });
    expect(server.calls()).toBeGreaterThan(callsAfterSplit);
  });

  it('atomically extracts a reusable subject into an independent page and converges', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(canonical, extractionSource());
    fs.mkdirSync(path.join(root, 'topics'), { recursive: true });
    const before = fs.readFileSync(canonical, 'utf8');
    server.extractDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { allowExtracts: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;
    const extracted = path.join(root, 'topics/zephyr-qx-100.md');

    expect(report.curated[0]).toMatchObject({
      action: 'updated',
      splits: [],
      extractions: ['topics/zephyr-qx-100'],
    });
    expect(item).toMatchObject({ kind: 'extract', risk: 'medium', status: 'applied' });
    expect(item.operations.map((operation) => operation.type)).toEqual(['replace', 'create']);
    expect(fs.readFileSync(canonical, 'utf8')).toContain(
      '<!-- akno:extract target="topics/zephyr-qx-100" -->',
    );
    expect(fs.readFileSync(canonical, 'utf8')).toContain('[[topics/zephyr-qx-100]]');
    const extractedBody = fs.readFileSync(extracted, 'utf8');
    expect(extractedBody).toContain('Ada Marlow keeps the Zephyr QX-100 near Blackwater Bay.');
    expect(extractedBody).toContain('Extracted from [[people/ada-marlow]].');
    expect(extractedBody).not.toContain('about:');
    expect(
      server
        .userMessages()
        .some(
          (message) =>
            message.includes('"extracts"') && message.includes('Extracted from [[people/ada-marlow]].'),
        ),
    ).toBe(true);
    expect(mem.changes(1)[0]).toMatchObject({
      id: item.changeId,
      op: 'maintenance',
      files: [
        { relPath: 'people/ada-marlow.md', action: 'modified' },
        { relPath: 'topics/zephyr-qx-100.md', action: 'created' },
      ],
    });

    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);

    await mem.undo({ change_id: item.changeId! });
    expect(fs.readFileSync(canonical, 'utf8')).toBe(before);
    expect(fs.existsSync(extracted)).toBe(false);
  });

  it('rejects an extraction that does not select an exact eligible source heading', async () => {
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), extractionSource());
    fs.mkdirSync(path.join(root, 'topics'), { recursive: true });
    server.extractDraft(true);
    server.invalidExtractionHeading(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowExtracts: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated[0]?.action).toBe('rejected');
    expect(report.curated[0]?.issues.join(' ')).toMatch(
      /source_heading is not one exact eligible source section/,
    );
    expect(server.calls()).toBe(1);
  });

  it('rejects an extraction outside the supplied folder taxonomy', async () => {
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), extractionSource());
    fs.mkdirSync(path.join(root, 'topics'), { recursive: true });
    server.extractDraft(true);
    server.invalidExtractionTarget(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowExtracts: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated[0]?.action).toBe('rejected');
    expect(report.curated[0]?.issues.join(' ')).toMatch(/not an allowed knowledge folder/);
    expect(server.calls()).toBe(1);
  });

  it('rejects moving a heading that an incoming link addresses', async () => {
    fs.writeFileSync(path.join(root, 'people/ada-marlow.md'), extractionSource());
    fs.mkdirSync(path.join(root, 'topics'), { recursive: true });
    fs.mkdirSync(path.join(root, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'notes/equipment-reference.md'),
      '# Equipment reference\n\nSee [[people/ada-marlow#Equipment]].\n',
    );
    server.extractDraft(true);
    await mem.close();
    mem = await openMem(false, undefined, { allowExtracts: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.curated[0]?.action).toBe('rejected');
    expect(report.curated[0]?.issues).toContain(
      'an incoming link targets a heading that the extraction would move',
    );
    expect(server.calls()).toBe(1);
  });

  it('makes the whole extraction stale when its destination appears before apply', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(canonical, extractionSource());
    fs.mkdirSync(path.join(root, 'topics'), { recursive: true });
    const before = fs.readFileSync(canonical, 'utf8');
    server.extractDraft(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowExtracts: true });
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = planned.items[0]!;
    const target = path.join(root, 'topics/zephyr-qx-100.md');
    fs.writeFileSync(target, '# A separately authored topic\n');
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply only if the destination remains available.');

    const result = await mem.applyPlan(planned.id);

    expect(result.plan.items[0]).toMatchObject({ kind: 'extract', status: 'stale' });
    expect(fs.readFileSync(canonical, 'utf8')).toBe(before);
    expect(fs.readFileSync(target, 'utf8')).toBe('# A separately authored topic\n');
    expect(result.files).toEqual([]);
  });

  it('atomically merges an exact-alias duplicate, rewrites inbound links, and converges', async () => {
    const paths = writeMergeFixture();
    const before = Object.fromEntries(
      Object.entries(paths).map(([key, file]) => [key, fs.readFileSync(file, 'utf8')]),
    );
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { allowMerges: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;

    expect(report.curated).toMatchObject([
      {
        slug: 'people/ada-marlow',
        action: 'updated',
        merges: ['people/ada-field-notes'],
        issues: [],
      },
    ]);
    expect(item).toMatchObject({ kind: 'merge', risk: 'high', status: 'applied' });
    expect(item.operations.map((operation) => operation.type)).toEqual(['replace', 'replace', 'delete']);
    expect(item.evidence).toContainEqual(
      expect.objectContaining({
        type: 'page',
        source: 'people/ada-field-notes',
        relationship: 'identity',
      }),
    );
    expect(mem.maintenanceDiff(item.planId)).toContain('+++ /dev/null');
    const canonical = fs.readFileSync(paths.canonical, 'utf8');
    expect(canonical).toContain('- people/ada-field-notes');
    expect(canonical).toContain('- "Ada field notes"');
    expect(canonical).toContain('Ada Marlow tests the Zephyr QX-100 at Blackwater Bay.');
    expect(fs.existsSync(paths.duplicate)).toBe(false);
    expect(fs.readFileSync(paths.inbound, 'utf8')).toContain(
      '[[people/ada-marlow#Equipment|Ada’s equipment notes]]',
    );
    expect(mem.changes(1)[0]).toMatchObject({
      id: item.changeId,
      op: 'maintenance',
      files: [
        { relPath: 'people/ada-marlow.md', action: 'modified' },
        { relPath: 'people/bo-winters.md', action: 'modified' },
        { relPath: 'people/ada-field-notes.md', action: 'deleted' },
      ],
    });

    const calls = server.calls();
    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(calls);

    await mem.undo({ change_id: item.changeId! });
    expect(fs.readFileSync(paths.canonical, 'utf8')).toBe(before.canonical);
    expect(fs.readFileSync(paths.duplicate, 'utf8')).toBe(before.duplicate);
    expect(fs.readFileSync(paths.inbound, 'utf8')).toBe(before.inbound);
  });

  it('blocks an already-sealed merge when current split provenance appears before apply', async () => {
    const paths = writeMergeFixture();
    const canonicalBefore = fs.readFileSync(paths.canonical, 'utf8');
    const duplicateBefore = fs.readFileSync(paths.duplicate, 'utf8');
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowMerges: true });
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate' })).maintenancePlan!;
    const item = planned.items[0]!;
    const db = new Database(mem.config.dbPath);
    db.prepare(
      `INSERT INTO changes(id, at, actor, op, summary, status)
       VALUES (?, ?, 'agent', 'maintenance', 'maintenance split: people/ada-records', 'applied')`,
    ).run('chg_prior_split', new Date().toISOString());
    const insertFile = db.prepare(
      `INSERT INTO change_files(change_id, ord, rel_path, action, before, after, snapshot, moved_to)
       VALUES ('chg_prior_split', ?, ?, ?, ?, ?, NULL, NULL)`,
    );
    insertFile.run(0, 'people/ada-records.md', 'modified', '# Before\n', '# After\n');
    insertFile.run(1, 'people/ada-marlow.md', 'created', null, canonicalBefore);
    insertFile.run(2, 'people/ada-field-notes.md', 'created', null, duplicateBefore);
    db.close();
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply only if this is not an immediate inverse.');

    const result = await mem.applyPlan(planned.id);

    expect(result.files).toEqual([]);
    expect(result.plan.items[0]).toMatchObject({
      kind: 'merge',
      status: 'blocked',
      statusCode: 'inverse_transformation',
    });
    expect(result.plan.items[0]?.statusReason).toMatch(/would reverse applied split chg_prior_split/);
    expect(fs.readFileSync(paths.canonical, 'utf8')).toBe(canonicalBefore);
    expect(fs.readFileSync(paths.duplicate, 'utf8')).toBe(duplicateBefore);
  });

  it('discovers an identity-backed merge from exact graph subjects without an authored alias', async () => {
    const paths = writeGraphSubjectMergeFixture();
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });
    await mem.index({ structuralOnly: true });
    seedGraphSubjectFacts(mem.config.dbPath, 'people/ada-marlow-notes');
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;

    expect(report.curated).toMatchObject([
      {
        slug: 'people/ada-marlow',
        action: 'updated',
        merges: ['people/ada-marlow-notes'],
        issues: [],
      },
    ]);
    expect(item).toMatchObject({ kind: 'merge', risk: 'high', status: 'applied' });
    expect(item.evidence).toContainEqual(
      expect.objectContaining({
        source: 'people/ada-marlow-notes',
        relationship: 'identity',
        details: [expect.stringMatching(/2 distinct current attributes resolved exactly/)],
      }),
    );
    expect(fs.readFileSync(paths.canonical, 'utf8')).toContain(
      'Ada Marlow calibrates the Zephyr QX-100 at Blackwater Bay.',
    );
    expect(fs.existsSync(paths.duplicate)).toBe(false);
    expect(server.curatorCalls()).toBe(1);
  });

  it('routes a qualified semantic candidate through every existing merge guard', async () => {
    const paths = writeSemanticMergeFixture();
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      semanticMerges: true,
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;

    expect(report.curated).toMatchObject([
      {
        slug: 'people/ada-marlow',
        action: 'updated',
        merges: ['people/ada-marlow-reference'],
        issues: [],
      },
    ]);
    expect(item).toMatchObject({ kind: 'merge', risk: 'high', status: 'applied' });
    expect(item.checks).toContainEqual({
      name: 'qualified semantic classifier selected a same-subject candidate',
      status: 'passed',
    });
    expect(item.evidence).toContainEqual(
      expect.objectContaining({
        source: 'people/ada-marlow-reference',
        relationship: 'identity',
        details: [expect.stringMatching(/semantic-merge-candidate-v1 classified the complete pages/)],
      }),
    );
    expect(fs.readFileSync(paths.canonical, 'utf8')).toContain('Ada Marlow keeps a brass compass.');
    expect(fs.existsSync(paths.duplicate)).toBe(false);
    // The verified write schedules ordinary derived indexing concurrently. Its embedding request
    // may begin before this assertion; the run receipt below isolates semantic discovery exactly.
    expect(server.embeddingCalls()).toBeGreaterThanOrEqual(1);
    expect(server.semanticMergeCalls()).toBe(1);
    expect(server.curatorCalls()).toBe(1);
    expect(report.semanticMerge).toEqual({
      pagesConsidered: 2,
      pagesPrepared: 2,
      pagesSkipped: 0,
      embeddingCacheHits: 0,
      embeddingInputs: 2,
      embeddingCalls: 1,
      pairsCompared: 1,
      prefilteredPairs: 1,
      classifierCandidates: 1,
      classifierCacheHits: 0,
      classifierCalls: 1,
      qualifiedPairs: 1,
    });
    expect(report.run.semanticMerge).toEqual(report.semanticMerge);
    expect(mem.maintenanceStatus({ runId: report.run.id }).runs[0]?.semanticMerge).toEqual(
      report.semanticMerge,
    );
  });

  it('caches an unchanged semantic rejection without retaining model rationale', async () => {
    const paths = writeSemanticMergeFixture();
    server.semanticMergeOutcome('keep_separate');
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      semanticMerges: true,
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });
    await mem.index({ structuralOnly: true });

    const first = await mem.dream({ phase: 'curate' });
    const second = await mem.dream({ phase: 'curate' });
    expect(first.maintenancePlan).toBeNull();
    expect(second.maintenancePlan).toBeNull();
    expect(server.embeddingCalls()).toBe(1);
    expect(server.semanticMergeCalls()).toBe(1);
    expect(second.semanticMerge).toMatchObject({
      embeddingCacheHits: 2,
      embeddingInputs: 0,
      embeddingCalls: 0,
      classifierCacheHits: 1,
      classifierCalls: 0,
      qualifiedPairs: 0,
    });

    const db = new Database(mem.config.dbPath);
    expect(db.prepare('SELECT outcome FROM semantic_merge_verdicts').all()).toEqual([
      { outcome: 'keep_separate' },
    ]);
    const columns = db.pragma('table_info(semantic_merge_verdicts)') as { name: string }[];
    expect(columns.map((column) => column.name)).not.toContain('reason');
    const embeddingColumns = db.pragma('table_info(semantic_merge_embeddings)') as { name: string }[];
    expect(embeddingColumns.map((column) => column.name)).not.toEqual(
      expect.arrayContaining(['slug', 'title', 'content', 'reason', 'rationale']),
    );
    expect(db.prepare('SELECT count(*) AS count FROM semantic_merge_embeddings').get()).toEqual({ count: 2 });
    db.close();

    fs.appendFileSync(paths.duplicate, '\nA new durable reference field.\n');
    await mem.index({ structuralOnly: true });
    const changed = await mem.dream({ phase: 'curate' });
    expect(changed.semanticMerge).toMatchObject({
      embeddingCacheHits: 1,
      embeddingInputs: 1,
      embeddingCalls: 1,
      classifierCacheHits: 0,
      classifierCalls: 1,
    });
    expect(server.embeddingCalls()).toBe(2);
    expect(server.semanticMergeCalls()).toBe(2);

    fs.writeFileSync(
      paths.duplicate,
      fs
        .readFileSync(paths.duplicate, 'utf8')
        .replace('title: Ada Marlow reference', 'title: Ada Marlow personal reference'),
    );
    await mem.index({ structuralOnly: true });
    const renamed = await mem.dream({ phase: 'curate' });
    expect(renamed.semanticMerge).toMatchObject({
      embeddingCacheHits: 2,
      embeddingInputs: 0,
      embeddingCalls: 0,
      classifierCacheHits: 0,
      classifierCalls: 1,
    });
    expect(server.embeddingCalls()).toBe(2);
    expect(server.semanticMergeCalls()).toBe(3);

    const retained = new Database(mem.config.dbPath);
    expect(retained.prepare('SELECT count(*) AS count FROM semantic_merge_embeddings').get()).toEqual({
      count: 2,
    });
    expect(retained.prepare('SELECT count(*) AS count FROM semantic_merge_verdicts').get()).toEqual({
      count: 1,
    });
    retained.close();
  });

  it('reports semantic embedding failure as typed dream degradation', async () => {
    writeSemanticMergeFixture();
    server.embeddingFailure(true);
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      semanticMerges: true,
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.degraded).toContainEqual({
      stage: 'curate',
      reason: 'embedding_failed',
      failure: 'request_failed',
      occurrences: 1,
    });
    expect(report.semanticMerge).toMatchObject({ embeddingInputs: 2, embeddingCalls: 1 });
  });

  it('does not treat one exact graph attribute as merge identity', async () => {
    writeGraphSubjectMergeFixture();
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });
    await mem.index({ structuralOnly: true });
    seedGraphSubjectFacts(mem.config.dbPath, 'people/ada-marlow-notes', 1);
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated).toEqual([]);
    expect(server.calls()).toBe(0);
  });

  it('does not use exact graph attributes when the candidate title omits part of the identity', async () => {
    writeGraphSubjectMergeFixture('Ada field notes');
    await mem.close();
    mem = await openMem(false, 'auto', {
      allowMerges: true,
      policies: {
        hygiene: 'off',
        synthesis: 'off',
        split: 'off',
        extract: 'off',
        merge: 'auto',
      },
    });
    await mem.index({ structuralOnly: true });
    seedGraphSubjectFacts(mem.config.dbPath, 'people/ada-marlow-notes');
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated).toEqual([]);
    expect(server.calls()).toBe(0);
  });

  it('refuses a merge when an inbound page does not permit synthesis writes', async () => {
    const paths = writeMergeFixture();
    fs.writeFileSync(
      paths.inbound,
      '# Bo Winters\n\nSee [[people/ada-field-notes#Equipment|Ada’s equipment notes]].\n',
    );
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { allowMerges: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated).toMatchObject([
      {
        slug: 'people/ada-marlow',
        action: 'rejected',
        merges: ['people/ada-field-notes'],
      },
    ]);
    expect(report.curated[0]?.issues.join(' ')).toMatch(/not opted in to synthesis link updates/);
    expect(server.calls()).toBe(0);
    expect(fs.existsSync(paths.duplicate)).toBe(true);

    expect((await mem.dream({ phase: 'curate' })).curated).toEqual([]);
    expect(server.calls()).toBe(0);
  });

  it('rejects a merge draft that drops one unique authored line before verification', async () => {
    const paths = writeMergeFixture();
    server.mergeDraft(true);
    server.lossyMergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { allowMerges: true });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.maintenancePlan).toBeNull();
    expect(report.curated[0]).toMatchObject({
      slug: 'people/ada-marlow',
      action: 'rejected',
      merges: ['people/ada-field-notes'],
    });
    expect(report.curated[0]?.issues.join(' ')).toMatch(/preserve every unique authored line/);
    expect(server.calls()).toBe(1);
    expect(fs.existsSync(paths.duplicate)).toBe(true);
  });

  it('makes the whole merge stale when the duplicate changes before apply', async () => {
    const paths = writeMergeFixture();
    const canonicalBefore = fs.readFileSync(paths.canonical, 'utf8');
    const inboundBefore = fs.readFileSync(paths.inbound, 'utf8');
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowMerges: true });
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = planned.items[0]!;
    fs.appendFileSync(paths.duplicate, '\nA newer invented calibration note.\n');
    const duplicateNewer = fs.readFileSync(paths.duplicate, 'utf8');
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply only if every merge input remains unchanged.');

    const result = await mem.applyPlan(planned.id);

    expect(result.plan.items[0]).toMatchObject({ kind: 'merge', status: 'stale' });
    expect(result.files).toEqual([]);
    expect(fs.readFileSync(paths.canonical, 'utf8')).toBe(canonicalBefore);
    expect(fs.readFileSync(paths.inbound, 'utf8')).toBe(inboundBefore);
    expect(fs.readFileSync(paths.duplicate, 'utf8')).toBe(duplicateNewer);
  });

  it('seals linked evidence into a high-risk synthesis decision', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'evidence/ada-interview.md'),
      `---
title: Ada interview
akno:
  role: source
  about:
    - people/ada-marlow
---

An invented interview record.
`,
    );
    server.synthesisDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto');
    await mem.index({ structuralOnly: true });
    const db = new Database(mem.config.dbPath);
    db.prepare('UPDATE pages SET summary = ?, derived_hash = body_hash WHERE slug = ?').run(
      'Ada Marlow maintains a brass compass collection.',
      'evidence/ada-interview',
    );
    db.close();

    const report = await mem.dream({ phase: 'curate' });
    const item = mem.plan(report.maintenancePlan!.id).items[0]!;

    expect(item).toMatchObject({ kind: 'synthesis', risk: 'high', status: 'applied' });
    expect(item.operations).toHaveLength(1);
    expect(item.evidence).toContainEqual(
      expect.objectContaining({
        type: 'page',
        source: 'evidence/ada-interview',
        relationship: 'about',
        details: ['Ada Marlow maintains a brass compass collection.'],
      }),
    );
    expect(fs.readFileSync(canonical, 'utf8')).toContain('brass compass collection');
    expect(server.curatorCalls()).toBe(1);
    expect(
      server
        .userMessages()
        .some(
          (message) =>
            message.includes('"item"') &&
            message.includes('Ada Marlow maintains a brass compass collection.'),
        ),
    ).toBe(true);
  });

  it('completes synthesis and full-run verification while skipping source-folder adoption', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'evidence/ada-interview.md'),
      '---\ntitle: Ada interview\nakno:\n  about:\n    - people/ada-marlow\n---\n\nAda Marlow maintains a brass compass collection.\n',
    );
    const orphan = path.join(root, 'evidence/vulpine-note.txt');
    const source = 'The Zephyr QX-100 warranty lasts 1111 days.\n';
    fs.writeFileSync(orphan, source);
    server.synthesisDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { folders: { 'evidence/**': { role: 'source' } } });
    await mem.index({});

    const report = await mem.dream();

    expect(report.curated).toContainEqual(
      expect.objectContaining({ slug: 'people/ada-marlow', mode: 'synthesize', action: 'updated' }),
    );
    expect(report.adopted).toMatchObject([{ slug: 'evidence/vulpine-note', action: 'skipped' }]);
    expect(report.run).toMatchObject({ status: 'completed', verification: { status: 'passed' } });
    expect(fs.readFileSync(canonical, 'utf8')).toContain('brass compass collection');
    expect(server.curatorCalls()).toBe(1);
    expect(fs.existsSync(path.join(root, 'evidence/vulpine-note.md'))).toBe(false);
    expect(fs.readFileSync(orphan, 'utf8')).toBe(source);
    const calls = server.calls();

    const repeated = await mem.dream();
    expect(repeated.run).toMatchObject({ status: 'completed', verification: { status: 'passed' } });
    expect(repeated.adopted).toMatchObject([{ action: 'skipped' }]);
    expect(repeated.curated).toEqual([]);
    expect(server.calls()).toBe(calls);
    expect(mem.maintenanceStatus().recovery).toEqual({
      automaticApply: 'available',
      profile: null,
      transforms: [],
    });
  });

  it('makes synthesis stale when linked evidence bytes change before apply', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
    const evidence = path.join(root, 'evidence/ada-interview.md');
    fs.writeFileSync(
      evidence,
      `---
title: Ada interview
akno:
  role: source
  about:
    - people/ada-marlow
---

An invented interview record.
`,
    );
    server.synthesisDraft(true);
    await mem.close();
    mem = await openMem(false, 'review');
    await mem.index({ structuralOnly: true });
    const db = new Database(mem.config.dbPath);
    db.prepare('UPDATE pages SET summary = ? WHERE slug = ?').run(
      'Ada Marlow maintains a brass compass collection.',
      'evidence/ada-interview',
    );
    db.close();
    const before = fs.readFileSync(canonical, 'utf8');
    const planned = (await mem.dream({ phase: 'curate' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    fs.appendFileSync(evidence, '\nAn invented correction arrived after planning.\n');

    mem.decidePlan(planned.id, item.id, 'approve', 'Apply only against unchanged linked evidence.');
    const result = await mem.applyPlan(planned.id);

    expect(item.evidence).toContainEqual(
      expect.objectContaining({
        source: 'evidence/ada-interview',
        sourceRelPath: 'evidence/ada-interview.md',
        sourceHash: expect.any(String),
      }),
    );
    expect(result.plan.items[0]).toMatchObject({ kind: 'synthesis', status: 'stale' });
    expect(result.files).toEqual([]);
    expect(fs.readFileSync(canonical, 'utf8')).toBe(before);
  });

  it('composes reciprocal synthesis drafts into one exact atomic item', async () => {
    const paths = writeCompositionFixture();
    const before = {
      ada: fs.readFileSync(paths.ada, 'utf8'),
      bo: fs.readFileSync(paths.bo, 'utf8'),
    };
    server.crossPageDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto');
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });
    const plan = mem.plan(report.maintenancePlan!.id);
    const item = plan.items[0]!;

    expect(plan).toMatchObject({
      status: 'completed',
      summary: 'curate: 2 transformations in 1 atomic item',
    });
    expect(plan.items).toHaveLength(1);
    expect(item).toMatchObject({
      kind: 'synthesis',
      status: 'applied',
      componentCount: 2,
      verification: { status: 'passed' },
    });
    expect(item.operations).toHaveLength(2);
    expect(item.evidence.filter((entry) => entry.type === 'component')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'people/ada-marlow', fingerprint: expect.any(String) }),
        expect.objectContaining({ source: 'people/bo-winters', fingerprint: expect.any(String) }),
      ]),
    );
    expect(report.curated).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slug: 'people/ada-marlow', action: 'updated' }),
        expect.objectContaining({ slug: 'people/bo-winters', action: 'updated' }),
      ]),
    );
    expect(report.budget.used).toMatchObject({ items: 2, filesChanged: 2, highRiskItems: 2 });
    expect(server.curatorCalls()).toBe(1);
    expect(fs.readFileSync(paths.ada, 'utf8')).toContain('Bo Winters files');
    expect(fs.readFileSync(paths.bo, 'utf8')).toContain('Ada Marlow calibrates');

    await mem.undo({ change_id: item.changeId! });
    expect(fs.readFileSync(paths.ada, 'utf8')).toBe(before.ada);
    expect(fs.readFileSync(paths.bo, 'utf8')).toBe(before.bo);
  });

  it('caches rejection for every component of a composed item', async () => {
    const paths = writeCompositionFixture();
    const before = {
      ada: fs.readFileSync(paths.ada, 'utf8'),
      bo: fs.readFileSync(paths.bo, 'utf8'),
    };
    server.crossPageDraft(true);
    await mem.close();
    mem = await openMem(false, 'review');
    await mem.index({ structuralOnly: true });

    const first = await mem.dream({ phase: 'curate' });
    const item = mem.plan(first.maintenancePlan!.id).items[0]!;
    expect(item.componentCount).toBe(2);
    mem.decidePlan(first.maintenancePlan!.id, item.id, 'reject', 'The invented composition is too broad.');
    const calls = server.calls();

    const repeated = await mem.dream({ phase: 'curate' });

    expect(repeated.maintenancePlan).toBeNull();
    expect(server.calls()).toBe(calls);
    expect(fs.readFileSync(paths.ada, 'utf8')).toBe(before.ada);
    expect(fs.readFileSync(paths.bo, 'utf8')).toBe(before.bo);
  });

  it('reserves composed risk and item budgets without partially writing', async () => {
    const paths = writeCompositionFixture();
    const before = {
      ada: fs.readFileSync(paths.ada, 'utf8'),
      bo: fs.readFileSync(paths.bo, 'utf8'),
    };
    server.crossPageDraft(true);
    await mem.close();
    mem = await openMem(false, 'auto', { limits: { max_high_risk_items: 1 } });
    await mem.index({ structuralOnly: true });

    const report = await mem.dream({ phase: 'curate' });

    expect(report.run).toMatchObject({
      status: 'partially_completed',
      budget: { used: { items: 0, filesChanged: 0, highRiskItems: 0 }, deferredItems: 1 },
    });
    expect(report.maintenancePlan!.items[0]).toMatchObject({
      status: 'proposed',
      statusCode: 'budget_exhausted',
      componentCount: 2,
    });
    expect(fs.readFileSync(paths.ada, 'utf8')).toBe(before.ada);
    expect(fs.readFileSync(paths.bo, 'utf8')).toBe(before.bo);
  });

  it('restores and reapplies an interrupted partial composition as one item', async () => {
    const paths = writeCompositionFixture();
    const before = {
      ada: fs.readFileSync(paths.ada, 'utf8'),
      bo: fs.readFileSync(paths.bo, 'utf8'),
    };
    server.crossPageDraft(true);
    await mem.close();
    mem = await openMem(false, 'review');
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    mem.decidePlan(planned.id, item.id, 'approve', 'Exercise exact composition crash recovery.');
    const db = new Database(mem.config.dbPath);
    db.prepare("UPDATE maintenance_items SET status = 'applying', policy = 'auto' WHERE id = ?").run(item.id);
    db.prepare("UPDATE maintenance_plans SET mode = 'auto' WHERE id = ?").run(planned.id);
    db.close();
    const first = item.operations[0]!;
    if (first.type === 'delete') throw new Error('invented composition unexpectedly deletes');
    fs.writeFileSync(path.join(root, first.relPath), first.after);
    await mem.close();
    mem = await openMem(false, 'auto');

    const recovered = await mem.dream({ phase: 'curate' });
    const recoveredItem = recovered.maintenancePlan!.items[0]!;

    expect(recoveredItem).toMatchObject({
      status: 'applied',
      componentCount: 2,
      verification: { status: 'passed' },
    });
    expect(fs.readFileSync(paths.ada, 'utf8')).toContain('Bo Winters files');
    expect(fs.readFileSync(paths.bo, 'utf8')).toContain('Ada Marlow calibrates');
    expect(mem.changes().filter((change) => change.op === 'maintenance')).toHaveLength(1);

    await mem.undo({ change_id: recoveredItem.changeId! });
    expect(fs.readFileSync(paths.ada, 'utf8')).toBe(before.ada);
    expect(fs.readFileSync(paths.bo, 'utf8')).toBe(before.bo);
  });

  it('makes a whole split item stale when its child target appears before apply', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    const before = fs.readFileSync(canonical, 'utf8');
    server.splitDraft(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowSplits: true });
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    const child = path.join(root, 'people/ada-marlow/history.md');
    fs.mkdirSync(path.dirname(child), { recursive: true });
    fs.writeFileSync(child, '# A separately authored history\n');
    mem.decidePlan(planned.id, item.id, 'approve', 'Apply only if every planned path is still available.');

    const result = await mem.applyPlan(planned.id);

    expect(result.plan.items[0]).toMatchObject({ status: 'stale' });
    expect(fs.readFileSync(canonical, 'utf8')).toBe(before);
    expect(fs.readFileSync(child, 'utf8')).toBe('# A separately authored history\n');
    expect(result.files).toEqual([]);
  });

  it('lets autonomous dream recover an interrupted exact write after restart', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    mem.decidePlan(planned.id, item.id, 'approve', 'The hygiene edit is safe.');

    const db = new Database(mem.config.dbPath);
    db.prepare("UPDATE maintenance_items SET status = 'applying', policy = 'auto' WHERE id = ?").run(item.id);
    db.prepare("UPDATE maintenance_plans SET mode = 'auto' WHERE id = ?").run(planned.id);
    db.close();
    fs.writeFileSync(page, item.operations[0]!.after);
    await mem.close();
    mem = await openMem(false, 'auto');

    const recovered = await mem.dream({ phase: 'curate', mode: 'auto' });
    expect(recovered.maintenancePlan).toMatchObject({ status: 'completed' });
    expect(recovered.maintenancePlan?.items[0]).toMatchObject({
      status: 'applied',
      verification: { status: 'passed' },
    });
    expect(mem.changes().filter((change) => change.op === 'maintenance')).toHaveLength(1);

    await mem.undo({ change_id: recovered.maintenancePlan!.items[0]!.changeId! });
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
  });

  it('restores and reapplies an interrupted partial split as one item', async () => {
    const canonical = path.join(root, 'people/ada-marlow.md');
    fs.writeFileSync(
      canonical,
      fs.readFileSync(canonical, 'utf8').replace('dream: hygiene', 'dream: synthesize'),
    );
    const before = fs.readFileSync(canonical, 'utf8');
    server.splitDraft(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowSplits: true });
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    mem.decidePlan(planned.id, item.id, 'approve', 'The complete split is safe.');
    const db = new Database(mem.config.dbPath);
    db.prepare("UPDATE maintenance_items SET status = 'applying', policy = 'auto' WHERE id = ?").run(item.id);
    db.prepare("UPDATE maintenance_plans SET mode = 'auto' WHERE id = ?").run(planned.id);
    db.close();
    fs.writeFileSync(canonical, item.operations[0]!.after);
    await mem.close();
    mem = await openMem(false, 'auto', { allowSplits: true });

    const recovered = await mem.dream({ phase: 'curate' });
    const child = path.join(root, 'people/ada-marlow/history.md');

    expect(recovered.maintenancePlan).toMatchObject({ status: 'completed' });
    expect(recovered.maintenancePlan?.items[0]).toMatchObject({ status: 'applied' });
    expect(fs.readFileSync(canonical, 'utf8')).toContain('[[people/ada-marlow/history]]');
    expect(fs.existsSync(child)).toBe(true);
    expect(mem.changes().filter((change) => change.op === 'maintenance')).toHaveLength(1);

    await mem.undo({ change_id: recovered.maintenancePlan!.items[0]!.changeId! });
    expect(fs.readFileSync(canonical, 'utf8')).toBe(before);
    expect(fs.existsSync(child)).toBe(false);
  });

  it('recovers a fully written merge that was interrupted before journalling', async () => {
    const paths = writeMergeFixture();
    const before = Object.fromEntries(
      Object.entries(paths).map(([key, file]) => [key, fs.readFileSync(file, 'utf8')]),
    );
    server.mergeDraft(true);
    await mem.close();
    mem = await openMem(false, 'review', { allowMerges: true });
    await mem.index({ structuralOnly: true });

    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    mem.decidePlan(planned.id, item.id, 'approve', 'Exercise exact merge crash recovery.');
    const db = new Database(mem.config.dbPath);
    db.prepare("UPDATE maintenance_items SET status = 'applying', policy = 'auto' WHERE id = ?").run(item.id);
    db.prepare("UPDATE maintenance_plans SET mode = 'auto' WHERE id = ?").run(planned.id);
    db.close();
    for (const operation of item.operations) {
      const target = path.join(root, operation.relPath);
      if (operation.type === 'delete') fs.rmSync(target);
      else fs.writeFileSync(target, operation.after);
    }
    await mem.close();
    mem = await openMem(false, 'auto', { allowMerges: true });

    const recovered = await mem.dream({ phase: 'curate' });

    expect(recovered.maintenancePlan).toMatchObject({ status: 'completed' });
    expect(recovered.maintenancePlan?.items[0]).toMatchObject({
      kind: 'merge',
      status: 'applied',
      verification: { status: 'passed' },
    });
    expect(mem.changes().filter((change) => change.op === 'maintenance')).toHaveLength(1);
    expect(fs.existsSync(paths.duplicate)).toBe(false);

    await mem.undo({ change_id: recovered.maintenancePlan!.items[0]!.changeId! });
    expect(fs.readFileSync(paths.canonical, 'utf8')).toBe(before.canonical);
    expect(fs.readFileSync(paths.duplicate, 'utf8')).toBe(before.duplicate);
    expect(fs.readFileSync(paths.inbound, 'utf8')).toBe(before.inbound);
  });

  it('rolls a journaled write back when post-apply verification fails', async () => {
    const page = path.join(root, 'people/ada-marlow.md');
    const before = fs.readFileSync(page, 'utf8');
    const planned = (await mem.dream({ phase: 'curate', mode: 'review' })).maintenancePlan!;
    const item = mem.plan(planned.id).items[0]!;
    await mem.close();
    mem = await openMem(false, undefined, { folders: { 'people/**': { role: 'ignored' } } });

    mem.decidePlan(planned.id, item.id, 'approve', 'Exercise the post-write verifier.');
    const result = await mem.applyPlan(planned.id);

    expect(result.plan.items[0]).toMatchObject({
      status: 'verification_failed',
      verification: { status: 'rolled_back' },
    });
    expect(fs.readFileSync(page, 'utf8')).toBe(before);
    expect(mem.changes(1)[0]).toMatchObject({ status: 'undone' });
  });
});

describe('curation link integrity', () => {
  it('preserves supplied targets and allows resolvable wikilinks', () => {
    const before = '[Source](https://example.test/original)\n[[travel/rome]]\n';
    const after = `${before}See [[people/ada-marlow]].\n`;
    expect(linkIssuesForTesting(before, after, 'wiki/rome', ['travel/rome', 'people/ada-marlow'])).toEqual(
      [],
    );
  });

  it('rejects changed URLs, new relative paths and unresolved wikilinks', () => {
    const issues = linkIssuesForTesting(
      '[Source](https://example.test/original)\n',
      '[Source](https://example.test/invented)\n[Trip](../../travel/rome)\n[[missing/page]]\n',
      'wiki/sightseeings/rome/place',
      [],
    );
    expect(issues.join('\n')).toMatch(/existing Markdown link target was removed or changed/);
    expect(issues.join('\n')).toMatch(/new external URL was invented/);
    expect(issues.join('\n')).toMatch(/new internal Markdown link target is not allowed/);
    expect(issues.join('\n')).toMatch(/new wikilink does not resolve/);
  });
});

async function openMem(
  write: boolean,
  mode?: MaintenanceMode,
  options: {
    knowledgeLanguage?: 'en';
    allowSplits?: boolean;
    allowExtracts?: boolean;
    allowMerges?: boolean;
    semanticMerges?: boolean;
    mergeFolders?: string[];
    folders?: Record<
      string,
      { role: 'knowledge' | 'source' | 'inference' | 'ignored'; remember?: 'integrate' | 'deny' }
    >;
    profile?: MaintenanceProfile;
    policies?: Partial<Record<MaintenanceTransform, MaintenancePolicy>>;
    limits?: {
      max_items?: number;
      max_files_changed?: number;
      max_bytes_written?: number;
      max_high_risk_items?: number;
    };
    planRetention?: { payload_days?: number; receipt_days?: number };
    maxRevisionAttempts?: number;
  } = {},
): Promise<Akno> {
  const profile =
    options.profile ??
    (mode === 'auto'
      ? 'autonomous'
      : mode === 'audit' || mode === 'review'
        ? mode
        : write
          ? 'autonomous'
          : 'audit');
  return open({
    aknoPath: root,
    stateDir,
    isolated: true,
    actor: 'agent',
    overrides: {
      akno_path: root,
      state_dir: stateDir,
      ...(options.knowledgeLanguage ? { knowledge_language: options.knowledgeLanguage } : {}),
      providers: { stub: { base_url: server.url } },
      models: {
        embedding: options.semanticMerges
          ? { provider: 'stub', id: 'stub-embedding', dimensions: 2 }
          : { id: null },
        reranker: { id: null, enabled: false },
        expansion: { id: null },
        derive: { provider: 'stub', id: 'stub' },
      },
      maintenance: {
        profile,
        ...(options.policies ? { policies: options.policies } : {}),
        ...(options.limits ? { limits: options.limits } : {}),
        ...(options.planRetention ? { plan_retention: options.planRetention } : {}),
        ...(options.maxRevisionAttempts !== undefined
          ? { max_revision_attempts: options.maxRevisionAttempts }
          : {}),
        log_changes: true,
        curate: {
          verify: true,
          ...(options.allowSplits ? { split_after_bytes: 1, split_section_bytes: 1 } : {}),
          ...(options.allowExtracts ? { extract_after_bytes: 1, extract_section_bytes: 1 } : {}),
          ...(options.allowMerges
            ? { max_merges: 2, merge_folders: options.mergeFolders ?? ['people'] }
            : {}),
          ...(options.semanticMerges ? { merge_discovery: 'semantic' as const } : {}),
        },
      },
      ...((options.allowExtracts || options.folders) && {
        folders: {
          ...(options.allowExtracts
            ? { 'topics/**': { role: 'knowledge' as const, remember: 'integrate' as const } }
            : {}),
          ...(options.folders ?? {}),
        },
      }),
    },
  });
}

async function startStub(): Promise<typeof server> {
  let calls = 0;
  let curatorCalls = 0;
  let revisionCalls = 0;
  let curatorRevision: 'off' | 'once' | 'always' | 'wrong-language' = 'off';
  let drop = false;
  let changeNumber = false;
  let echoDraft = false;
  let exactDraft = false;
  let synthesisDraft = false;
  let crossPageDraft = false;
  let cosmeticDraft = false;
  let qualifiedDraft: string | null = null;
  let hygieneDraft: string | null = null;
  let qualifiedDraftSequence: string[] = [];
  let refuseVerification = false;
  let verificationFailures = 0;
  let invalidVerification = false;
  let verificationUnavailable = false;
  let splitDraft = false;
  let splitSiblingDraft = false;
  let extractDraft = false;
  let mergeDraft = false;
  let lossyMergeDraft = false;
  let semanticMergeOutcome: 'same_subject' | 'keep_separate' = 'same_subject';
  let semanticMergeCalls = 0;
  let embeddingCalls = 0;
  let embeddingFailure = false;
  let invalidDerivation = false;
  let invalidExtractionHeading = false;
  let invalidExtractionTarget = false;
  const userMessages: string[] = [];
  const instance = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
        messages?: { role: string; content: string }[];
        input?: string[];
      };
      if (request.url?.endsWith('/embeddings')) {
        embeddingCalls++;
        if (embeddingFailure) {
          response.writeHead(400, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ error: { message: 'invented embedding failure' } }));
          return;
        }
        const data = (body.input ?? []).map((text, index) => ({
          index,
          embedding: text.includes('Ada Marlow') ? [1, 0] : [0, 1],
        }));
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ data }));
        return;
      }
      const system =
        body.messages
          ?.filter((message) => message.role === 'system')
          .map((message) => message.content)
          .join('\n') ?? '';
      const user = body.messages?.find((message) => message.role === 'user')?.content ?? '';
      if (system.includes('Check the language of generated prose')) {
        const { excerpts } = JSON.parse(user) as { excerpts: string[] };
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify(
                    languageVerdictFixture(
                      JSON.parse(user),
                      !excerpts.some((text) => text.includes('Теперь живёт по адресу')),
                    ),
                  ),
                },
              },
            ],
          }),
        );
        return;
      }
      if (invalidDerivation && user.startsWith('Page: ')) {
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { message: 'invented derivation failure' } }));
        return;
      }
      userMessages.push(user);
      if (
        system.includes('Markdown page hygienist') ||
        system.includes('synthesize one canonical') ||
        system.includes('merge two Markdown pages') ||
        system.includes('verify an automatic Markdown rewrite') ||
        system.includes('independent curator') ||
        system.includes('correct an exact maintenance proposal')
      ) {
        calls++;
      }
      if (system.includes('independent curator')) curatorCalls++;
      if (system.includes('correct an exact maintenance proposal')) revisionCalls++;
      if (system.includes('filter candidate Markdown page pairs')) semanticMergeCalls++;
      if (system.includes('verify an automatic Markdown rewrite') && verificationUnavailable) {
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { message: 'Invented verification unavailability.' } }));
        return;
      }
      const verificationRejected = refuseVerification || verificationFailures > 0;
      if (system.includes('verify an automatic Markdown rewrite'))
        verificationFailures = Math.max(0, verificationFailures - 1);
      if (system.includes('synthesize one canonical') && qualifiedDraftSequence.length)
        qualifiedDraft = qualifiedDraftSequence.shift()!;
      if (system.includes('correct an exact maintenance proposal')) {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            choices: [
              { message: { content: curatorRevisionResponse(user, curatorRevision === 'wrong-language') } },
            ],
          }),
        );
        return;
      }
      const content = user.startsWith('Page: ')
        ? JSON.stringify({ summary: 'An invented profile summary.', keywords: [], facts: [] })
        : system.includes('filter candidate Markdown page pairs')
          ? JSON.stringify({
              outcome: semanticMergeOutcome,
              reason: 'The invented pages either share one durable subject or retain useful separate scope.',
            })
          : system.includes('independent curator')
            ? JSON.stringify({
                outcome:
                  curatorRevision === 'always' ||
                  ((curatorRevision === 'once' || curatorRevision === 'wrong-language') && curatorCalls === 1)
                    ? 'revise'
                    : 'approve',
                reason:
                  curatorRevision === 'always' ||
                  ((curatorRevision === 'once' || curatorRevision === 'wrong-language') && curatorCalls === 1)
                    ? 'Use the clearer invented wording while preserving the exact scope.'
                    : 'The rewrite is conservative and preserves knowledge.',
              })
            : system.includes('verify an automatic Markdown rewrite')
              ? invalidVerification
                ? JSON.stringify({ ok: 'unknown', issues: [] })
                : JSON.stringify({
                    ok: !verificationRejected,
                    issues: verificationRejected
                      ? ['The new assertion is not supported by the supplied evidence.']
                      : [],
                  })
              : hygieneDraft !== null && system.includes('Markdown page hygienist')
                ? JSON.stringify({ body: hygieneDraft })
                : qualifiedDraft !== null && system.includes('synthesize one canonical')
                  ? JSON.stringify({ body: qualifiedDraft, splits: [], extracts: [], temporal: false })
                  : mergeDraft && system.includes('merge two Markdown pages')
                    ? mergeDraftResponse(user, lossyMergeDraft)
                    : extractDraft && system.includes('synthesize one canonical')
                      ? extractionDraftResponse(invalidExtractionHeading, invalidExtractionTarget)
                      : splitDraft && system.includes('synthesize one canonical')
                        ? splitDraftResponse(splitSiblingDraft)
                        : cosmeticDraft && system.includes('synthesize one canonical')
                          ? JSON.stringify({
                              body: currentBody(user)
                                .replace(/^\n(?=#)/, '')
                                .replace('## Details', '## History and details'),
                              splits: [],
                              extracts: [],
                              temporal: false,
                            })
                          : crossPageDraft && system.includes('synthesize one canonical')
                            ? crossPageDraftResponse(user)
                            : synthesisDraft && system.includes('synthesize one canonical')
                              ? JSON.stringify({
                                  body: '# Ada Marlow\n\n## Details\n\n<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->\nAda Marlow lives at 111 Example Street.\n\n## Interests\n\nAda Marlow maintains a brass compass collection. [[evidence/ada-interview]]\n',
                                  splits: [],
                                  extracts: [],
                                  temporal: false,
                                })
                              : exactDraft
                                ? JSON.stringify({
                                    body: currentBody(user),
                                    splits: [],
                                    extracts: [],
                                    temporal: false,
                                  })
                                : echoDraft
                                  ? JSON.stringify({
                                      body: currentBody(user).replace(/^\n(?=#)/, ''),
                                      splits: [],
                                      extracts: [],
                                      temporal: false,
                                    })
                                  : JSON.stringify({
                                      body:
                                        '# Ada Marlow\n\n## Details\n\n' +
                                        (drop
                                          ? ''
                                          : '<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->\n') +
                                        `Ada Marlow lives at ${changeNumber ? '112' : '111'} Example Street.\n`,
                                    });
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise<void>((resolve) => instance.listen(0, '127.0.0.1', resolve));
  const address = instance.address();
  if (!address || typeof address === 'string') throw new Error('stub did not bind');
  return {
    url: `http://127.0.0.1:${address.port}/v1`,
    close: async () => {
      instance.close();
      instance.closeAllConnections();
    },
    calls: () => calls,
    curatorCalls: () => curatorCalls,
    revisionCalls: () => revisionCalls,
    curatorRevision: (value) => {
      curatorRevision = value;
    },
    loseMarker: (value) => {
      drop = value;
    },
    hygieneDraft: (value) => {
      hygieneDraft = value;
    },
    changeNumber: (value) => {
      changeNumber = value;
    },
    echoDraft: (value) => {
      echoDraft = value;
    },
    exactDraft: (value) => {
      exactDraft = value;
    },
    synthesisDraft: (value) => {
      synthesisDraft = value;
    },
    crossPageDraft: (value) => {
      crossPageDraft = value;
    },
    cosmeticDraft: (value) => {
      cosmeticDraft = value;
    },
    qualifiedDraft: (value) => {
      qualifiedDraft = value;
    },
    qualifiedDraftSequence: (values) => {
      qualifiedDraftSequence = [...values];
    },
    refuseVerification: (value) => {
      refuseVerification = value;
    },
    refuseVerificationOnce: () => {
      verificationFailures = 1;
    },
    invalidVerification: (value) => {
      invalidVerification = value;
    },
    verificationUnavailable: (value) => {
      verificationUnavailable = value;
    },
    splitDraft: (value) => {
      splitDraft = value;
    },
    splitSiblingDraft: (value) => {
      splitSiblingDraft = value;
    },
    extractDraft: (value) => {
      extractDraft = value;
    },
    mergeDraft: (value) => {
      mergeDraft = value;
    },
    lossyMergeDraft: (value) => {
      lossyMergeDraft = value;
    },
    semanticMergeOutcome: (value) => {
      semanticMergeOutcome = value;
    },
    semanticMergeCalls: () => semanticMergeCalls,
    embeddingCalls: () => embeddingCalls,
    embeddingFailure: (value) => {
      embeddingFailure = value;
    },
    invalidDerivation: (value) => {
      invalidDerivation = value;
    },
    invalidExtractionHeading: (value) => {
      invalidExtractionHeading = value;
    },
    invalidExtractionTarget: (value) => {
      invalidExtractionTarget = value;
    },
    userMessages: () => [...userMessages],
  };
}

function curatorRevisionResponse(user: string, wrongLanguage = false): string {
  const payload = JSON.parse(user) as {
    immutable_scope: {
      operations: { type: 'replace' | 'create' | 'delete'; relPath: string; after?: string }[];
    };
  };
  const operation = payload.immutable_scope.operations.find((candidate) => candidate.type !== 'delete')!;
  return JSON.stringify({
    operations: [
      {
        rel_path: operation.relPath,
        after: operation.after!.replace('lives at', wrongLanguage ? 'Теперь живёт по адресу' : 'resides at'),
      },
    ],
  });
}

function writeMergeFixture(): { canonical: string; duplicate: string; inbound: string } {
  const canonical = path.join(root, 'people/ada-marlow.md');
  const duplicate = path.join(root, 'people/ada-field-notes.md');
  const inbound = path.join(root, 'people/bo-winters.md');
  fs.writeFileSync(
    canonical,
    `---
title: Ada Marlow
akno:
  aliases:
    - people/ada-field-notes
  management:
    dream: synthesize
---

# Ada Marlow

## Details

<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow lives at 111 Example Street.
`,
  );
  fs.writeFileSync(
    duplicate,
    `---
title: Ada field notes
akno:
  management:
    dream: synthesize
---

# Ada field notes

## Equipment

<!-- akno:item itm_zephyr v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow tests the Zephyr QX-100 at Blackwater Bay.
`,
  );
  fs.writeFileSync(
    inbound,
    `---
title: Bo Winters
akno:
  management:
    dream: synthesize
---

# Bo Winters

See [[people/ada-field-notes#Equipment|Ada’s equipment notes]].
`,
  );
  return { canonical, duplicate, inbound };
}

function writeGraphSubjectMergeFixture(duplicateTitle = 'Ada Marlow field notes'): {
  canonical: string;
  duplicate: string;
} {
  const canonical = path.join(root, 'people/ada-marlow.md');
  const duplicate = path.join(root, 'people/ada-marlow-notes.md');
  fs.writeFileSync(
    canonical,
    `---
title: Ada Marlow
akno:
  management:
    dream: synthesize
---

# Ada Marlow

Ada Marlow keeps an equipment record.
`,
  );
  fs.writeFileSync(
    duplicate,
    `---
title: ${duplicateTitle}
akno:
  management:
    dream: synthesize
---

# ${duplicateTitle}

Ada Marlow calibrates the Zephyr QX-100 at Blackwater Bay.
Ada Marlow records a five-year warranty.
`,
  );
  return { canonical, duplicate };
}

function writeSemanticMergeFixture(): { canonical: string; duplicate: string } {
  const canonical = path.join(root, 'people/ada-marlow.md');
  const duplicate = path.join(root, 'people/ada-marlow-reference.md');
  fs.writeFileSync(
    canonical,
    `---
title: Ada Marlow
akno:
  management:
    dream: synthesize
---

# Ada Marlow

Ada Marlow keeps a durable personal reference.
Ada Marlow maintains the Zephyr QX-100 near Blackwater Bay.
`,
  );
  fs.writeFileSync(
    duplicate,
    `---
title: Ada Marlow reference
akno:
  management:
    dream: synthesize
---

# Ada Marlow reference

Ada Marlow keeps a brass compass.
`,
  );
  return { canonical, duplicate };
}

function seedGraphSubjectFacts(databasePath: string, slug: string, count = 2): void {
  const db = new Database(databasePath);
  const page = db.prepare('SELECT id FROM pages WHERE slug = ?').get(slug) as { id: string };
  db.prepare('UPDATE pages SET derived_hash = body_hash WHERE id = ?').run(page.id);
  const now = new Date().toISOString();
  const facts = [
    {
      id: 'fac_graph_subject_equipment',
      claim: 'Ada Marlow calibrates the Zephyr QX-100 at Blackwater Bay.',
      attribute: 'equipment',
      value: 'Zephyr QX-100',
      line: 10,
      hash: 'invented-equipment-line-hash',
    },
    {
      id: 'fac_graph_subject_warranty',
      claim: 'Ada Marlow records a five-year warranty.',
      attribute: 'warranty',
      value: 'five years',
      line: 11,
      hash: 'invented-warranty-line-hash',
    },
  ];
  const insert = db.prepare(
    `INSERT INTO facts(
       id, page_id, claim, subject, attribute, value, line_start, line_end,
       source_line_hash, confidence, valid_from, valid_to, first_seen, last_seen, item_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, NULL)`,
  );
  for (const fact of facts.slice(0, count)) {
    insert.run(
      fact.id,
      page.id,
      fact.claim,
      'Ada Marlow',
      fact.attribute,
      fact.value,
      fact.line,
      fact.line,
      fact.hash,
      0.9,
      now,
      now,
    );
  }
  db.close();
}

function writeCompositionFixture(): { ada: string; bo: string } {
  const ada = path.join(root, 'people/ada-marlow.md');
  const bo = path.join(root, 'people/bo-winters.md');
  fs.writeFileSync(
    ada,
    `---
title: Ada Marlow
akno:
  management:
    dream: synthesize
---

# Ada Marlow

<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow calibrates a brass compass at Blackwater Bay before maintaining the Zephyr QX-100 checklist. See [[people/bo-winters]].
`,
  );
  fs.writeFileSync(
    bo,
    `---
title: Bo Winters
akno:
  management:
    dream: synthesize
---

# Bo Winters

<!-- akno:item itm_bo v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Bo Winters files a five-year warranty note after reviewing the Zephyr QX-100 checklist. See [[people/ada-marlow]].
`,
  );
  return { ada, bo };
}

function extractionSource(): string {
  return `---
title: Ada Marlow
akno:
  management:
    dream: synthesize
---

# Ada Marlow

## Details

<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow lives at 111 Example Street.

## Equipment

<!-- akno:item itm_zephyr v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->
Ada Marlow keeps the Zephyr QX-100 near Blackwater Bay.
- **Warranty:** five years
`;
}

function extractionDraftResponse(invalidHeading: boolean, invalidTarget: boolean): string {
  const target = invalidTarget ? 'archive/zephyr-qx-100' : 'topics/zephyr-qx-100';
  const bridge = `See [[${target}]] for Ada Marlow's equipment notes.`;
  return JSON.stringify({
    // Extraction content comes from the selected source section, never from model-authored bytes.
    body: '# Model draft that Akno must not use for an extraction.\n',
    splits: [],
    extracts: [
      {
        slug: target,
        title: 'Zephyr QX-100 notes',
        source_heading: invalidHeading ? '## Missing field manual' : '## Equipment',
        bridge,
      },
    ],
    temporal: false,
  });
}

function splitDraftResponse(siblings: boolean): string {
  if (!siblings) {
    return JSON.stringify({
      body: '# Ada Marlow\n\n## Overview\n\nAda’s history is maintained in [[people/ada-marlow/history]].\n',
      splits: [
        {
          suffix: 'history',
          title: 'Ada Marlow history',
          body: '# Ada Marlow history\n\n<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->\nAda Marlow lives at 111 Example Street.\n',
        },
      ],
      extracts: [],
      temporal: false,
    });
  }
  return JSON.stringify({
    body: '# Ada Marlow\n\n## Overview\n\nSee [[people/ada-marlow/history]] and [[people/ada-marlow/archive]].\n',
    splits: [
      {
        suffix: 'history',
        title: 'Ada Marlow records',
        body: '# Ada Marlow records\n\n<!-- akno:item itm_ada v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->\nAda Marlow lives at 111 Example Street.\n',
      },
      {
        suffix: 'archive',
        title: 'Ada Marlow records',
        body: '# Ada Marlow records\n\n<!-- akno:item itm_compass v=2 supports=aaaaaaaaaaaa@bbbbbbbbbbbb@cccccccccccc@extracted level=1 kind=claim subject=unresolved source-role=user reports=0 commitment=asserted disposition=active polarity=affirmed basis=self_attested -->\nAda Marlow keeps a brass compass at Blackwater Bay.\n',
      },
    ],
    extracts: [],
    temporal: false,
  });
}

function currentBody(user: string): string {
  const marker = '\n\nCurrent body:\n';
  const start = user.indexOf(marker);
  if (start < 0) return '';
  const body = user.slice(start + marker.length);
  const cuts = ['\n\nEvidence graph:\n', '\n\nUnresolved conflicts:\n']
    .map((suffix) => body.indexOf(suffix))
    .filter((index) => index >= 0);
  return cuts.length ? body.slice(0, Math.min(...cuts)) : body;
}

function crossPageDraftResponse(user: string): string {
  const current = currentBody(user).trimEnd();
  const addition = user.includes('Slug: people/ada-marlow')
    ? 'Bo Winters files a five-year warranty note after reviewing the Zephyr QX-100 checklist.'
    : 'Ada Marlow calibrates a brass compass at Blackwater Bay before maintaining the Zephyr QX-100 checklist.';
  return JSON.stringify({
    body: `${current}\n\n## Shared checklist\n\n${addition}\n`,
    splits: [],
    extracts: [],
    temporal: false,
  });
}

function mergeDraftResponse(user: string, lossy: boolean): string {
  const canonicalMarker = '\n\nCanonical body:\n';
  const duplicateMarker = '\n\nPrepared duplicate body:\n';
  const canonicalStart = user.indexOf(canonicalMarker);
  const duplicateStart = user.indexOf(duplicateMarker);
  if (canonicalStart < 0 || duplicateStart < 0) return JSON.stringify({ body: '' });
  const canonical = user.slice(canonicalStart + canonicalMarker.length, duplicateStart).trimEnd();
  const duplicate = user
    .slice(duplicateStart + duplicateMarker.length)
    .trim()
    .replace(lossy ? 'Ada Marlow tests the Zephyr QX-100 at Blackwater Bay.' : /$^/, '');
  return JSON.stringify({ body: `${canonical}\n\n${duplicate}\n` });
}
