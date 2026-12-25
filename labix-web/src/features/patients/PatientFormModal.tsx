import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { api, errMessage, unwrap } from '../../lib/api';
import type { Patient } from '../../domain/types';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

const GENDER_OPTIONS = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];

interface FormValues {
  mobile: string;
  name: string;
  gender: string;
  age: string;
  email?: string;
  address?: string;
}

// Single-form registration keyed by mobile. Typing a known mobile auto-fills.
// Pass `editPatient` to edit an existing record instead of creating one.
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
  const [found, setFound] = useState<Patient | null>(null);
  const { register, handleSubmit, reset, setValue, getValues, control, formState } = useForm<FormValues>();

  // Prefill when editing.
  useEffect(() => {
    if (show && editPatient) {
      reset({
        mobile: editPatient.mobile,
        name: editPatient.name,
        gender: editPatient.gender,
        age: String(editPatient.age),
        email: editPatient.email ?? '',
        address: editPatient.address ?? '',
      });
    }
  }, [show, editPatient, reset]);

  const close = () => {
    reset();
    setFound(null);
    setError('');
    onClose();
  };

  // Lookup on mobile blur — pre-fills an existing patient.
  const lookup = async () => {
    const mobile = getValues('mobile');
    if (!/^[0-9]{10}$/.test(mobile)) return;
    const p = await unwrap<Patient | null>(api.get('/patients/lookup', { params: { mobile } }));
    if (p) {
      setFound(p);
      setValue('name', p.name);
      setValue('gender', p.gender);
      setValue('age', String(p.age));
      setValue('email', p.email ?? '');
      setValue('address', p.address ?? '');
    } else {
      setFound(null);
    }
  };

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const body = {
        name: v.name,
        gender: v.gender,
        age: Number(v.age),
        email: v.email || undefined,
        address: v.address || undefined,
      };
      return isEdit
        ? unwrap<Patient>(api.patch(`/patients/${editPatient!.id}`, body))
        : unwrap<Patient>(api.post('/patients', { mobile: v.mobile, ...body }));
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['patients'] });
      onCreated?.(p);
      close();
    },
    onError: (e) => setError(errMessage(e)),
  });

  return (
    <Modal show={show} onHide={close} centered>
      <Form onSubmit={handleSubmit((v) => { setError(''); mutation.mutate(v); })} noValidate>
        <Modal.Header closeButton>
          <Modal.Title style={{ fontWeight: 800, color: 'var(--lx-navy)', fontSize: '1.15rem' }}>
            {isEdit ? 'Edit Patient' : 'Register Patient'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}
          {found && !isEdit && (
            <Alert variant="warning" className="py-2">
              A patient with this mobile already exists — update their details on the patient page instead.
            </Alert>
          )}
          <div className="row g-3">
            <div className="col-12">
              <Form.Label>Mobile Number</Form.Label>
              <Form.Control
                inputMode="numeric"
                placeholder="10-digit mobile"
                readOnly={isEdit}
                plaintext={isEdit}
                {...register('mobile', { required: 'Mobile is required', pattern: { value: /^[0-9]{10}$/, message: 'Enter 10 digits' } })}
                onBlur={isEdit ? undefined : lookup}
                isInvalid={!!formState.errors.mobile}
              />
              {isEdit && <Form.Text muted>Mobile is the patient key and cannot be changed.</Form.Text>}
              <Form.Control.Feedback type="invalid">{formState.errors.mobile?.message}</Form.Control.Feedback>
            </div>
            <div className="col-12">
              <Form.Label>Full Name</Form.Label>
              <Form.Control {...register('name', { required: 'Name is required' })} isInvalid={!!formState.errors.name} />
              <Form.Control.Feedback type="invalid">{formState.errors.name?.message}</Form.Control.Feedback>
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
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" className="border" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={mutation.isPending || (!!found && !isEdit)}>
            {mutation.isPending ? 'Saving…' : isEdit ? 'Save Changes' : 'Register'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
