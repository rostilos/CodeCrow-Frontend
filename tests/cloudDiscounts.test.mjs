import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/pages/Admin/discountInventory.ts', import.meta.url), 'utf8');
const { discountInventory } = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2020, target: ts.ScriptTarget.ES2020 },
}).outputText).toString('base64'));

const pack = { id: 'a', code: 'FREE', percentage: 100, state: 'ACTIVE', product: 'CREDITS', packs: 2, max_uses: 1 };
const partial = { ...pack, id: 'b', code: 'BILL', product: 'PROJECT', percentage: 25, creem_id: 'disc_1', max_uses: 3 };
const issued = { packCredits: 1000, codes: [pack, partial], usage: [
  { discount_id: 'a', discount_code: 'FREE', uses: 1, savings: 2000, workspaces: 1 },
  { discount_id: 'disc_1', discount_code: 'BILL', uses: 1, savings: 500, workspaces: 1 },
] };

test('provider uses do not inflate Cloud redemptions or savings', () => {
  const [gift, bill, store] = discountInventory(issued, [
    { id: 'disc_1', uses: 3, limit: 3 }, { id: 'disc_2', code: 'STORE', uses: 1 },
  ]);
  assert.equal(gift.state, 'EXHAUSTED');
  assert.equal(gift.savings, 2000);
  assert.equal(bill.state, 'EXHAUSTED');
  assert.equal(bill.savings, 500);
  assert.equal(bill.uses, 1);
  assert.equal(bill.storeUses, 3);
  assert.equal(bill.localId, 'b');
  assert.equal(store.canDisable, false);
  assert.equal(store.uses, 0);
});

test('missing and unavailable store data differ and expired or disabled codes keep their history', () => {
  assert.equal(discountInventory(issued, [])[1].state, 'NOT LISTED');
  assert.equal(discountInventory(issued)[1].state, 'ACTIVE');
  const rows = discountInventory({ ...issued, codes: [
    { ...pack, expires_at: '2026-12-01T00:00:00Z' }, { ...partial, state: 'DISABLED' },
  ] }, [], Date.parse('2026-12-01T00:00:00Z'));
  assert.equal(rows[0].state, 'EXPIRED');
  assert.equal(rows[1].state, 'DISABLED');
  assert.equal(rows[1].uses, 1);
  assert.equal(rows[1].canDisable, false);
  assert.equal(discountInventory({ ...issued, codes: [] }, [])[1].code, 'BILL');
});
