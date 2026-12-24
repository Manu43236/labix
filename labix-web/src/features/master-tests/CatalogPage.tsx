import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import { rupeesPlain, toPaise } from '../../lib/fmt';
import type { CatalogItem } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { EmptyState } from '../../components/ui/EmptyState';

export function CatalogPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['catalog'],
    queryFn: () => unwrap<CatalogItem[]>(api.get('/master-tests/catalog')),
  });

  const save = useMutation({
    mutationFn: (p: { masterTestId: string; enabled: boolean; price: number }) =>
      unwrap(api.put(`/master-tests/catalog/${p.masterTestId}`, { enabled: p.enabled, price: p.price })),
    onMutate: (p) => setSavingId(p.masterTestId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
    onError: (e) => setError(errMessage(e)),
    onSettled: () => setSavingId(''),
  });

  const grouped = useMemo(() => {
    const rows = (data ?? []).filter(
      (t) => !search || t.name.toLowerCase().includes(search.toLowerCase()) || t.code.toLowerCase().includes(search.toLowerCase()),
    );
    const map = new Map<string, CatalogItem[]>();
    for (const t of rows) {
      if (!map.has(t.category)) map.set(t.category, []);
      map.get(t.category)!.push(t);
    }
    return [...map.entries()];
  }, [data, search]);

  const priceOf = (t: CatalogItem) => prices[t.masterTestId] ?? rupeesPlain(t.price);

  const toggle = (t: CatalogItem, enabled: boolean) =>
    save.mutate({ masterTestId: t.masterTestId, enabled, price: toPaise(priceOf(t)) });

  const savePrice = (t: CatalogItem) =>
    save.mutate({ masterTestId: t.masterTestId, enabled: t.enabled, price: toPaise(priceOf(t)) });

  if (isLoading) return <Loader full />;

  const enabledCount = (data ?? []).filter((t) => t.enabled).length;

  return (
    <>
      <PageHeader
        title="Test Catalog"
        subtitle={`${enabledCount} of ${data?.length ?? 0} tests enabled for your lab`}
        actions={
          <Form.Control
            placeholder="Search tests…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 240 }}
          />
        }
      />
      {error && <div className="alert alert-danger py-2">{error}</div>}

      {grouped.length === 0 ? (
        <EmptyState icon="bi-list-check" title="No tests match your search" />
      ) : (
        grouped.map(([category, items]) => (
          <div key={category} className="mb-4">
            <h2 className="lx-page-title" style={{ fontSize: '1rem', marginBottom: '.6rem' }}>
              {category}
            </h2>
            <div className="row g-2">
              {items.map((t) => (
                <div className="col-12 col-md-6 col-xl-4" key={t.masterTestId}>
                  <div
                    className="lx-card lx-card-pad h-100 d-flex flex-column"
                    style={{ opacity: t.enabled ? 1 : 0.72, borderColor: t.enabled ? 'var(--lx-teal)' : 'var(--lx-border)' }}
                  >
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <strong style={{ color: 'var(--lx-navy)' }}>{t.name}</strong>
                        <div><span className="lx-badge lx-badge-muted">{t.code}</span></div>
                      </div>
                      <Form.Check
                        type="switch"
                        checked={t.enabled}
                        disabled={savingId === t.masterTestId}
                        onChange={(e) => toggle(t, e.target.checked)}
                      />
                    </div>
                    <div className="mt-3 d-flex align-items-center gap-2">
                      <span className="input-group-text" style={{ borderRadius: 'var(--lx-radius-sm)', background: 'var(--lx-surface-2)' }}>₹</span>
                      <Form.Control
                        type="number"
                        step="any"
                        value={priceOf(t)}
                        onChange={(e) => setPrices((p) => ({ ...p, [t.masterTestId]: e.target.value }))}
                        disabled={!t.enabled}
                      />
                      <Button
                        size="sm"
                        variant="outline-primary"
                        disabled={!t.enabled || savingId === t.masterTestId}
                        onClick={() => savePrice(t)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </>
  );
}
