import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import FormulaHelp from './FormulaHelp';
import {
  countFormulas, getFormulaMeta, getPayrollSettings, previewFormulas,
  type FormulaLine, type FormulaMeta, type FormulaPreview, type FormulaSet, type PayrollSettings, type StructureFields,
} from '../../lib/hrmsPayroll';

const label = 'block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1';
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const RULE_LABELS: Record<string, string> = {
  pay_days: 'Pay days in a month',
  basic_percent: 'Basic % of the rate',
  hra_percent: 'HRA % of basic',
  conveyance_percent: 'Conveyance % of basic',
  pf_employer_percent: 'PF employer %',
  esic_employer_percent: 'ESIC employer %',
  pf_wage_cap: 'PF wage ceiling (₹)',
};

type Append = (name: string) => void;

/** One formula text box. Remembers itself as the place the name chips type into. */
function FormulaInput({
  value, onChange, placeholder, disabled, focusRef,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  focusRef: React.MutableRefObject<Append | null>;
}) {
  return (
    <Input
      className="font-mono text-[13px]"
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => {
        focusRef.current = (name) => onChange(`${value}${value && !/[\s(+\-*/,<>=]$/.test(value) ? ' ' : ''}${name}`);
      }}
    />
  );
}

type Mode = 'fixed' | 'percent' | 'perday' | 'formula';

const NUM = '(\\d+(?:\\.\\d+)?)';
const RE_FIXED = new RegExp(`^\\s*${NUM}\\s*$`);
const RE_PERCENT = new RegExp(`^\\s*([a-z_]+)\\s*\\*\\s*${NUM}%\\s*$`, 'i');
const RE_PERDAY = new RegExp(`^\\s*${NUM}\\s*\\*\\s*days\\s*$`, 'i');

const MODE_LABEL: Record<Mode, string> = {
  fixed: 'Fixed amount', percent: 'Percent of', perday: 'Per day paid', formula: 'Formula',
};

/** Read an existing formula back into the simple choices, or fall back to the formula box. */
function readLine(formula: string, bases: string[]): { mode: Mode; amount: string; base: string } {
  const f = formula.trim();
  if (!f) return { mode: 'fixed', amount: '', base: bases[0] };
  let m = RE_FIXED.exec(f);
  if (m) return { mode: 'fixed', amount: m[1], base: bases[0] };
  m = RE_PERDAY.exec(f);
  if (m) return { mode: 'perday', amount: m[1], base: bases[0] };
  m = RE_PERCENT.exec(f);
  if (m && bases.includes(m[1].toLowerCase())) return { mode: 'percent', amount: m[2], base: m[1].toLowerCase() };
  return { mode: 'formula', amount: '', base: bases[0] };
}

function buildLine(mode: Mode, amount: string, base: string): string {
  const n = amount.trim();
  if (!n || Number.isNaN(Number(n))) return '';
  if (mode === 'fixed') return n;
  if (mode === 'perday') return `${n} * days`;
  if (mode === 'percent') return `${base} * ${n}%`;
  return '';
}

/** One extra earning or deduction, set up with a few plain choices instead of a typed formula. */
function SimpleLine({
  line, kind, canEdit, focusRef, onChange, onRemove,
}: {
  line: FormulaLine;
  kind: 'extra_earnings' | 'extra_deductions';
  canEdit: boolean;
  focusRef: React.MutableRefObject<Append | null>;
  onChange: (l: FormulaLine) => void;
  onRemove: () => void;
}) {
  const bases = kind === 'extra_earnings'
    ? [['basic', 'Basic salary'], ['ctc', 'Monthly CTC']]
    : [['gross', 'Gross pay'], ['basic', 'Basic salary'], ['ctc', 'Monthly CTC']];
  const baseKeys = bases.map((b) => b[0]);
  const initial = readLine(line.formula, baseKeys);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [amount, setAmount] = useState(initial.amount);
  const [base, setBase] = useState(initial.base);

  const apply = (m: Mode, a: string, b: string) => {
    setMode(m); setAmount(a); setBase(b);
    if (m !== 'formula') onChange({ ...line, formula: buildLine(m, a, b) });
  };
  const word = kind === 'extra_earnings' ? 'Adds' : 'Takes off';
  const baseLabel = bases.find((b) => b[0] === base)?.[1].toLowerCase();
  const sentence =
    mode === 'fixed' ? (amount ? `${word} ₹${amount} every month.` : '')
    : mode === 'perday' ? (amount ? `${word} ₹${amount} for each day paid, so a full month of 26 days is ₹${(Number(amount) * 26).toLocaleString('en-IN')}.` : '')
    : mode === 'percent' ? (amount ? `${word} ${amount}% of ${baseLabel}.` : '')
    : '';

  return (
    <div className="space-y-2.5 rounded-lg border border-border p-3">
      <div className="flex items-center gap-2">
        <Input value={line.label} disabled={!canEdit} placeholder="Name on the payslip, e.g. Attendance bonus" onChange={(e) => onChange({ ...line, label: e.target.value })} />
        {canEdit && <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove line" onClick={onRemove}><Trash2 /></Button>}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="How it is worked out">
        {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
          <button key={m} type="button" disabled={!canEdit} aria-pressed={mode === m}
            onClick={() => (m === 'formula' ? setMode('formula') : apply(m, amount, base))}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${mode === m ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>
            {MODE_LABEL[m]}
          </button>
        ))}
      </div>
      {mode === 'formula' ? (
        <div className="space-y-2">
          <FormulaInput focusRef={focusRef} disabled={!canEdit} placeholder="e.g. basic * 5%" value={line.formula} onChange={(v) => onChange({ ...line, formula: v })} />
          <Input value={line.key ?? ''} disabled={!canEdit} placeholder="Short name (only if a later line uses this one)" className="font-mono text-[13px]"
            onChange={(e) => onChange({ ...line, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') || undefined })} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {mode !== 'percent' && <span className="text-muted-foreground">₹</span>}
          <Input type="number" min="0" step="any" className="w-28" value={amount} disabled={!canEdit} placeholder={mode === 'percent' ? '5' : '500'} onChange={(e) => apply(mode, e.target.value, base)} />
          {mode === 'percent' && (
            <>
              <span className="text-muted-foreground">% of</span>
              <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={base} disabled={!canEdit} onChange={(e) => apply(mode, amount, e.target.value)}>
                {bases.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
            </>
          )}
          {mode === 'perday' && <span className="text-muted-foreground">for each day paid</span>}
          {mode === 'fixed' && <span className="text-muted-foreground">every month</span>}
        </div>
      )}
      {sentence && <p className="text-[11px] text-muted-foreground">{sentence}</p>}
    </div>
  );
}

/**
 * Custom payroll formulas: replace a built-in line, add extra earning or deduction lines,
 * and (for templates and people) set their own values for the rules.
 * The sample at the bottom is worked out by the server, so it always matches payroll.
 */
export default function FormulaEditor({
  value, onChange, scope, fields, defaultOpen = false, linesOpen = false,
}: {
  value: FormulaSet;
  onChange: (next: FormulaSet) => void;
  /** company = the default for everyone; set = one template or one person, layered over the company default */
  scope: 'company' | 'set';
  fields?: StructureFields;
  /** Start expanded (used when the pay model is Custom formula). */
  defaultOpen?: boolean;
  /** Show the built-in lines (basic, HRA, PF ...) with their formulas straight away, like a sheet. */
  linesOpen?: boolean;
}) {
  const { token, user } = useAuth();
  const role = user?.role as string | undefined;
  const canEdit = role === 'admin' || role === 'super_admin';
  const [open, setOpen] = useState(defaultOpen);
  const [meta, setMeta] = useState<FormulaMeta | null>(null);
  const [company, setCompany] = useState<PayrollSettings | null>(null);
  const [showNames, setShowNames] = useState(false);
  const [advanced, setAdvanced] = useState(linesOpen || Object.keys(value.overrides ?? {}).length > 0);
  const [sampleCtc, setSampleCtc] = useState('30000');
  const [sampleDays, setSampleDays] = useState('26');
  const [result, setResult] = useState<FormulaPreview | null>(null);
  const [problem, setProblem] = useState('');
  const focusRef = useRef<Append | null>(null);
  const count = countFormulas(value);

  useEffect(() => {
    if (!open || !token || meta) return;
    getFormulaMeta(token).then(setMeta).catch((e) => setProblem(e instanceof Error ? e.message : 'Could not load'));
    if (scope === 'set') getPayrollSettings(token).then(setCompany).catch(() => undefined);
  }, [open, token, meta, scope]);

  // Start the sample from the form's own CTC once, when it is opened.
  useEffect(() => {
    if (open && Number(fields?.ctc) > 0) setSampleCtc(String(Number(fields?.ctc)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || !token) return;
    const timer = setTimeout(() => {
      previewFormulas(token, {
        formulas: value,
        base: scope === 'company' ? 'none' : 'company',
        ctc: Number(sampleCtc) || 0,
        days: Number(sampleDays) || 0,
        fields,
      })
        .then((r) => { setResult(r); setProblem(''); })
        .catch((e) => { setResult(null); setProblem(e instanceof Error ? e.message : 'Could not work this out'); });
    }, 600);
    return () => clearTimeout(timer);
  }, [open, token, value, scope, sampleCtc, sampleDays, fields]);

  const setOverride = (key: string, text: string) => {
    const next = { ...(value.overrides ?? {}) };
    if (text === '') delete next[key]; else next[key] = text;
    onChange({ ...value, overrides: next });
  };
  const setRule = (key: string, text: string) => {
    const next = { ...(value.rules ?? {}) };
    if (text === '') delete next[key]; else next[key] = key === 'esic_wages_rule' ? text : Number(text);
    onChange({ ...value, rules: next });
  };
  const setLines = (kind: 'extra_earnings' | 'extra_deductions', lines: FormulaLine[]) =>
    onChange({ ...value, [kind]: lines });

  const companyRule = (key: string): string => {
    const r = company?.rules;
    if (!r) return '';
    const map: Record<string, number> = {
      pay_days: r.payDays, basic_percent: r.basicPercent, hra_percent: r.hraPercent,
      conveyance_percent: r.conveyancePercent, pf_employer_percent: r.pfEmployerPercent,
      esic_employer_percent: r.esicEmployerPercent, pf_wage_cap: r.pfWageCap,
    };
    return String(map[key] ?? '');
  };

  const lineEditor = (kind: 'extra_earnings' | 'extra_deductions', title: string, hint: string) => {
    const lines = value[kind] ?? [];
    return (
      <div className="space-y-2">
        <div>
          <p className={label}>{title}</p>
          <p className="text-[11px] text-muted-foreground">{hint}</p>
        </div>
        {lines.map((line, i) => (
          <SimpleLine key={i} line={line} kind={kind} canEdit={canEdit} focusRef={focusRef}
            onChange={(l) => setLines(kind, lines.map((x, j) => (j === i ? l : x)))}
            onRemove={() => setLines(kind, lines.filter((_, j) => j !== i))} />
        ))}
        {canEdit && <Button type="button" size="sm" variant="outline" onClick={() => setLines(kind, [...lines, { label: '', formula: '' }])}><Plus size={13} />{kind === 'extra_earnings' ? 'Add an earning' : 'Add a deduction'}</Button>}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-border">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left" aria-expanded={open}>
        <span>
          <span className="text-sm font-semibold">Extra earnings and deductions</span>
          {count > 0 && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">{count} customised</span>}
          <span className="block text-[11px] text-muted-foreground">
            {scope === 'company'
              ? 'Add your own earnings and deductions, like a bonus or a fine. Nothing here changes the usual calculation.'
              : 'Add earnings or deductions for this one only. The company ones still apply.'}
          </span>
        </span>
        <ChevronDown size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-5 border-t border-border p-4">
          {!canEdit && <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Only an admin can change formulas. You can see what is set.</p>}

          {lineEditor('extra_earnings', 'Extra earnings', 'Anything added to pay on top of the usual lines, like a bonus or an allowance.')}
          {lineEditor('extra_deductions', 'Extra deductions', 'Anything taken off pay after PF, ESIC and tax, like a fine or a canteen charge.')}

          <div className="rounded-lg border border-dashed border-border">
            <button type="button" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced} className="flex w-full items-center justify-between px-3 py-2 text-left">
              <span className="text-xs font-semibold text-muted-foreground">{linesOpen ? 'Salary lines: type a formula for any line, like a cell in the sheet' : 'Advanced: change how a built-in line is worked out'}</span>
              <ChevronDown size={14} className={`transition-transform ${advanced ? 'rotate-180' : ''}`} />
            </button>
            {advanced && (
              <div className="space-y-5 border-t border-dashed border-border p-3">
          <div className="space-y-3">
            <div>
              <p className={label}>Lines you can change</p>
              <p className="text-[11px] text-muted-foreground">Type a formula to replace a line. The grey text is how it is worked out now. Percent works: <code>basic * 12%</code>.</p>
            </div>
            {(meta?.lines ?? []).map((line) => {
              const custom = value.overrides?.[line.key];
              return (
                <div key={line.key}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[13px] font-medium">{line.label} <span className="font-mono text-[11px] text-muted-foreground">{line.key}</span></span>
                    {custom === undefined && canEdit && (
                      <button type="button" className="text-[11px] font-semibold text-primary hover:underline" onClick={() => setOverride(line.key, line.default)}>Start from the built-in formula</button>
                    )}
                    {custom !== undefined && canEdit && (
                      <button type="button" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground" onClick={() => setOverride(line.key, '')}><RotateCcw size={11} />Use built-in</button>
                    )}
                  </div>
                  <FormulaInput focusRef={focusRef} disabled={!canEdit} value={custom ?? ''} placeholder={line.default} onChange={(v) => setOverride(line.key, v)} />
                </div>
              );
            })}
          </div>

          <div>
            <button type="button" className="text-xs font-semibold text-primary" onClick={() => setShowNames((v) => !v)}>{showNames ? 'Hide' : 'Show'} the formula guide (names, IF, ROUND ...)</button>
            {showNames && meta && (
              <div className="mt-2 rounded-md bg-muted/50 p-3">
                <FormulaHelp meta={meta} onPick={(name) => focusRef.current?.(name)} />
              </div>
            )}
          </div>

              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className={label}>Try it</p>
            <div className="mb-3 flex gap-3">
              <div className="w-32"><label className="mb-1 block text-[11px] text-muted-foreground">Sample CTC</label><Input type="number" value={sampleCtc} onChange={(e) => setSampleCtc(e.target.value)} /></div>
              <div className="w-24"><label className="mb-1 block text-[11px] text-muted-foreground">Days worked</label><Input type="number" value={sampleDays} onChange={(e) => setSampleDays(e.target.value)} /></div>
            </div>
            {problem && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{problem}</p>}
            {result && !problem && (
              <div className="grid gap-4 text-[13px] sm:grid-cols-2">
                <div>
                  <p className="mb-1 font-semibold">Earnings</p>
                  {result.earnings.map((l) => <div key={l.label} className="flex justify-between"><span>{l.label}</span><span>{inr(l.amount)}</span></div>)}
                  <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold"><span>Gross</span><span>{inr(result.gross)}</span></div>
                </div>
                <div>
                  <p className="mb-1 font-semibold">Deductions</p>
                  {result.deductions.map((l) => <div key={l.label} className="flex justify-between"><span>{l.label}</span><span>{inr(l.amount)}</span></div>)}
                  <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold"><span>Net pay</span><span>{inr(result.net_pay)}</span></div>
                  <div className="mt-1 flex justify-between text-muted-foreground"><span>Employer PF + ESIC</span><span>{inr(result.employer_total_cost)}</span></div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
