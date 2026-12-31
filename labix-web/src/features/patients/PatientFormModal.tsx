import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import type { Patient } from '../../domain/types';
import { RELATION_OPTIONS, relationLabel } from '../../lib/relations';
import { findLikelyDuplicate } from '../../lib/patientDedup';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { Drawer } from '../../components/ui/Drawer';

const GENDER_OPTIONS = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];

interface FormValues {
  mobile: string;
  name: string;
  relation: string;
  gender: string;
  age: string;
  email?: string;
  address?: string;
}

// Registration keyed by mobile, but a mobile can hold several family members.
// Typing a known mobile lists the existing members (so staff don't duplicate)
// and lets them add another. Pass `editPatient` to edit one member.
export function PatientFormModal({
  show,
  onClose,
  onCreated,
  editPatient,
}: {
  show: boolean;
  onClose: () => void;
  onCreated?: (p: Patient) => void;
  editPatient?: Patient | null;
}) {
  const qc = useQueryClient();
  const isEdit = !!editPatient;
  const [error, setError] = useState('');
  const [members, setMembers] = useState<Patient[]>([]);
  const [dupWarn, setDupWarn] = useState<Patient | null>(null); // likely duplicate pending confirm
  const { register, handleSubmit, reset, getValues, control, formState } = useForm<FormValues>();

  // Prefill when editing a specific member.
  useEffect(() => {
    if (show && editPatient) {
      reset({
        mobile: editPatient.mobile,
        name: editPatient.name,
        relation: editPatient.relation ?? 'SELF',
        gender: editPatient.gender,
        age: String(editPatient.age),
        email: editPatient.email ?? '',
        address: editPatient.address ?? '',
      });
    } else if (show) {
      reset({ mobile: '', name: '', relation: 'SELF', gender: '', age: '', email: '', address: '' });
    }
  }, [show, editPatient, reset]);

  const close = () => {
    reset();
    setMembers([]);
    setDupWarn(null);
    setError('');
    onClose();
  };

  // Lookup on mobile blur — shows existing members on this number (for context);
  // we are registering a NEW member, so fields are left for the new person.
  const lookup = async () => {
    const mobile = getValues('mobile');
    if (!/^[0-9]{10}$/.test(mobile)) return;
    const list = await unwrap<Patient[]>(api.get('/patients/lookup', { params: { mobile } }));
    setMembers(list);
  };

  const mutation = useMutation({
    mutationFn: ({ v, force }: { v: FormValues; force?: boolean }) => {
      const body = {
        name: v.name,
        relation: v.relation,
        gender: v.gender,
        age: Number(v.age),
        email: v.email || undefined,
        address: v.address || undefined,
      };
      return isEdit
        ? unwrap<Patient>(api.patch(`/patients/${editPatient!.id}`, body))
        : unwrap<Patient>(api.post('/patients', { mobile: v.mobile, ...body, force }));
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['patients'] });
      onCreated?.(p);
      close();
    },
    onError: (e) => setError(errMessage(e)),
  });

  const submit = (v: FormValues, force = false) => {
    setError('');
    // Soft dedup on register: warn once before adding a likely duplicate.
    if (!isEdit && !force) {
      const dup = findLikelyDuplicate(members, { name: v.name, gender: v.gender, age: Number(v.age) });
      if (dup) { setDupWarn(dup); return; }
    }
    setDupWarn(null);
    mutation.mutate({ v, force });
  };

  return (
    <Drawer
      open={show}
      onClose={close}
      icon={isEdit ? 'bi-pencil' : 'bi-person-plus'}
      title={isEdit ? 'Edit Patient' : 'Register Patient'}
      footer={
        <>
          <Button variant="light" className="border" onClick={close}>Cancel</Button>
          <Button type="submit" form="patient-form" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : isEdit ? 'Save Changes' : 'Register'}
          </Button>
        </>
      }
    >
      <Form id="patient-form" onSubmit={handleSubmit((v) => submit(v))} noValidate>
        {error && <Alert variant="danger" className="py-2">{error}</Alert>}

        {!isEdit && members.length > 0 && (
          <div className="lx-card lx-card-pad mb-3">
            <div className="lx-stat-label mb-2">
              <i className="bi bi-people me-1" />{members.length} patient{members.length > 1 ? 's' : ''} already on this number
            </div>
            {members.map((mm) => (
              <div key={mm.id} className="d-flex justify-content-between py-1" style={{ fontSize: 'var(--lx-text-sm)' }}>
                <span><strong>{mm.name}</strong> <span className="lx-badge lx-badge-muted ms-1">{relationLabel(mm.relation)}</span></span>
                <span className="text-muted">{mm.gender?.[0]} · {mm.age} yrs</span>
              </div>
            ))}
            <p className="lx-page-sub mb-0 mt-2">Adding another family member below.</p>
          </div>
        )}

        {dupWarn && (
          <Alert variant="warning" className="py-2">
            <div className="mb-2">
              <i className="bi bi-exclamation-triangle me-1" />
              <strong>{dupWarn.name}</strong> ({dupWarn.gender?.[0]} · {dupWarn.age} yrs · {relationLabel(dupWarn.relation)}) already
              looks registered on this number.
            </div>
            <div className="d-flex gap-2">
              <Button size="sm" variant="light" className="border" onClick={() => { setDupWarn(null); }}>Use existing</Button>
              <Button size="sm" variant="warning" onClick={() => submit(getValues(), true)} disabled={mutation.isPending}>
                Create anyway
              </Button>
            </div>
          </Alert>
        )}

        <div className="row g-3">
            <div className="col-12">
              <Form.Label>Mobile Number</Form.Label>
              <Form.Control
                inputMode="numeric"
                placeholder="10-digit mobile"
                maxLength={10}
                readOnly={isEdit}
                plaintext={isEdit}
                {...register('mobile', { required: 'Mobile is required', pattern: { value: /^[0-9]{10}$/, message: 'Enter 10 digits' } })}
                onBlur={isEdit ? undefined : lookup}
                isInvalid={!!formState.errors.mobile}
              />
              {isEdit && <Form.Text muted>Mobile is the patient key and cannot be changed.</Form.Text>}
              <Form.Control.Feedback type="invalid">{formState.errors.mobile?.message}</Form.Control.Feedback>
            </div>
            <div className="col-12 col-sm-7">
              <Form.Label>Full Name</Form.Label>
              <Form.Control {...register('name', { required: 'Name is required' })} isInvalid={!!formState.errors.name} />
              <Form.Control.Feedback type="invalid">{formState.errors.name?.message}</Form.Control.Feedback>
            </div>
            <div className="col-12 col-sm-5">
              <Form.Label>Relation</Form.Label>
              <Controller
                control={control}
                name="relation"
                render={({ field }) => (
                  <SearchableSelect value={field.value || 'SELF'} onChange={field.onChange} options={RELATION_OPTIONS} />
                )}
              />
            </div>
            <div className="col-7">
              <Form.Label>Gender</Form.Label>
              <Controller
                control={control}
                name="gender"
                rules={{ required: true }}
                render={({ field }) => (
                  <SearchableSelect
                    value={field.value || ''}
                    onChange={field.onChange}
                    placeholder="Select…"
                    options={GENDER_OPTIONS}
                    invalid={!!formState.errors.gender}
                  />
                )}
              />
            </div>
            <div className="col-5">
              <Form.Label>Age</Form.Label>
              <Form.Control type="number" {...register('age', { required: 'Age', min: 0, max: 130 })} isInvalid={!!formState.errors.age} />
            </div>
            <div className="col-12">
              <Form.Label>Email <span className="text-muted">(optional)</span></Form.Label>
              <Form.Control type="email" {...register('email')} />
            </div>
            <div className="col-12">
              <Form.Label>Address <span className="text-muted">(optional)</span></Form.Label>
              <Form.Control as="textarea" rows={2} {...register('address')} />
            </div>
        </div>
      </Form>
    </Drawer>
  );
}
