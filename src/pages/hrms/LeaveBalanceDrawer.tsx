import { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface LeaveBalanceRow {
  id: number;
  startDate: string;
  endDate: string;
  days: number;
  status: string;
  reason: string;
}

const fmt = (d: string) => {
  const [y, m, day] = d.split('T')[0].split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Right-hand panel listing the leave requests behind one number on a leave balance card. */
export default function LeaveBalanceDrawer({
  title,
  subtitle,
  note,
  breakdown,
  selectedId,
  onSelectBreakdown,
  rows,
  onPick,
  onClose,
}: {
  title: string;
  subtitle: string;
  note?: string;
  /** Per leave type split of the number that was clicked. */
  breakdown?: { id: number; label: string; value: number }[];
  /** Which breakdown line is chosen; clicking a line again clears it. */
  selectedId?: number | null;
  onSelectBreakdown?: (id: number | null) => void;
  rows: LeaveBalanceRow[];
  onPick?: (id: number) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-in bg-black/40 motion-reduce:animate-none" onClick={onClose} aria-hidden />
      <aside role="dialog" aria-label={title} className="relative flex h-full w-full max-w-md animate-slide-right flex-col bg-card shadow-xl motion-reduce:animate-none">
        <header className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="text-[13px] text-muted-foreground">{subtitle}</p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close"><X /></Button>
        </header>
        <div className="flex-1 overflow-y-auto">
          {note && <p className="border-b border-border bg-muted px-5 py-3 text-xs text-muted-foreground">{note}</p>}
          {breakdown && (
            <ul className="divide-y divide-border border-b border-border">
              {breakdown.map((b) => (
                <li key={b.id}>
                  <button type="button" aria-pressed={selectedId === b.id}
                    onClick={() => onSelectBreakdown?.(selectedId === b.id ? null : b.id)}
                    className={`flex w-full items-center justify-between px-5 py-2.5 text-left text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted ${selectedId === b.id ? 'bg-accent' : ''}`}>
                    <span>{b.label}</span>
                    <span className="font-semibold tabular-nums text-primary underline-offset-2 hover:underline">{b.value}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">No leave requests behind this number.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" disabled={!onPick} onClick={() => onPick?.(r.id)} className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left outline-none transition-colors ${onPick ? 'hover:bg-muted focus-visible:bg-muted' : 'cursor-default'}`}>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {fmt(r.startDate)}{r.endDate !== r.startDate ? ` to ${fmt(r.endDate)}` : ''}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{r.reason || 'No reason given'}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold tabular-nums">{r.days} {r.days === 1 ? 'day' : 'days'}</span>
                      <span className="block text-[11px] capitalize text-muted-foreground">{r.status}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
