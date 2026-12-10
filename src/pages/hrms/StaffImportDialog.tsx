/**
 * Import staff from an Excel sheet. Two steps: "Check file" runs the import as a
 * dry run and shows what each row would do; "Import" then saves the valid rows.
 *
 * Accepts the full Export Excel layout and the short Neomed sheet (Employee
 * Code, Full Name, UAN, ESIC, WC, Department, Annual CTC); the server detects
 * which one it got.
 */
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Eye, EyeOff, Info, Loader2 } from 'lucide-react';
import Modal from '../../components/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dropzone } from '@/components/ui/dropzone';
import { downloadStaffImportTemplate } from '../../lib/hrmsExports';
import { importStaffXlsx, type StaffImportResult } from '../../lib/hrmsStaffImport';

interface Props {
  token: string;
  onClose: () => void;
  /** Called after rows were saved, with a short summary for a toast. */
  onImported: (summary: string) => void;
}

type Busy = 'check' | 'import' | 'full' | 'neomed' | null;

export default function StaffImportDialog({ token, onClose, onImported }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [defaultPassword, setDefaultPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preview, setPreview] = useState<StaffImportResult | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState('');
  const file = files[0];

  const setFile = (next: File[]) => {
    setFiles(next.slice(-1));
    setPreview(null);
    setError('');
  };

  const passwordError = defaultPassword && defaultPassword.length < 6
    ? 'The default password must be at least 6 characters.' : '';

  const check = async () => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('Choose an Excel file (.xlsx).');
      return;
    }
    if (passwordError) return;
    setBusy('check');
    setError('');
    try {
      setPreview(await importStaffXlsx(token, file, true, defaultPassword || undefined));
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : 'Could not check the file.');
    } finally {
      setBusy(null);
    }
  };

  const runImport = async () => {
    if (!file) return;
    setBusy('import');
    setError('');
    try {
      const r = await importStaffXlsx(token, file, false, defaultPassword || undefined);
      const parts = [`${r.created} added`, `${r.updated} updated`];
      if (r.failed) parts.push(`${r.failed} skipped`);
      const pw = r.default_password ? `. New staff sign in with password ${r.default_password} and must change it.` : '';
      onImported(`Import done: ${parts.join(', ')}${pw}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBusy(null);
    }
  };

  const template = async (layout: 'full' | 'neomed') => {
    setBusy(layout);
    try {
      await downloadStaffImportTemplate(token, layout);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not download the template.');
    } finally {
      setBusy(null);
    }
  };

  const errors = preview?.rows.filter((r) => r.action === 'error') ?? [];
  const ready = preview ? preview.created + preview.updated : 0;
  const ctcNew = preview?.rows.filter((r) => r.ctc_action === 'create').length ?? 0;
  const ctcChanged = preview?.rows.filter((r) => r.ctc_action === 'update').length ?? 0;

  const templateLink = (layout: 'full' | 'neomed', label: string) => (
    <button type="button" onClick={() => template(layout)} disabled={busy !== null}
      className="inline-flex w-fit items-center gap-1.5 font-medium text-primary hover:underline disabled:opacity-50">
      {busy === layout ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
      {label}
    </button>
  );

  return (
    <Modal title="Import staff from Excel" onClose={onClose} wide closeOnBackdropClick={busy === null}>
      <div className="grid gap-4 px-5 py-4 text-sm">
        <div className="grid gap-2 text-muted-foreground">
          <p>
            Two layouts are accepted: the <span className="font-medium text-foreground">full template</span> (the
            Export Excel columns) and the <span className="font-medium text-foreground">Neomed sheet</span> (Employee
            Code, Full Name, UAN, ESIC, WC Policy, Department, Annual CTC).
          </p>
          <p>
            Rows are matched to existing staff by email, then employee code, and updated; other rows add new staff.
            Blank cells and “NA” keep the current value.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {templateLink('full', 'Full template')}
            {templateLink('neomed', 'Neomed sheet template')}
          </div>
        </div>

        <Dropzone files={files} onFilesChange={setFile} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple={false} maxSizeMB={5} hint="Drop the Excel file here or click to browse" />

        <div className="grid gap-1.5">
          <label htmlFor="import-default-password" className="font-medium">Default password for new staff</label>
          <div className="relative">
            <Input id="import-default-password" type={showPassword ? 'text' : 'password'} value={defaultPassword}
              autoComplete="new-password" placeholder="Leave blank to use the standard default"
              onChange={(e) => { setDefaultPassword(e.target.value); setPreview(null); }} className="pr-10" />
            <button type="button" onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className={passwordError ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
            {passwordError || 'Used for new staff whose row has no Password. New staff sign in with their employee code or email and must set their own password at first login.'}
          </p>
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-destructive">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />{error}
          </p>
        )}

        {preview && (
          <div className="grid gap-3">
            <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-muted-foreground">
              <Info size={16} className="mt-0.5 shrink-0" />
              {preview.layout === 'neomed'
                ? <span>Detected the <span className="font-medium text-foreground">Neomed sheet</span>: “Department” is saved as the designation and “Annual CTC” as the monthly CTC on the salary structure.</span>
                : <span>Detected the <span className="font-medium text-foreground">full template</span> layout.</span>}
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border px-3 py-2"><div className="text-lg font-semibold">{preview.created}</div><div className="text-xs text-muted-foreground">New</div></div>
              <div className="rounded-lg border px-3 py-2"><div className="text-lg font-semibold">{preview.updated}</div><div className="text-xs text-muted-foreground">Update</div></div>
              <div className="rounded-lg border px-3 py-2"><div className={`text-lg font-semibold ${preview.failed ? 'text-destructive' : ''}`}>{preview.failed}</div><div className="text-xs text-muted-foreground">With errors</div></div>
            </div>
            <ul className="grid gap-1 text-muted-foreground">
              {preview.default_password && (
                <li>New staff without a Password column value get <span className="text-foreground font-medium">{preview.default_password}</span> and must change it at first login.</li>
              )}
              {preview.placeholder_emails > 0 && (
                <li>{preview.placeholder_emails} new staff have no email and will get a placeholder login.</li>
              )}
              {(ctcNew > 0 || ctcChanged > 0) && (
                <li>
                  Salary structures: {ctcNew > 0 && `${ctcNew} new`}{ctcNew > 0 && ctcChanged > 0 && ', '}{ctcChanged > 0 && `${ctcChanged} CTC changed`}.
                  New structures are also added to open payroll runs.
                </li>
              )}
              {preview.created_departments.length > 0 && (
                <li>New departments will be created: <span className="text-foreground">{preview.created_departments.join(', ')}</span></li>
              )}
              {preview.unknown_columns.length > 0 && (
                <li>Columns not recognised and ignored: <span className="text-foreground">{preview.unknown_columns.join(', ')}</span></li>
              )}
            </ul>
            {errors.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-muted text-muted-foreground">
                    <tr><th className="px-3 py-2 font-medium">Row</th><th className="px-3 py-2 font-medium">Employee</th><th className="px-3 py-2 font-medium">Problem</th></tr>
                  </thead>
                  <tbody>
                    {errors.map((r) => (
                      <tr key={r.row} className="border-t">
                        <td className="px-3 py-2 tabular-nums">{r.row}</td>
                        <td className="px-3 py-2">{r.employee_code || r.email || '—'}</td>
                        <td className="px-3 py-2 text-destructive">{r.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {ready > 0 && errors.length > 0 && (
              <p className="text-muted-foreground">Rows with errors will be skipped. Fix them in the sheet and import again, or import the valid rows now.</p>
            )}
            {ready > 0 && errors.length === 0 && (
              <p className="flex items-center gap-2 text-primary"><CheckCircle2 size={16} />All {ready} rows are ready to import.</p>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button variant="outline" size="sm" onClick={onClose} disabled={busy === 'import'}>Cancel</Button>
        {preview && ready > 0 ? (
          <Button variant="dark" size="sm" onClick={runImport} disabled={busy !== null}>
            {busy === 'import' && <Loader2 size={16} className="animate-spin" />}
            Import {ready} {ready === 1 ? 'row' : 'rows'}
          </Button>
        ) : (
          <Button variant="dark" size="sm" onClick={check} disabled={!file || busy !== null || !!passwordError}>
            {busy === 'check' && <Loader2 size={16} className="animate-spin" />}
            Check file
          </Button>
        )}
      </div>
    </Modal>
  );
}
