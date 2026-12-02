import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  dedicatedErrorKey,
  dedicatedServersApi,
  parseDedicatedPrice,
  type AdminPrivateStock,
  type PrivateHostOption,
} from '@/api/dedicatedServers';
import { useAuthStore } from '@/store/auth';

const field = 'block min-h-10 w-full rounded-lg border border-dark-600 bg-dark-900 px-3';
const action =
  'min-h-10 rounded-lg border border-dark-600 px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50';
const adminKey = 'dedicated-server-admin';
function StockForm({
  stock,
  hosts = [],
}: {
  stock?: AdminPrivateStock;
  hosts?: PrivateHostOption[];
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [name, setName] = useState(stock?.name ?? '');
  const [inbounds, setInbounds] = useState<string[]>([]);
  const [price, setPrice] = useState(stock ? String(stock.price_kopeks / 100) : '');
  const [enabled, setEnabled] = useState(stock?.enabled ?? true);
  const kopeks = parseDedicatedPrice(price);
  const selected = hosts.filter((host) => inbounds.includes(host.inbound));
  const valid =
    (stock || (selected.length > 0 && selected.length <= 32)) &&
    (name.trim().length === 0 || name.trim().length >= 2) &&
    kopeks !== null;
  const save = useMutation({
    mutationFn: dedicatedServersApi.saveStock,
    onSuccess: async () => {
      if (!stock) {
        setName('');
        setInbounds([]);
        setPrice('');
      }
      await client.invalidateQueries({ queryKey: [adminKey] });
      await client.invalidateQueries({ queryKey: ['dedicated-server-store'] });
    },
  });
  return (
    <form
      className="grid gap-3 rounded-lg border border-dark-700 p-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && kopeks !== null && !save.isPending) {
          save.mutate({
            ...(name.trim() ? { name: name.trim() } : {}),
            ...(stock ? { id: stock.id } : { host_ids: selected.map((host) => host.id) }),
            price_kopeks: kopeks,
            enabled,
          });
        }
      }}
    >
      {stock && (
        <p className="break-words text-sm sm:col-span-2">
          {t(stock.occupied ? 'dedicatedServers.occupied' : 'dedicatedServers.free')}
          {' · '}
          {stock.host_names.join(' · ')}
        </p>
      )}
      <label className="text-sm">
        {t('dedicatedServers.nameField')}
        <input
          placeholder={t('dedicatedServers.autoName')}
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </label>
      {!stock && (
        <fieldset className="min-w-0 space-y-2 sm:col-span-2">
          <legend className="text-sm">{t('dedicatedServers.hostsField')}</legend>
          <div className="max-h-56 space-y-2 overflow-auto rounded-lg border border-dark-600 p-3">
            {!hosts.length && <p className="text-sm">{t('dedicatedServers.noHosts')}</p>}
            {hosts.map((host) => (
              <label key={host.id} className="flex items-start gap-2 break-words text-sm">
                <input
                  type="checkbox"
                  checked={inbounds.includes(host.inbound)}
                  onChange={() =>
                    setInbounds((current) =>
                      current.includes(host.inbound)
                        ? current.filter((value) => value !== host.inbound)
                        : [...current, host.inbound],
                    )
                  }
                />
                <span className="min-w-0">{host.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="text-sm">
        {t('dedicatedServers.priceField')}
        <input
          required
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className={field}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        {t('dedicatedServers.availableForSale')}
      </label>
      <button className={action} type="submit" disabled={save.isPending || !valid}>
        {t(stock ? 'common.save' : 'dedicatedServers.addStock')}
      </button>
      {save.isError && <p role="alert">{t(dedicatedErrorKey(save.error))}</p>}
    </form>
  );
}

export function DedicatedAdminPanel() {
  const { t } = useTranslation();
  const adminId = useAuthStore((state) => state.user?.id);
  const { data } = useQuery({
    queryKey: [adminKey, adminId],
    queryFn: dedicatedServersApi.list,
    enabled: adminId !== undefined,
    retry: false,
    refetchInterval: (query) => (query.state.data?.enabled ? 10000 : false),
  });
  const {
    data: hosts,
    error: hostsError,
    isPending: hostsPending,
  } = useQuery({
    queryKey: [adminKey, adminId, 'hosts'],
    queryFn: dedicatedServersApi.hosts,
    enabled: adminId !== undefined && Boolean(data?.enabled),
    retry: false,
  });
  if (!data?.enabled) return null;
  return (
    <section className="mb-6 space-y-4 rounded-xl border border-dark-700 bg-dark-800 p-4 text-dark-100">
      <h2 className="text-lg font-semibold">{t('dedicatedServers.adminTitle')}</h2>
      <p className="text-sm text-dark-400">{t('dedicatedServers.adminHint')}</p>
      {hostsPending ? <p>{t('common.loading')}</p> : <StockForm hosts={hosts} />}
      {hostsError && <p role="alert">{t(dedicatedErrorKey(hostsError))}</p>}
      {data.stock.map((stock) => (
        <StockForm
          key={`${stock.id}:${stock.name}:${stock.price_kopeks}:${stock.enabled}`}
          stock={stock}
        />
      ))}
    </section>
  );
}
