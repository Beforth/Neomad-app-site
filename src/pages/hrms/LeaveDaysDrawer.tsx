import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { changeLeaveDay, listLeaveTypes, type LeaveRequestOut, type LeaveTypeOut } from '@/lib/hrmsLeave';
import type { MarkTarget } from './MarkAttendanceDrawer';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

type Pending = { date: string; action: 'remove' | 'attendance' } | null;

/**
 * One day per line for a stretch of someone's leave. Each day can be made paid or unpaid,
 * or taken out of the leave and marked with attendance (present, late, half day ...).
 */
export default function LeaveDaysDrawer({
  token,
  name,
  userId,
  from,
  to,
  requests,
  onBack,
  onChanged,
  onMark,
}: {
  token: string;
  name: string;
  userId: number;
  from: string;
  to: string;
  /** All leave requests of the person (the list is reloaded by the parent after each change). */
  requests: LeaveRequestOut[];
  onBack: () => void;
  onChanged: () => Promise<void> | void;
  onMark: (t: MarkTarget) => void;
}) {
  const [types, setTypes] = useState<LeaveTypeOut[]>([]);
  const [paidTypeId, setPaidTypeId] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [armed, setArmed] = useState<Pending>(null);

  useEffect(() => { listLeaveTypes(token, 'active').then(setTypes).catch(() => setTypes([])); }, [token]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onBack(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const paidTypes = types.filter((t) => !t.is_leave_without_pay);

  const days = useMemo(() => {
    const live = requests.filter((r) => r.user_id === userId && (r.status === 'approved' || r.status === 'pending'));
    const out: { date: string; req: LeaveRequestOut | null; paid: boolean }[] = [];
    const end = parse(to);
    for (let d = parse(from); d <= end; d.setDate(d.getDate() + 1)) {
      const date = iso(d);
      const req = live.find((r) => r.start_date.slice(0, 10) <= date && r.end_date.slice(0, 10) >= date) ?? null;
      // Paid days come first in a request, as the policy split fills them.
      const idx = req ? Math.round((d.getTime() - parse(req.start_date.slice(0, 10)).getTime()) / 86_400_000) : 0;
      out.push({ date, req, paid: !!req && idx < Number(req.paid_days ?? req.days) });
    }
    return out;
  }, [requests, userId, from, to]);

  const defaultPaidType = (req: LeaveRequestOut) => {
    if (paidTypeId) return paidTypeId;
    if (paidTypes.some((t) => t.id === req.leave_type_id)) return req.leave_type_id;
    return paidTypes[0]?.id;
  };

  const run = async (date: string, req: LeaveRequestOut, action: 'paid' | 'unpaid' | 'remove', after?: () => void) => {
    setBusy(date);
    setArmed(null);
    try {
      await changeLeaveDay(token, req.id, { day: date, action, leave_type_id: action === 'paid' ? defaultPaidType(req) : undefined });
      await onChanged();
      toast.success(action === 'remove' ? 'Day taken out of the leave' : `Day set to ${action}`, name);
      after?.();
    } catch (e) {
      toast.error('Could not change the day', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const markDay = (date: string) =>
    onMark({ userId, name, date, recordId: null, recordStatus: null, checkIn: null, checkOut: null });

  const fmt = (d: string) => parse(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const btn = 'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50';

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 animate-in bg-black/40 motion-reduce:animate-none" onClick={onBack} aria-hidden />
      <aside role="dialog" aria-label="Leave days" className="relative flex h-full w-full max-w-lg animate-slide-right flex-col bg-card shadow-xl motion-reduce:animate-none">
        <header className="flex items-start justify-between border-b border-border px-5 py-4">
          <div className="flex items-start gap-2">
            <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back"><ArrowLeft /></Button>
            <div>
              <h2 className="text-base font-semibold">Leave days</h2>
              <p className="text-[13px] text-muted-foreground">{name}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Close"><X /></Button>
        </header>

        <div className="border-b border-border bg-muted px-5 py-3 text-xs text-muted-foreground">
          <p>Make a day paid or unpaid, or take it out of the leave and mark it present, late, half day and so on.</p>
          {paidTypes.length > 1 && (
            <label className="mt-2 flex items-center gap-2">
              <span>Paid days use</span>
              <select className="h-7 rounded-md border border-input bg-background px-2 text-xs" value={paidTypeId ?? ''} onChange={(e) => setPaidTypeId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">the leave type of that day</option>
                {paidTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
        </div>

        <ul className="flex-1 divide-y divide-border overflow-y-auto">
          {days.map(({ date, req, paid }) => {
            const working = busy === date;
            return (
              <li key={date} className="px-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{fmt(date)}</p>
                    <p className="text-xs text-muted-foreground">
                      {req ? `${req.leave_type_name ?? 'Leave'} · ${paid ? 'Paid' : 'Unpaid'}${req.status === 'pending' ? ' · Pending' : ''}` : 'Not on leave'}
                    </p>
                  </div>
                  {working && <Spinner />}
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {req ? (
                    armed?.date === date ? (
                      <>
                        <span className="self-center text-xs text-muted-foreground">
                          {armed.action === 'attendance' ? 'Take this day out of the leave and mark attendance?' : 'Take this day out of the leave?'}
                        </span>
                        <Button size="xs" disabled={working} onClick={() => run(date, req, 'remove', armed.action === 'attendance' ? () => markDay(date) : undefined)}>Yes</Button>
                        <Button size="xs" variant="outline" onClick={() => setArmed(null)}>No</Button>
                      </>
                    ) : (
                      <>
                        {!paid && <button type="button" disabled={working} className={`${btn} hover:bg-accent`} onClick={() => run(date, req, 'paid')}>Make paid</button>}
                        {paid && <button type="button" disabled={working} className={`${btn} hover:bg-accent`} onClick={() => run(date, req, 'unpaid')}>Make unpaid</button>}
                        <button type="button" disabled={working} className={`${btn} hover:bg-accent`} onClick={() => setArmed({ date, action: 'attendance' })}>Mark present or other</button>
                        <button type="button" disabled={working} className={`${btn} border-destructive/30 text-destructive hover:bg-destructive/10`} onClick={() => setArmed({ date, action: 'remove' })}>Remove leave</button>
                      </>
                    )
                  ) : (
                    <button type="button" className={`${btn} hover:bg-accent`} onClick={() => markDay(date)}>Mark attendance</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
