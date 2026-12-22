import type { Hosted, Inventory } from '@/api_service/admin/cloudDiscounts';

export function discountInventory(data: Inventory, hosted?: Hosted[], now = Date.now()) {
  const local = new Map(data.codes.map(code => [code.creem_id ?? code.id, code]));
  const remote = new Map(hosted?.map(code => [code.id, code]));
  const history = new Map(data.usage.map(entry => [entry.discount_id, entry]));
  const ids = new Set([...local.keys(), ...remote.keys(), ...history.keys()]);
  return Array.from(ids, id => {
    const code = local.get(id);
    const store = remote.get(id);
    const stats = history.get(id);
    const direct = code?.percentage === 100;
    const uses = stats?.uses ?? 0;
    const limit = store?.limit ?? code?.max_uses;
    const expires = store?.expiresAt ?? code?.expires_at;
    let state = code?.state ?? (store ? 'ACTIVE' : 'HISTORY');
    if (state === 'ACTIVE') {
      if (expires && Date.parse(expires) <= now) state = 'EXPIRED';
      else if (limit && Math.max(uses, store?.uses ?? 0) >= limit) state = 'EXHAUSTED';
      else if (!direct && hosted && !store) state = 'NOT LISTED';
    }
    const credits = code?.product === 'CREDITS';
    const product = credits && direct ? (code.packs * data.packCredits).toLocaleString() + ' AI credits'
      : credits ? 'AI credits' : code ? 'Project bill' : 'Past order';
    return {
      id, code: code?.code ?? store?.code ?? stats!.discount_code, localId: code?.id, state, direct, expires, limit,
      offer: store?.value ?? (code ? code.percentage + '%' : ''), product: store?.product ?? product,
      workspace: code?.workspace_id, uses, storeUses: store?.uses, workspaces: stats?.workspaces ?? 0,
      savings: stats?.savings ?? 0, canDisable: code?.state === 'ACTIVE',
    };
  });
}
