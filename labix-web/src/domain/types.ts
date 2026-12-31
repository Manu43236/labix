// Shared domain types mirroring the LABIX API.

export type Role =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'MANAGER'
  | 'RECEPTIONIST'
  | 'COLLECTOR'
  | 'TECHNICIAN'
  | 'PATHOLOGIST';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type SampleType = 'BLOOD' | 'URINE' | 'STOOL' | 'SERUM' | 'PLASMA' | 'SWAB' | 'OTHER';
export type InvoiceStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'CANCELLED';
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
export type WorkflowStatus =
  | 'PENDING'
  | 'COLLECTED'
  | 'RECEIVED'
  | 'IN_PROGRESS'
  | 'RESULTED'
  | 'VERIFIED';

export interface AuthUser {
  id: string;
  name: string;
  role: Role;
  tenantId: string | null;
  tenantName: string | null;
  tenantCode: string | null;
}

export interface Tenant {
  id: string;
  name: string;
  code: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  active: boolean;
  createdAt: string;
  _count?: { users?: number; patients?: number; invoices?: number; tenantTests?: number };
  users?: StaffUser[];
}

export interface StaffUser {
  id: string;
  name: string;
  role: Role;
  mobile: string | null;
  active: boolean;
  createdAt?: string;
}

export interface TestCategory {
  id: string;
  name: string;
}

export interface MasterTest {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  category?: { name: string };
  sampleType: SampleType;
  sampleTypes?: string | null; // JSON array of required sample types
  unit?: string | null;
  refRangeLow?: number | null;
  refRangeHigh?: number | null;
  refRangeText?: string | null;
  method?: string | null;
  basePrice: number;
  active: boolean;
}

export interface CatalogItem {
  masterTestId: string;
  code: string;
  name: string;
  category: string;
  sampleType: SampleType;
  basePrice: number;
  enabled: boolean;
  price: number;
}

export interface EnabledTest {
  masterTestId: string;
  code: string;
  name: string;
  category: string;
  sampleType: SampleType;
  unit?: string | null;
  refRangeLow?: number | null;
  refRangeHigh?: number | null;
  refRangeText?: string | null;
  price: number;
}

export type PatientRelation = 'SELF' | 'WIFE' | 'HUSBAND' | 'SON' | 'DAUGHTER' | 'FATHER' | 'MOTHER' | 'OTHER';

export interface Patient {
  id: string;
  number?: string | null; // PT-<lab>-<seq>
  name: string;
  mobile: string;
  relation: PatientRelation;
  gender: Gender;
  age: number;
  email?: string | null;
  address?: string | null;
  createdAt: string;
  invoices?: InvoiceSummary[];
}

export interface InvoiceSummary {
  id: string;
  visitNumber: string | null;
  number: string | null; // invoice no., null until first payment
  reportNumber?: string | null; // REP-<lab>-<seq>, null until first verification
  total: number;
  paid: number;
  status: InvoiceStatus;
  createdAt: string;
}

export interface InvoiceItem {
  id: string;
  number?: string | null; // TS-<lab>-<seq>
  masterTestId: string;
  testName: string;
  price: number;
  status: WorkflowStatus;
  resultValue?: string | null;
  resultUnit?: string | null;
  refRange?: string | null;
  resultFlag?: string | null;
  resultNote?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  cancelRemarks?: string | null;
  cancelledBy?: { name: string } | null;
  refundAmount?: number;
}

export interface Payment {
  id: string;
  amount: number;
  mode: PaymentMode;
  reference?: string | null;
  createdAt: string;
  receivedBy?: { name: string };
}

export interface Invoice {
  id: string;
  visitNumber: string | null; // always set by the API from creation
  number: string | null; // invoice no., null until first payment
  reportNumber?: string | null; // REP-<lab>-<seq>, null until first verification
  patientId: string;
  patient: { id?: string; name: string; mobile: string; gender?: Gender; age?: number };
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  balance?: number;
  status: InvoiceStatus;
  reportToken?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  cancelRemarks?: string | null;
  cancelledBy?: { name: string } | null;
  createdAt: string;
  items: InvoiceItem[];
  payments: Payment[];
  createdBy?: { name: string };
  _count?: { items: number };
}

export interface ReportData {
  invoice: {
    id: string;
    reportNumber?: string | null; // REP-<lab>-<seq>
    number: string | null; // invoice no., null until first payment
    visitNumber?: string | null;
    date: string;
    status: InvoiceStatus;
    total: number;
    paid: number;
    balance: number;
  };
  lab: Pick<Tenant, 'name' | 'code' | 'phone' | 'email' | 'address' | 'city'>;
  patient: { name: string; mobile: string; gender: Gender; age: number };
  items: Array<{
    id: string;
    testName: string;
    category: string;
    method?: string | null;
    status: WorkflowStatus;
    resultValue?: string | null;
    resultUnit?: string | null;
    refRange?: string | null;
    resultFlag?: string | null;
    resultNote?: string | null;
    enteredBy?: string | null;
    verifiedBy?: string | null;
    verifiedAt?: string | null;
    // Multi-parameter rows (empty for single-value tests). Flag is server-computed.
    parameters?: Array<{ id: string; name: string; value?: string | null; unit?: string | null; refRange?: string | null; flag?: string | null }>;
    specimens?: Array<{ sampleType: string; number?: string | null; serial: string | null; container?: string | null; capColour?: string | null }>;
  }>;
  locked: boolean;
}

export interface DashboardCard {
  key: string;
  label: string;
  value: number;
  money?: boolean;
}

export interface Dashboard {
  // Which role this payload was built for, and whether finance figures are
  // included (ADMIN/MANAGER only — the API, not the UI, gates revenue).
  role: Role;
  finance: boolean;
  // Role-specific operational counts (no revenue). Present for every role.
  cards: DashboardCard[];
  pipeline: Record<WorkflowStatus, number>;
  // Finance block — present only when `finance` is true.
  kpis?: {
    patients: number;
    invoices: number;
    billed: number;
    collected: number;
    outstanding: number;
    todayCollected: number;
    todayInvoices: number;
  };
  invoiceStatus?: Record<InvoiceStatus, number>;
  revenueTrend?: Array<{ date: string; amount: number }>;
}

export interface PlatformOverview {
  kpis: {
    tenants: number;
    activeTenants: number;
    patients: number;
    invoices: number;
    billed: number;
    collected: number;
  };
  tenants: Array<Tenant & { _count: { patients: number; invoices: number } }>;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
