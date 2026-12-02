import { isAxiosError } from 'axios';
import apiClient from './client';

export type LeaseStatus = 'pending' | 'active' | 'revoking' | 'refunded' | 'expired';

export interface PrivateStock {
  id: number;
  name: string;
  price_kopeks: number;
  host_names: string[];
}

export interface AdminPrivateStock extends PrivateStock {
  squad_uuid: string;
  enabled: boolean;
  occupied: boolean;
  auto_name: string;
  display_name_override: string | null;
}

export interface PrivateHostLabel {
  id: string;
  source_name: string;
  alias: string | null;
}

export interface PrivateHostOption {
  id: string;
  name: string;
  inbound: string;
}

export interface PrivateLease {
  id: number;
  server: PrivateStock;
  status: LeaseStatus;
  price_kopeks: number;
  expires_at: string | null;
  renewal_price_kopeks: number | null;
}

interface PrivateStore {
  enabled: boolean;
  eligible: boolean;
  balance_kopeks: number;
  available: PrivateStock[];
  lease: PrivateLease | null;
}

interface PrivateAdmin {
  enabled: boolean;
  stock: AdminPrivateStock[];
}

const userPath = '/cabinet/dedicated-servers';
const adminPath = '/cabinet/admin/dedicated-servers';

export const dedicatedServersApi = {
  async status() {
    return (await apiClient.get<PrivateStore>(userPath)).data;
  },
  async purchase(payload: { server_id: number; price_kopeks: number; request_key: string }) {
    return (await apiClient.post<PrivateLease>(`${userPath}/purchase`, payload)).data;
  },
  async renew({
    leaseId,
    ...payload
  }: {
    leaseId: number;
    price_kopeks: number;
    request_key: string;
  }) {
    return (await apiClient.post<PrivateLease>(`${userPath}/leases/${leaseId}/renew`, payload))
      .data;
  },
  async list() {
    return (await apiClient.get<PrivateAdmin>(adminPath)).data;
  },
  async hosts() {
    return (await apiClient.get<PrivateHostOption[]>(`${adminPath}/hosts`)).data;
  },
  async saveStock(
    payload: Pick<AdminPrivateStock, 'price_kopeks' | 'enabled'> & {
      id?: number;
      host_ids?: string[];
      name?: string;
      display_name_override?: string | null;
    },
  ) {
    return (await apiClient.put<AdminPrivateStock>(`${adminPath}/stock`, payload)).data;
  },
  async labels(stockId: number) {
    return (await apiClient.get<PrivateHostLabel[]>(`${adminPath}/stock/${stockId}/labels`)).data;
  },
  async saveLabels(
    stockId: number,
    payload: { display_name_override: string | null; host_aliases: Record<string, string> },
  ) {
    await apiClient.put(`${adminPath}/stock/${stockId}/labels`, payload);
  },
};

export function formatDedicatedPrice(kopeks: number, language: string) {
  return new Intl.NumberFormat(language, { style: 'currency', currency: 'RUB' }).format(
    kopeks / 100,
  );
}

export function parseDedicatedPrice(value: string) {
  const clean = value.trim();
  if (!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(clean)) return null;
  const [whole, fraction = ''] = clean.replace(',', '.').split('.');
  const kopeks = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return kopeks > 0 && kopeks <= 100_000_000 ? kopeks : null;
}

export function dedicatedErrorKey(error: unknown) {
  const detail = isAxiosError(error) ? error.response?.data?.detail : null;
  const known = [
    'private_unavailable',
    'private_already_owned',
    'private_price_changed',
    'private_insufficient_balance',
    'private_subscription_required',
    'private_renew_subscription_required',
    'private_select_all_linked',
    'private_stock_conflict',
    'private_missing_squad',
    'private_squad_occupied',
    'private_shared_inbound',
    'private_missing_hosts',
    'private_shared_or_missing_node',
    'private_node_unavailable',
    'private_public_catalog',
    'private_panel_unavailable',
  ];
  return typeof detail === 'string' && known.includes(detail)
    ? `dedicatedServers.errors.${detail}`
    : 'dedicatedServers.changeError';
}
