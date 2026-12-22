import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/pages/Account/Billing/usage.ts', import.meta.url), 'utf8');
const { breakdown, qualifyingProjects, tokenLeaders } = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2020, target: ts.ScriptTarget.ES2020 },
}).outputText).toString('base64'));

test('monthly activity is separate from fees, actors are grouped by identity, and cache is part of input', () => {
  const review = { projectId: 1, projectName: 'First', actor: 'Sam', actorId: 1, source: 'Member',
    operation: 'review', managed: null, prs: 3, reviews: 5, calls: 0, pending: 0, failed: 0,
    inputTokens: 0, outputTokens: 0, cachedTokens: 0, cacheReports: 0, inputReports: 0, outputReports: 0, credits: 0, reserved: 0 };
  const call = { ...review, prs: 0, reviews: 0, calls: 1, inputTokens: 100, outputTokens: 40, inputReports: 1,
    outputReports: 1, cachedTokens: 99, cacheReports: 1, managed: false };
  const data = { projects: [{ id: 3, name: 'Deleted project', prs: 4 }], rows: [review, call,
    { ...call, actorId: 2, projectId: 2, projectName: 'Second', operation: 'qa_documentation',
      managed: true, inputTokens: 120, cachedTokens: 0, credits: 5.125 }] };
  const { rows, total } = breakdown(data, 'Projects', '');
  assert.deepEqual(rows.map(p => [p.name, p.eligible]), [['Second', 0], ['First', 0], ['Deleted project', 4]]);
  assert.equal(total.inputTokens + total.outputTokens, 300);
  assert.equal(total.credits, 5.125);
  assert.equal(breakdown(data, 'Members', '').rows.length, 2);
  assert.equal(breakdown(data, 'Members', '1').rows[0].reviews, 5);
  assert.equal(breakdown(data, 'Operations', '2').rows[0].name, 'QA documentation');
  assert.deepEqual(breakdown(data, 'AI keys', '').rows.map(p => [p.name, p.calls]), [['Managed AI', 1], ['Own key', 1]]);
});

test('billing uses ledger PRs at the threshold and keeps activity separate', () => {
  assert.equal(qualifyingProjects({ threshold: 3, projects: [{ prs: 2 }, { prs: 3 }, { prs: 5 }] }), 2);
  assert.equal(qualifyingProjects({ threshold: 4, projects: [] }), 0);
});

test('token chart follows the ranked breakdown and omits rows with no reported tokens', () => {
  const rows = [12, 10, 8, 7, 5, 2, 0].map(inputTokens => ({ inputTokens, outputTokens: 0, cachedTokens: 3 }));
  assert.deepEqual(tokenLeaders(rows), rows.slice(0, 5));
  assert.deepEqual(tokenLeaders(rows.slice(6)), []);
  assert.equal(tokenLeaders([{ inputTokens: 0, outputTokens: 10 }]).length, 1);
});
