import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { Controller, useForm } from 'react-hook-form';
import { api, errMessage, unwrap } from '../../lib/api';
import { rupees, toPaise } from '../../lib/fmt';
import type { MasterTest, TestCategory } from '../../domain/types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loader } from '../../components/ui/Loader';
import { DataView, Column } from '../../components/ui/DataView';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { ListLayout } from '../../components/ui/ListLayout';
import { Pagination } from '../../components/ui/Pagination';
import { useServerPaged } from '../../lib/useServerPaged';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { Drawer } from '../../components/ui/Drawer';
import { DetailGrid, DetailField } from '../../components/ui/DetailView';

const SAMPLE_TYPES = ['BLOOD', 'SERUM', 'PLASMA', 'URINE', 'STOOL', 'SWAB', 'OTHER'];

// Parse the stored sampleTypes JSON list, falling back to the single sampleType.
function sampleTypesOf(t: { sampleType: string; sampleTypes?: string | null }): string {
  if (t.sampleTypes) {
    try {
      const parsed = JSON.parse(t.sampleTypes);
      if (Array.isArray(parsed) && parsed.length) return parsed.map((s) => String(s).split('_').join(' ')).join(', ');
    } catch {
      /* ignore */
    }
  }
  return t.sampleType;
}

export function MasterLibraryPage() {
  const qc = useQueryClient();
  const [showTest, setShowTest] = useState(false);
  const [showCat, setShowCat] = useState(false);
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<MasterTest | null>(null);

  const list = useServerPaged<MasterTest>(['library'], '/master-tests/library', { search });
  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => unwrap<TestCategory[]>(api.get('/master-tests/categories')),
  });

  const columns: Column<MasterTest>[] = [
    {
      key: 'name',
      header: 'Test',
      primary: true,
      render: (t) => (
        <div>
          <strong style={{ color: 'var(--lx-navy)' }}>{t.name}</strong>{' '}
          <span className="lx-badge lx-badge-muted">{t.code}</span>
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (t) => t.category?.name ?? '—' },
    { key: 'sample', header: 'Sample', render: (t) => <span className="lx-badge lx-badge-info">{t.sampleType}</span> },
    { key: 'range', header: 'Reference', render: (t) => referenceText(t) },
    { key: 'price', header: 'Base Price', render: (t) => <strong>{rupees(t.basePrice)}</strong> },
  ];

  return (
    <>
      <ListLayout
        head={
          <>
            <PageHeader
              title="Master Test Library"
              subtitle="Shared catalogue — labs enable and price these for their own use"
              actions={
                <>
                  <Button variant="outline-primary" onClick={() => setShowCat(true)}>
                    <i className="bi bi-folder-plus me-1" /> Category
                  </Button>
                  <Button onClick={() => setShowTest(true)}>
                    <i className="bi bi-plus-lg me-1" /> New Test
                  </Button>
                </>
              }
            />
            <ListToolbar
              search={search}
              onSearch={setSearch}
              placeholder="Search test or code…"
              pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}
            />
          </>
        }
      >
        {list.isLoading ? (
          <Loader />
        ) : (
          <DataView
            columns={columns}
            rows={list.items}
            rowKey={(t) => t.id}
            onRowClick={(t) => setDetail(t)}
            empty={{ icon: 'bi-journal-medical', title: 'No tests in the library yet' }}
          />
        )}
      </ListLayout>

      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        icon="bi-flask"
        title={detail ? <>{detail.name} <span className="lx-badge lx-badge-muted ms-1">{detail.code}</span></> : ''}
      >
        {detail && (
          <DetailGrid>
            <DetailField label="Category">{detail.category?.name ?? '—'}</DetailField>
            <DetailField label="Sample types">{sampleTypesOf(detail)}</DetailField>
            <DetailField label="Unit">{detail.unit || '—'}</DetailField>
            <DetailField label="Reference">{referenceText(detail)}</DetailField>
            <DetailField label="Method">{detail.method || '—'}</DetailField>
            <DetailField label="Base price">{rupees(detail.basePrice)}</DetailField>
          </DetailGrid>
        )}
      </Drawer>

      <CategoryModal show={showCat} onClose={() => setShowCat(false)} onSaved={() => qc.invalidateQueries({ queryKey: ['categories'] })} />
      <TestModal
        show={showTest}
        onClose={() => setShowTest(false)}
        categories={categories ?? []}
        sampleTypes={SAMPLE_TYPES}
        onSaved={() => qc.invalidateQueries({ queryKey: ['library'] })}
      />
    </>
  );
}

function referenceText(t: MasterTest): string {
  if (t.refRangeText) return t.refRangeText;
  if (t.refRangeLow != null && t.refRangeHigh != null) return `${t.refRangeLow}–${t.refRangeHigh} ${t.unit ?? ''}`.trim();
  return '—';
}

function CategoryModal({ show, onClose, onSaved }: { show: boolean; onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, formState } = useForm<{ name: string }>();
  const mutation = useMutation({
    mutationFn: (v: { name: string }) => unwrap(api.post('/master-tests/categories', v)),
    onSuccess: () => {
      onSaved();
      reset();
      onClose();
    },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open={show}
      onClose={onClose}
      width={420}
      icon="bi-folder-plus"
      title="New Category"
      footer={
        <>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="category-form" disabled={mutation.isPending}>Save</Button>
        </>
      }
    >
      <Form id="category-form" onSubmit={handleSubmit((v) => { setError(''); mutation.mutate(v); })}>
        {error && <Alert variant="danger" className="py-2">{error}</Alert>}
        <Form.Label>Category Name</Form.Label>
        <Form.Control placeholder="e.g. Hematology" {...register('name', { required: true })} isInvalid={!!formState.errors.name} />
      </Form>
    </Drawer>
  );
}

interface TestForm {
  code: string;
  name: string;
  categoryId: string;
  sampleType: string;
  unit?: string;
  refRangeLow?: string;
  refRangeHigh?: string;
  refRangeText?: string;
  method?: string;
  basePriceRupees: string;
}

function TestModal({
  show,
  onClose,
  categories,
  sampleTypes,
  onSaved,
}: {
  show: boolean;
  onClose: () => void;
  categories: TestCategory[];
  sampleTypes: string[];
  onSaved: () => void;
}) {
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, control, formState } = useForm<TestForm>();

  const mutation = useMutation({
    mutationFn: (v: TestForm) =>
      unwrap(
        api.post('/master-tests/library', {
          code: v.code.toUpperCase(),
          name: v.name,
          categoryId: v.categoryId,
          sampleType: v.sampleType,
          unit: v.unit || undefined,
          refRangeLow: v.refRangeLow ? Number(v.refRangeLow) : undefined,
          refRangeHigh: v.refRangeHigh ? Number(v.refRangeHigh) : undefined,
          refRangeText: v.refRangeText || undefined,
          method: v.method || undefined,
          basePrice: toPaise(v.basePriceRupees),
        }),
      ),
    onSuccess: () => {
      onSaved();
      reset();
      onClose();
    },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Drawer
      open={show}
      onClose={onClose}
      width={720}
      icon="bi-flask"
      title="New Master Test"
      footer={
        <>
          <Button variant="light" className="border" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="master-test-form" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save Test'}</Button>
        </>
      }
    >
      <Form id="master-test-form" onSubmit={handleSubmit((v) => { setError(''); mutation.mutate(v); })} noValidate>
        {error && <Alert variant="danger" className="py-2">{error}</Alert>}
        <div className="row g-3">
            <div className="col-md-8">
              <Form.Label>Test Name</Form.Label>
              <Form.Control {...register('name', { required: true })} isInvalid={!!formState.errors.name} placeholder="Complete Blood Count" />
            </div>
            <div className="col-md-4">
              <Form.Label>Code</Form.Label>
              <Form.Control {...register('code', { required: true })} isInvalid={!!formState.errors.code} placeholder="CBC" style={{ textTransform: 'uppercase' }} />
            </div>
            <div className="col-md-6">
              <Form.Label>Category</Form.Label>
              <Controller
                control={control}
                name="categoryId"
                rules={{ required: true }}
                render={({ field }) => (
                  <SearchableSelect
                    value={field.value || ''}
                    onChange={field.onChange}
                    placeholder="Select…"
                    options={categories.map((c) => ({ value: c.id, label: c.name }))}
                    invalid={!!formState.errors.categoryId}
                  />
                )}
              />
            </div>
            <div className="col-md-6">
              <Form.Label>Sample Type</Form.Label>
              <Controller
                control={control}
                name="sampleType"
                rules={{ required: true }}
                render={({ field }) => (
                  <SearchableSelect
                    value={field.value || ''}
                    onChange={field.onChange}
                    placeholder="Select…"
                    options={sampleTypes.map((s) => ({ value: s, label: s }))}
                  />
                )}
              />
            </div>
            <div className="col-md-3">
              <Form.Label>Unit</Form.Label>
              <Form.Control {...register('unit')} placeholder="g/dL" />
            </div>
            <div className="col-md-3">
              <Form.Label>Ref Low</Form.Label>
              <Form.Control type="number" step="any" {...register('refRangeLow')} />
            </div>
            <div className="col-md-3">
              <Form.Label>Ref High</Form.Label>
              <Form.Control type="number" step="any" {...register('refRangeHigh')} />
            </div>
            <div className="col-md-3">
              <Form.Label>Base Price (₹)</Form.Label>
              <Form.Control type="number" step="any" {...register('basePriceRupees', { required: true })} isInvalid={!!formState.errors.basePriceRupees} />
            </div>
            <div className="col-md-6">
              <Form.Label>Range Text (if non-numeric)</Form.Label>
              <Form.Control {...register('refRangeText')} placeholder="e.g. Negative / Non-reactive" />
            </div>
            <div className="col-md-6">
              <Form.Label>Method</Form.Label>
              <Form.Control {...register('method')} placeholder="e.g. Spectrophotometry" />
            </div>
          </div>
      </Form>
    </Drawer>
  );
}
