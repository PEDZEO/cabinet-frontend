import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PencilLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  dedicatedErrorKey,
  dedicatedServersApi,
  parseDedicatedPrice,
  type AdminPrivateStock,
  type PrivateHostLabel,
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
  const [name, setName] = useState('');
  const [inbounds, setInbounds] = useState<string[]>([]);
  const [price, setPrice] = useState(stock ? String(stock.price_kopeks / 100) : '');
  const [enabled, setEnabled] = useState(stock?.enabled ?? true);
  const kopeks = parseDedicatedPrice(price);
  const selected = hosts.filter((host) => inbounds.includes(host.inbound));
  const valid = (stock || (selected.length > 0 && selected.length <= 32)) && kopeks !== null;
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
            ...(stock
              ? { id: stock.id }
              : {
                  host_ids: selected.map((host) => host.id),
                  display_name_override: name.trim() || null,
                }),
            price_kopeks: kopeks,
            enabled,
          });
        }
      }}
    >
      {!stock && (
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
      )}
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

function LabelsForm({
  stock,
  hosts,
  onClose,
}: {
  stock: AdminPrivateStock;
  hosts: PrivateHostLabel[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [name, setName] = useState(stock.display_name_override ?? '');
  const [aliases, setAliases] = useState<Record<string, string>>(() =>
    Object.fromEntries(hosts.map((host) => [host.id, host.alias ?? ''])),
  );
  const save = useMutation({
    mutationFn: () =>
      dedicatedServersApi.saveLabels(stock.id, {
        display_name_override: name.trim() || null,
        host_aliases: Object.fromEntries(
          hosts.flatMap((host) => {
            const alias = aliases[host.id]?.trim();
            return alias ? [[host.id, alias]] : [];
          }),
        ),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [adminKey] });
      await client.invalidateQueries({ queryKey: ['dedicated-server-store'] });
      onClose();
    },
  });
  return (
    <form
      className="space-y-3 rounded-xl border border-accent-500/25 bg-dark-900 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}
    >
      <p className="text-sm text-dark-300">{t('dedicatedServers.labelsHelp')}</p>
      <label className="block text-sm">
        {t('dedicatedServers.nameField')}
        <input
          value={name}
          maxLength={120}
          placeholder={stock.auto_name}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">
          {t('dedicatedServers.hostLabelFields')}
        </legend>
        {hosts.map((host, index) => (
          <label key={host.id} className="min-w-0 break-words text-sm">
            {t('dedicatedServers.hostLabel', { number: index + 1 })}
            <input
              value={aliases[host.id] ?? ''}
              maxLength={120}
              placeholder={host.source_name}
              onChange={(event) => setAliases({ ...aliases, [host.id]: event.target.value })}
              className={field}
            />
            <span className="mt-1 block text-xs text-dark-300">{host.source_name}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button
          className="min-h-10 rounded-lg bg-accent-600 px-3 text-sm font-semibold text-white disabled:opacity-50"
          type="submit"
          disabled={save.isPending}
        >
          {t('dedicatedServers.saveLabels')}
        </button>
        <button className={action} type="button" onClick={onClose} disabled={save.isPending}>
          {t('common.cancel')}
        </button>
      </div>
      {save.isError && <p role="alert">{t(dedicatedErrorKey(save.error))}</p>}
    </form>
  );
}

function StockEditor({ stock, adminId }: { stock: AdminPrivateStock; adminId: number }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const labels = useQuery({
    queryKey: [adminKey, adminId, stock.id, 'labels'],
    queryFn: () => dedicatedServersApi.labels(stock.id),
    enabled: editing,
    retry: false,
  });
  return (
    <article className="space-y-3 rounded-xl border border-dark-600 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words font-semibold">{stock.name}</h3>
          <p className="text-sm text-dark-300">
            {t(stock.occupied ? 'dedicatedServers.occupied' : 'dedicatedServers.free')}
          </p>
        </div>
        <button
          type="button"
          className={`${action} inline-flex items-center gap-2`}
          onClick={() => setEditing(!editing)}
          aria-expanded={editing}
        >
          <PencilLine className="h-4 w-4" aria-hidden="true" />
          {t('dedicatedServers.editLabels')}
        </button>
      </div>
      {editing &&
        (labels.isPending ? (
          <p>{t('common.loading')}</p>
        ) : labels.isError ? (
          <p role="alert">{t(dedicatedErrorKey(labels.error))}</p>
        ) : (
          <LabelsForm stock={stock} hosts={labels.data} onClose={() => setEditing(false)} />
        ))}
      <StockForm stock={stock} />
    </article>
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
  if (!data?.enabled || adminId === undefined) return null;
  return (
    <section className="mb-6 space-y-4 rounded-xl border border-dark-700 bg-dark-800 p-4 text-dark-100">
      <h2 className="text-lg font-semibold">{t('dedicatedServers.adminTitle')}</h2>
      <p className="text-sm text-dark-400">{t('dedicatedServers.adminHint')}</p>
      {data.stock.map((stock) => (
        <StockEditor
          key={`${stock.id}:${stock.name}:${stock.price_kopeks}:${stock.enabled}`}
          stock={stock}
          adminId={adminId}
        />
      ))}
      {hostsPending ? <p>{t('common.loading')}</p> : <StockForm hosts={hosts} />}
      {hostsError && <p role="alert">{t(dedicatedErrorKey(hostsError))}</p>}
    </section>
  );
}
