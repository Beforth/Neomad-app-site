/**
 * Staff import from Excel: POST /hrms/staff/import.
 *
 * Two layouts are accepted: the Staff "Export Excel" columns (`full`) and the
 * short company sheet (`neomed`: Sr. No., Employee Code, Full Name, UAN NO.,
 * ESIC NO., WC POLICY, Department, Annual CTC). Rows match existing employees
 * by email, then employee code, and update them; other rows create employees.
 * New employees without an email get a placeholder login, and the row's
 * Password or `defaultPassword`. With dryRun nothing is saved.
 */
import { getBaseUrl, notifyIfUnauthorized } from './api';

export interface StaffImportRow {
  row: number;
  email: string | null;
  employee_code: string | null;
  action: 'create' | 'update' | 'error';
  message: string | null;
  /** Set when the row sets the monthly CTC on a salary structure. */
  ctc_action: 'create' | 'update' | null;
}

export interface StaffImportResult {
  dry_run: boolean;
  layout: 'full' | 'neomed';
  total_rows: number;
  created: number;
  updated: number;
  failed: number;
  placeholder_emails: number;
  /** Password given to new staff whose row had none; null when none used it. */
  default_password?: string | null;
  created_departments: string[];
  ignored_columns: string[];
  unknown_columns: string[];
  rows: StaffImportRow[];
}

export async function importStaffXlsx(
  token: string,
  file: File,
  dryRun: boolean,
  defaultPassword?: string,
): Promise<StaffImportResult> {
  const form = new FormData();
  form.append('file', file);
  if (defaultPassword) form.append('default_password', defaultPassword);
  let res: Response;
  try {
    res = await fetch(`${getBaseUrl()}/hrms/staff/import?dry_run=${dryRun}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = (await res.json().catch(() => ({}))) as { detail?: unknown };
    throw new Error(typeof err.detail === 'string' ? err.detail : `Import failed (${res.status})`);
  }
  return res.json() as Promise<StaffImportResult>;
}
