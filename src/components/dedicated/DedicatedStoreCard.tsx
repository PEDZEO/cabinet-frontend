import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, HardDrive, LockKeyhole, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  dedicatedErrorKey,
  dedicatedServersApi,
  formatDedicatedPrice,
  type PrivateStock,
} from '@/api/dedicatedServers';
import { useAuthStore } from '@/store/auth';

function PrivateHosts({ names }: { names: string[] }) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-1.5" aria-label={t('dedicatedServers.includedHosts')}>
      {names.map((name, index) => (
        <li key={`${index}:${name}`} className="flex min-w-0 items-start gap-2 text-sm">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" aria-hidden="true" />
          <span className="min-w-0 break-words">{name}</span>
        </li>
      ))}
    </ul>
  );
}

export function DedicatedStoreCard() {
  const { t, i18n } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const [checkout, setCheckout] = useState<{ stock: PrivateStock; key: string; userId: number }>();
  const [renewal, setRenewal] = useState<{
    leaseId: number;
    price: number;
    key: string;
    userId: number;
  }>();
  const client = useQueryClient();
  const queryKey = ['dedicated-server-store', userId];
  const { data } = useQuery({
    queryKey,
    queryFn: dedicatedServersApi.status,
    enabled: userId !== undefined,
    retry: false,
    refetchInterval: (query) => (query.state.data?.enabled ? 5000 : false),
  });
  const purchase = useMutation({
    mutationFn: dedicatedServersApi.purchase,
    onSuccess: (lease) => {
      client.setQueryData(queryKey, (previous: typeof data) =>
        previous
          ? {
              ...previous,
              lease,
              available: previous.available.filter((slot) => slot.id !== lease.server.id),
            }
          : previous,
      );
      setCheckout(undefined);
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey });
      await client.invalidateQueries({ queryKey: ['balance'] });
    },
  });
  const renew = useMutation({
    mutationFn: dedicatedServersApi.renew,
    onSuccess: (lease) => {
      client.setQueryData(queryKey, (previous: typeof data) =>
        previous?.lease?.id === lease.id ? { ...previous, lease } : previous,
      );
      setRenewal(undefined);
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey });
      await client.invalidateQueries({ queryKey: ['balance'] });
    },
  });
  if (!data?.enabled) return null;
  const lease = data.lease;
  const occupied = lease && ['pending', 'active', 'revoking'].includes(lease.status);
  const confirm = checkout?.userId === userId ? checkout : undefined;
  const confirmRenew =
    renewal?.userId === userId && renewal?.leaseId === lease?.id ? renewal : undefined;
  const money = (kopeks: number) => formatDedicatedPrice(kopeks, i18n.language);
  const active = lease?.status === 'active';
  const paused = active && !data.eligible;
  const expiry = active && lease.expires_at ? new Date(lease.expires_at) : null;
  return (
    <section
      className={
        active
          ? 'dedicated-store-card min-w-0 space-y-4 rounded-2xl border border-accent-500/30 bg-dark-800 p-4 text-dark-100 sm:p-5'
          : 'dedicated-store-card min-w-0 space-y-3 rounded-2xl border border-dark-700 bg-dark-800 p-4 text-dark-100'
      }
      data-active={(active && !paused) || undefined}
      data-testid="dedicated-server-store"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-dark-100">
          <LockKeyhole className="h-5 w-5 shrink-0 text-accent-400" aria-hidden="true" />
          {t(occupied ? 'dedicatedServers.ownedTitle' : 'dedicatedServers.title')}
        </h2>
        {lease && (
          <span
            className={
              active
                ? 'rounded-full bg-accent-500/15 px-2.5 py-1 text-xs font-semibold text-accent-300'
                : 'rounded-full bg-dark-700 px-2.5 py-1 text-xs font-medium text-dark-200'
            }
            role="status"
            data-private-status
            data-private-paused={paused || undefined}
          >
            {t(
              paused ? 'dedicatedServers.status.paused' : `dedicatedServers.status.${lease.status}`,
            )}
          </span>
        )}
      </header>
      {paused && (
        <p className="rounded-lg border border-dark-600 px-3 py-2 text-sm">
          {t('dedicatedServers.pausedNotice')}
        </p>
      )}
      {lease && (
        <div className="space-y-3">
          <h3 className="break-words text-xl font-bold leading-tight text-dark-50">
            {lease.server.name}
          </h3>
          {expiry && lease.expires_at && (
            <p className="flex items-center gap-2 text-sm text-dark-200" aria-live="polite">
              <CalendarDays className="h-4 w-4 shrink-0 text-accent-400" aria-hidden="true" />
              <time dateTime={lease.expires_at}>
                {t('dedicatedServers.expires', {
                  date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
                    expiry,
                  ),
                })}
              </time>
            </p>
          )}
          {occupied && lease.server.host_names.length > 0 && (
            <PrivateHosts names={lease.server.host_names} />
          )}
        </div>
      )}
      {lease?.status === 'active' && lease.renewal_price_kopeks !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dark-600 pt-3">
          <p className="text-sm text-dark-200">
            {t('dedicatedServers.renewPrice', {
              price: money(confirmRenew?.price ?? lease.renewal_price_kopeks),
            })}
          </p>
          {confirmRenew ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-lg bg-accent-500 px-4 text-white disabled:opacity-50"
                data-private-action
                disabled={
                  renew.isPending || !data.eligible || data.balance_kopeks < confirmRenew.price
                }
                onClick={() =>
                  renew.mutate({
                    leaseId: confirmRenew.leaseId,
                    price_kopeks: confirmRenew.price,
                    request_key: confirmRenew.key,
                  })
                }
              >
                {t('dedicatedServers.confirm')}
              </button>
              <button
                type="button"
                className="min-h-11 px-3"
                disabled={renew.isPending}
                onClick={() => setRenewal(undefined)}
              >
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="min-h-11 rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
              data-private-action
              disabled={!data.eligible || data.balance_kopeks < lease.renewal_price_kopeks}
              onClick={() => {
                if (userId === undefined || lease.renewal_price_kopeks === null) return;
                renew.reset();
                setRenewal({
                  leaseId: lease.id,
                  price: lease.renewal_price_kopeks,
                  key: crypto.randomUUID(),
                  userId,
                });
              }}
            >
              {t('dedicatedServers.renew')}
            </button>
          )}
        </div>
      )}
      {renew.isError && (
        <p role="alert" className="text-sm text-error-400">
          {t(dedicatedErrorKey(renew.error))}
        </p>
      )}
      {!occupied && (
        <>
          {!data.eligible && (
            <p className="rounded-lg border border-dark-600 px-3 py-2 text-sm text-dark-200">
              {t('dedicatedServers.paidRequired')}
            </p>
          )}
          <p className="flex items-center gap-2 text-sm text-dark-200">
            <Wallet className="h-4 w-4 shrink-0 text-accent-400" aria-hidden="true" />
            {t('dedicatedServers.balance', { price: money(data.balance_kopeks) })}
          </p>
          {!data.available.length && <p className="text-sm">{t('dedicatedServers.outOfStock')}</p>}
          <div className="space-y-2">
            {data.available.map((stock) => (
              <article
                key={stock.id}
                className="min-w-0 space-y-3 rounded-xl border border-dark-600 bg-dark-900/40 p-4"
                data-private-offer
              >
                <h3 className="break-words text-xl font-semibold leading-tight">{stock.name}</h3>
                {stock.host_names.length > 0 && (
                  <details className="group text-sm">
                    <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-accent-400 [&::-webkit-details-marker]:hidden">
                      <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t('dedicatedServers.includedHosts')}
                      <ChevronDown
                        className="ml-auto h-4 w-4 shrink-0 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <PrivateHosts names={stock.host_names} />
                  </details>
                )}
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-dark-600 pt-3">
                  <strong className="break-words text-2xl font-bold tabular-nums">
                    {money(stock.price_kopeks)}
                  </strong>
                  <span className="text-sm text-dark-200" data-private-term>
                    {t('dedicatedServers.termLabel')}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={
                    !data.eligible || data.balance_kopeks < stock.price_kopeks || purchase.isPending
                  }
                  className="min-h-11 w-full rounded-lg bg-accent-500 px-4 font-semibold text-white disabled:opacity-50 sm:w-auto"
                  data-private-action
                  onClick={() => {
                    if (userId === undefined) return;
                    purchase.reset();
                    setCheckout({ stock, key: crypto.randomUUID(), userId });
                  }}
                >
                  {t('dedicatedServers.buyFromBalance')}
                </button>
                {data.eligible && data.balance_kopeks < stock.price_kopeks && (
                  <p className="text-sm">
                    {t('dedicatedServers.errors.private_insufficient_balance')}
                  </p>
                )}
              </article>
            ))}
          </div>
          {confirm && (
            <div
              className="space-y-2 rounded-lg border border-dark-600 p-3"
              role="group"
              aria-label={t('dedicatedServers.confirm')}
            >
              <p className="break-words">
                {confirm.stock.name} ·{' '}
                {t('dedicatedServers.termPrice', { price: money(confirm.stock.price_kopeks) })}
              </p>
              <p className="text-sm text-dark-200">{t('dedicatedServers.termNotice')}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-accent-500 px-4 text-white disabled:opacity-50"
                  data-private-action
                  disabled={
                    purchase.isPending ||
                    !data.eligible ||
                    data.balance_kopeks < confirm.stock.price_kopeks
                  }
                  onClick={() =>
                    purchase.mutate({
                      server_id: confirm.stock.id,
                      price_kopeks: confirm.stock.price_kopeks,
                      request_key: confirm.key,
                    })
                  }
                >
                  {t('dedicatedServers.confirm')}
                </button>
                <button
                  type="button"
                  disabled={purchase.isPending}
                  className="min-h-11 rounded-lg border border-dark-600 px-4"
                  onClick={() => setCheckout(undefined)}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {purchase.isError && (
        <p role="alert" className="text-sm text-error-400">
          {t(dedicatedErrorKey(purchase.error))}
        </p>
      )}
    </section>
  );
}
