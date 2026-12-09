import type { PayEntry } from '../../lib/hrmsPayroll';

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The working behind a payslip, in the order the salary sheet shows it: CTC, rate, days,
 * earned amount, ESIC wages and what the employer pays. Admin view only (not printed).
 */
export default function PayCalcPanel({ entry }: { entry: PayEntry }) {
  const c = entry.calc;
  if (!c || !(c.ratePerMonth > 0)) return null;
  const days = entry.paidDays ?? entry.presentDays;
  const basic = entry.earnings.find((l) => l.label.toLowerCase().startsWith('basic'))?.amount;
  const rows: [string, string, string?][] = [
    ['Monthly CTC', inr(entry.ctc ?? 0)],
    ['Rate per month', inr(c.ratePerMonth), 'CTC less the employer PF and ESIC that sit inside it'],
    ['Pay days in the month', c.payDays ? String(c.payDays) : '-', 'Set on the run. A run without one uses Payroll settings'],
    ['Days paid', String(days)],
    ['Earned for the days paid', inr(c.earnedCtc), 'Rate ÷ pay days × days paid'],
    ['Basic, full month', inr(c.fullBasic)],
    ['Basic, earned', basic != null ? inr(basic) : '-', 'Full-month basic ÷ pay days × days paid'],
    ['ESIC wages', inr(c.esicWages), 'The amount ESIC is charged on'],
    ['Employer PF', inr(entry.employerPf ?? 0)],
    ['Employer ESIC', inr(entry.employerEsic ?? 0)],
    ['Total employer cost', inr(entry.employerTotalCost ?? 0), 'Net pay deductions apart, what the company spends'],
  ];
  return (
    <section className="print:hidden rounded-xl border border-border bg-card p-4" aria-label="How this was worked out">
      <h3 className="mb-0.5 text-sm font-semibold">How this was worked out</h3>
      <p className="mb-3 text-[11px] text-muted-foreground">Same columns as the salary sheet, so you can check a row against it.</p>
      <dl className="grid gap-x-8 gap-y-1.5 text-[13px] sm:grid-cols-2">
        {rows.map(([k, v, hint]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 border-b border-border/50 pb-1">
            <dt className="text-muted-foreground">{k}{hint && <span className="block text-[10px] text-muted-foreground/70">{hint}</span>}</dt>
            <dd className="font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {c.formulaError && <p className="mt-2 text-xs text-destructive">{c.formulaError}</p>}
    </section>
  );
}
