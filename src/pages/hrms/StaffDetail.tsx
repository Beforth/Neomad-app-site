/**
 * Read-only view of one employee: everything filled in on their record, grouped
 * like the Add/Edit Staff form, plus their salary structure and uploaded documents.
 * Fields left empty are not listed; a section with nothing filled says so.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit2, FileText, Mail, Phone, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listWorkingLocations } from '../../lib/api';
import {
  DOC_TYPES, EMPLOYEE_TYPE_OPTIONS, GENDER_OPTIONS, SALARY_TYPE_OPTIONS,
  getOrgChart, getStaff, listStaffDocuments, type StaffDocument, type StaffOut,
} from '../../lib/hrmsStaff';
import { listSalaryStructures, type SalaryStructure } from '../../lib/hrmsPayroll';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/app-shell';

const ROLE_COLORS: Record<string, string> = {
  super_admin: 'bg-destructive/10 text-destructive',
  admin: 'bg-purple-50 text-purple-700',
  manager: 'bg-info/10 text-info',
  delivery: 'bg-muted text-foreground/70',
  staff: 'bg-accent text-accent-foreground',
};

const CHECKIN_OUTSIDE: Record<string, string> = {
  not_allowed: 'Not allowed', needs_approval: 'Needs approval', allowed: 'Allowed',
};
const PAY_MODELS: Record<string, string> = { monthly: 'Monthly', shift: 'Per shift', custom: 'Custom formula' };

type Value = ReactNode | string | number | null | undefined;

function isFilled(v: Value): boolean {
  return !(v === null || v === undefined || (typeof v === 'string' && v.trim() === ''));
}

function inr(n: number | null | undefined): string | null {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return null;
  return `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function fmtDate(d: string | null | undefined): string | null {
  if (!d) return null;
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(d: string | null | undefined): string | null {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function phone(cc: string | null | undefined, num: string | null | undefined): string | null {
  if (!num) return null;
  return cc ? `${cc} ${num}` : num;
}

function label(options: readonly { value: string; label: string }[], v: string | null | undefined): string | null {
  if (!v) return null;
  return options.find((o) => o.value === v)?.label ?? v;
}

function yesNo(v: boolean | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  return v ? 'Yes' : 'No';
}

/** A titled card listing only the filled rows. */
function Section({ title, rows, children }: { title: string; rows?: [string, Value][]; children?: ReactNode }) {
  const filled = (rows ?? []).filter(([, v]) => isFilled(v));
  const empty = filled.length === 0 && !children;
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {empty ? (
        <p className="mt-3 text-sm text-muted-foreground/70">Nothing filled in.</p>
      ) : (
        <>
          {filled.length > 0 && (
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {filled.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="mt-0.5 break-words text-sm text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {children}
        </>
      )}
    </Card>
  );
}

function BackToStaff() {
  return (
    <Link to="/hrms/staff"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
      <ArrowLeft size={16} /> Back to Staff
    </Link>
  );
}

export default function StaffDetail() {
  const { staffId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const id = Number(staffId);

  const [staff, setStaff] = useState<StaffOut | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState<Record<number, string>>({});
  const [managerName, setManagerName] = useState<string | null>(null);
  const [structure, setStructure] = useState<SalaryStructure | null>(null);
  const [docs, setDocs] = useState<StaffDocument[]>([]);

  useEffect(() => {
    if (!token || !id) return;
    let alive = true;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const s = await getStaff(token, id);
        if (!alive) return;
        setStaff(s);
        // Lookups for names and extras; any of them failing just hides that part.
        const [locs, org, structs, documents] = await Promise.allSettled([
          listWorkingLocations(token),
          s.reports_to_id ? getOrgChart(token) : Promise.resolve([]),
          listSalaryStructures(token, true),
          listStaffDocuments(token, id),
        ]);
        if (!alive) return;
        if (locs.status === 'fulfilled') setBranches(Object.fromEntries(locs.value.map((l) => [l.id, l.name])));
        if (org.status === 'fulfilled' && s.reports_to_id) {
          setManagerName(org.value.find((p) => p.id === s.reports_to_id)?.name ?? `Employee #${s.reports_to_id}`);
        }
        if (structs.status === 'fulfilled') setStructure(structs.value.find((x) => x.userId === id) ?? null);
        if (documents.status === 'fulfilled') setDocs(documents.value);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load this employee.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [token, id]);

  if (loading) {
    return (
      <div className="space-y-4">
        <BackToStaff />
        <Card className="p-10 text-center">
          <p className="animate-pulse text-sm text-muted-foreground/70">Loading staff details...</p>
        </Card>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="space-y-4">
        <BackToStaff />
        <Card className="p-10 text-center">
          <p className="text-sm text-muted-foreground">{error || 'Staff member not found.'}</p>
        </Card>
      </div>
    );
  }

  const name = staff.full_name || staff.email.split('@')[0];
  const punch = (staff.punch_branch_ids ?? []).map((b) => branches[b] ?? `Branch #${b}`).join(', ');
  const base = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  const docLabel = (t: string) => {
    const d = DOC_TYPES.find((x) => x.value === t);
    return d ? (d.side ? `${d.label} (${d.side})` : d.label) : t;
  };
  const earnings = structure?.monthly;

  return (
    <div className="space-y-4">
      <BackToStaff />
      <PageHeader title="Staff details" description="Everything filled in on this employee's record" actions={
        <Button variant="dark" size="sm" onClick={() => navigate(`/hrms/staff/${staff.id}/edit`)}>
          <Edit2 size={16} />Edit
        </Button>
      } />

      <Card className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-lg font-semibold text-foreground/70">
            {name[0]?.toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">{name}</h2>
              {staff.employee_code && <span className="text-sm text-muted-foreground">#{staff.employee_code}</span>}
              <Badge className={staff.is_active ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'}>
                {staff.is_active ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            {(staff.designation || staff.department_name) && (
              <p className="text-sm text-muted-foreground">{[staff.designation, staff.department_name].filter(Boolean).join(' · ')}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground/80">
              <span className="inline-flex items-center gap-1.5"><Mail size={14} />{staff.email}</span>
              {staff.phone && <span className="inline-flex items-center gap-1.5"><Phone size={14} />{phone(staff.country_code, staff.phone)}</span>}
              {staff.role_codes.map((r) => (
                <Badge key={r} className={`capitalize ${ROLE_COLORS[r] || 'bg-muted text-foreground/70'}`}>
                  <Shield size={10} />{r.replace('_', ' ')}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Section title="Basic Details" rows={[
          ['Employee Code', staff.employee_code],
          ['Employee Name', staff.full_name],
          ['Display Name', staff.display_name],
          ['Mobile Number', phone(staff.country_code, staff.phone)],
          ['Email', staff.email],
          ['Gender', label(GENDER_OPTIONS, staff.gender)],
          ['Role', staff.role_codes.map((r) => r.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())).join(', ')],
          ['Department', staff.department_name],
          ['Reports to', managerName],
          ['Designation', staff.designation],
          ['Master Branch', staff.master_branch_name],
          ['Employee Type', label(EMPLOYEE_TYPE_OPTIONS, staff.employee_type)],
          ['Punch In Branch', punch],
          ['Door Lock Access', yesNo(staff.door_lock_permission)],
          ['Status', staff.is_active ? 'Active' : 'Inactive'],
        ]} />

        <Section title="Office Presence" rows={[
          ['Watch in the office', yesNo(staff.watch_in_office)],
          ['Check in outside the office', staff.checkin_outside_mode ? CHECKIN_OUTSIDE[staff.checkin_outside_mode] : null],
          ['Check out outside the office', staff.checkout_outside_allowed === null || staff.checkout_outside_allowed === undefined ? null : staff.checkout_outside_allowed ? 'Allowed' : 'Not allowed'],
        ]} />

        <Section title="Statutory & Insurance" rows={[
          ['Provident Fund (PF)', staff.pf_number],
          ['Universal Account Number (UAN)', staff.uan_number],
          ['Employee State Insurance (ESIC)', staff.esic_number],
          ['WC policy number', staff.wc_policy_no],
          ['Mediclaim policy number', staff.mediclaim_policy_no],
          ['Mediclaim policy period', staff.mediclaim_policy_period],
          ['Address', staff.address],
        ]} />

        <Section title="Salary Details" rows={[
          ['Date of Joining', fmtDate(staff.date_of_joining)],
          ['Salary Type', label(SALARY_TYPE_OPTIONS, staff.salary_type)],
          ['Monthly Salary', staff.monthly_salary ? inr(staff.monthly_salary) : null],
          ['Payroll Group', staff.payroll_group],
          ['Pay Model', structure ? PAY_MODELS[structure.payModel] ?? structure.payModel : null],
          ['CTC (monthly)', structure && structure.payModel !== 'shift' && structure.ctc ? inr(structure.ctc) : null],
          ['Shift Rate', structure && structure.payModel === 'shift' ? inr(structure.shiftRate) : null],
          ['Overtime Rate', structure && structure.overtimeRate ? `${inr(structure.overtimeRate)}/hr` : null],
          ['Basic', earnings?.basic ? inr(earnings.basic) : null],
          ['HRA', earnings?.hra ? inr(earnings.hra) : null],
          ['Conveyance', earnings?.conveyance ? inr(earnings.conveyance) : null],
          ['Special Allowance', earnings?.specialAllowance ? inr(earnings.specialAllowance) : null],
          ['Salary effective from', structure?.effectiveFrom],
        ]} />

        <Section title="Bank Details" rows={[
          ['Bank Name', staff.bank_name],
          ['Branch Name', staff.bank_branch_name],
          ['Account No', staff.bank_account_no],
          ['IFSC Code', staff.bank_ifsc],
        ]} />

        <Section title="Legal Documents" rows={[['Aadhaar Number', staff.aadhaar_number]]}>
          {docs.length > 0 && (
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {docs.map((d) => (
                <li key={d.id}>
                  <a href={`${base}${d.url}`} target="_blank" rel="noreferrer"
                    className="flex items-center gap-3 rounded-lg border p-2 transition-colors hover:bg-muted">
                    {d.content_type.startsWith('image/') ? (
                      <img src={`${base}${d.url}`} alt={docLabel(d.doc_type)} className="h-12 w-12 rounded object-cover" />
                    ) : (
                      <span className="grid h-12 w-12 place-items-center rounded bg-muted text-muted-foreground"><FileText size={18} /></span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{docLabel(d.doc_type)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{d.original_name || 'Open file'}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {!staff.aadhaar_number && docs.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground/70">Nothing filled in.</p>
          )}
        </Section>

        <Section title="Emergency Contact Information" rows={[
          ['Contact Person Name', staff.emergency_contact_name],
          ['Contact Number', phone(staff.emergency_contact_country_code, staff.emergency_contact_number)],
          ['Relation with the Contact', staff.emergency_contact_relation],
          ['Address', staff.emergency_contact_address],
        ]} />

        <Section title="Personal Information" rows={[
          ['Date of Birth', fmtDate(staff.date_of_birth)],
        ]} />

        <Section title="Reference">
          {staff.references.length > 0 ? (
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {staff.references.map((r, i) => (
                <div key={`${r.name}-${i}`}>
                  <dt className="text-xs text-muted-foreground">Reference {i + 1}</dt>
                  <dd className="mt-0.5 text-sm text-foreground">
                    {r.name}{r.contact_number ? ` · ${phone(r.country_code, r.contact_number)}` : ''}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground/70">Nothing filled in.</p>
          )}
        </Section>

        <Section title="Record" rows={[
          ['Created', fmtDateTime(staff.created_at)],
          ['Last updated', fmtDateTime(staff.updated_at)],
        ]} />
      </div>
    </div>
  );
}
