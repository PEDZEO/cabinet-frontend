import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  dedicatedErrorKey,
  dedicatedServersApi,
  formatDedicatedPrice,
  type PrivateStock,
} from '@/api/dedicatedServers';
import { useAuthStore } from '@/store/auth';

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
    onSuccess: () => setRenewal(undefined),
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
  return (
    <section
      className="min-w-0 space-y-3 rounded-xl border border-dark-700 bg-dark-800 p-4 text-dark-100"
      data-testid="dedicated-server-store"
    >
      <h2 className="text-lg font-semibold">{t('dedicatedServers.title')}</h2>
      {lease && (
        <div className="space-y-1 break-words text-sm" aria-live="polite">
          <h3 className="font-semibold">{lease.server.name}</h3>
          <p>{t(`dedicatedServers.status.${lease.status}`)}</p>
          {occupied && <p>{lease.server.host_names.join(' · ')}</p>}
          {lease.status === 'active' && lease.expires_at && (
            <p>
              {t('dedicatedServers.expires', {
                date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
                  new Date(lease.expires_at),
                ),
              })}
            </p>
          )}
        </div>
      )}
      {lease?.status === 'active' && lease.renewal_price_kopeks !== null && (
        <div className="space-y-2 rounded-lg border border-dark-600 p-3">
          <p className="text-sm">
            {t('dedicatedServers.renewPrice', {
              price: money(confirmRenew?.price ?? lease.renewal_price_kopeks),
            })}
          </p>
          {confirmRenew ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-lg bg-accent-500 px-4 text-white disabled:opacity-50"
                disabled={renew.isPending || data.balance_kopeks < confirmRenew.price}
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
              className="min-h-11 rounded-lg bg-accent-500 px-4 text-white disabled:opacity-50"
              disabled={data.balance_kopeks < lease.renewal_price_kopeks}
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
            <p className="text-sm text-dark-400">{t('dedicatedServers.paidRequired')}</p>
          )}
          <p className="text-sm text-dark-400">
            {t('dedicatedServers.balance', { price: money(data.balance_kopeks) })}
          </p>
          {!data.available.length && <p className="text-sm">{t('dedicatedServers.outOfStock')}</p>}
          <div className="space-y-2">
            {data.available.map((stock) => (
              <article key={stock.id} className="space-y-2 rounded-lg border border-dark-600 p-3">
                <h3 className="break-words font-medium">{stock.name}</h3>
                <p className="break-words text-sm text-dark-400">{stock.host_names.join(' · ')}</p>
                <p className="text-sm">
                  {t('dedicatedServers.termPrice', { price: money(stock.price_kopeks) })}
                </p>
                <button
                  type="button"
                  disabled={
                    !data.eligible || data.balance_kopeks < stock.price_kopeks || purchase.isPending
                  }
                  className="min-h-11 rounded-lg bg-accent-500 px-4 font-medium text-white disabled:opacity-50"
                  onClick={() => {
                    if (userId === undefined) return;
                    purchase.reset();
                    setCheckout({ stock, key: crypto.randomUUID(), userId });
                  }}
                >
                  {t('dedicatedServers.buy')}
                </button>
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
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-accent-500 px-4 text-white disabled:opacity-50"
                  disabled={purchase.isPending || !data.eligible}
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
