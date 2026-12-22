import { ApiService } from '../api';

export interface NewDiscount {
  code: string;
  product: 'CREDITS' | 'PROJECT';
  percentage: number;
  maxUses: number;
  expiresAt?: string;
  workspaceId?: number;
  packs?: number;
}

export interface Inventory {
  testMode: boolean;
  packCredits: number;
  codes: {
    id: string; code: string; product: string; percentage: number; packs: number;
    workspace_id: number | null; max_uses: number; expires_at: string | null;
    state: string; creem_id: string | null;
  }[];
  usage: { discount_id: string; discount_code: string; uses: number; workspaces: number; savings: number }[];
}

export interface Hosted {
  id: string; code: string; product: string; value: string; uses: number; limit: number | null; expiresAt: string | null;
}

interface Redemption {
  workspace_id: number; workspace_name: string | null; reference: string; bill_month: string | null; units: number;
  paid_at: string; paid_order_id: string | null; discount_cents: number; net_cents: number;
}

const base = '/admin/cloud/discounts';

class CloudDiscountApi extends ApiService {
  list() { return this.request<Inventory>(base, {}, true); }
  hosted() { return this.request<Hosted[]>(base + '/creem', {}, true); }
  usage(id: string) { return this.request<Redemption[]>(base + '/' + encodeURIComponent(id) + '/usage', {}, true); }
  create(input: NewDiscount) { return this.request<void>(base, { method: 'POST', body: JSON.stringify(input) }, true); }
  change(id: string, action: 'disable' | 'check') {
    return this.request<void>(base + '/' + encodeURIComponent(id) + '/' + action, { method: 'POST' }, true);
  }
}

export const discounts = new CloudDiscountApi();
