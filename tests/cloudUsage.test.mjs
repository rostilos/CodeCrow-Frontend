import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/pages/Admin/cloudUsage.ts', import.meta.url), 'utf8');
const { breakdown } = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2020, target: ts.ScriptTarget.ES2020 },
}).outputText).toString('base64'));

const call = {
  workspace_id: 1, workspace_name: 'Team', project_id: 11, project_name: 'App',
  operation: 'review', provider: 'runware', model_id: 'model', managed: true,
  provider_cost_usd: 2, estimated_cost_usd: null, reconciled_cost_usd: null, settled_credits: 375,
  invocations: 1, failed: 0, incomplete: 0, unknown_token_calls: 0, unknown_cost_calls: 0, unreported_holds: 0,
  reported_input_tokens: 100, cached_input_tokens: 30, cache_write_tokens: 5, reported_output_tokens: 20,
};

test('managed spend keeps receipts, estimates, holds and debits separate across drilldowns', () => {
  const data = [call, { ...call, managed: false, provider_cost_usd: 100 },
    { ...call, provider: 'openai', provider_cost_usd: null, estimated_cost_usd: 0.01, settled_credits: 2.5 },
    { ...call, project_id: 12, provider_cost_usd: null, reconciled_cost_usd: 0.25, settled_credits: 62.5 },
    { ...call, workspace_id: 2, project_id: 22, invocations: 0, unreported_holds: 1, provider_cost_usd: null, settled_credits: null }];
  const { total, items } = breakdown(data, '');
  assert.equal(total.confirmed, 2.25);
  assert.equal(total.estimated_cost_usd, 0.01);
  assert.equal(total.settled_credits, 440);
  assert.equal(total.invocations, 3);
  assert.equal(total.unreported_holds, 1);
  assert.equal(items[1].confirmed, null);
  const projects = breakdown(data, '', items[0]).items;
  assert.deepEqual(projects.map(p => p.id), [11, 12]);
  assert.equal(breakdown(data, '', items[0], projects[0]).items.length, 2);
  const { total: selected } = breakdown(data, 'openai', items[0], projects[0]);
  assert.equal(selected.reported_input_tokens, 100);
  assert.equal(selected.confirmed, null);
  assert.equal(selected.estimated_cost_usd, 0.01);
});

test('a verified zero is distinct from a missing receipt', () => {
  const unknown = { ...call, provider: null, provider_cost_usd: null, unknown_cost_calls: 1 };
  assert.equal(breakdown([unknown], 'Unknown').total.confirmed, null);
  const { total } = breakdown([unknown, { ...call, provider_cost_usd: 0 }], '');
  assert.equal(total.confirmed, 0);
  assert.equal(total.unknown_cost_calls, 1);
});
