import { useEffect, useState } from 'react';
import { listLeaveRequests, type LeaveRequestOut } from '@/lib/hrmsLeave';
import LeaveBalanceDrawer from './LeaveBalanceDrawer';
import LeaveDaysDrawer from './LeaveDaysDrawer';
import MarkAttendanceDrawer, { type MarkTarget } from './MarkAttendanceDrawer';

export type LeaveFigure = 'allocated' | 'taken' | 'pending' | 'balance';

export interface LeaveTypeSplit {
  id: number;
  name: string;
  allocated: number;
  taken: number;
  pending: number;
  balance: number;
}

export interface LeaveDrill {
  userId: number;
  name: string;
  figure: LeaveFigure;
  types: LeaveTypeSplit[];
}

const TITLE: Record<LeaveFigure, string> = { allocated: 'Allocated', taken: 'Taken', pending: 'Pending', balance: 'Balance' };
const WHICH: Record<LeaveFigure, string[]> = {
  taken: ['approved'],
  pending: ['pending'],
  allocated: ['approved', 'pending'],
  balance: ['approved', 'pending'],
};
const NOTE: Record<LeaveFigure, string> = {
  taken: 'Approved leave, by leave type.',
  pending: 'Leave waiting for approval, by leave type.',
  allocated: 'Days allocated, by leave type. Requests that use them are listed below.',
  balance: 'Days left, by leave type. Requests that use the leave are listed below.',
};

/** What is behind one number of the leave balance report: the split by leave type, then the requests. */
export default function LeaveReportDrawer({ token, drill, onClose, onChanged }: { token: string; drill: LeaveDrill; onClose: () => void; onChanged?: () => void }) {
  const [all, setAll] = useState<LeaveRequestOut[] | null>(null);
  const [error, setError] = useState('');
  const [typeId, setTypeId] = useState<number | null>(null);
  const [days, setDays] = useState<{ from: string; to: string } | null>(null);
  const [mark, setMark] = useState<MarkTarget | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let off = false;
    listLeaveRequests(token)
      .then((r) => { if (!off) setAll(r); })
      .catch((e) => { if (!off) setError(e instanceof Error ? e.message : 'Failed to load leave requests'); });
    return () => { off = true; };
  }, [token, reloads]);

  // After a change: refresh this panel's list and the report behind it.
  const changed = async () => {
    setReloads((n) => n + 1);
    onChanged?.();
  };

  const typeName = new Map(drill.types.map((t) => [t.id, t.name]));
  const rows = (all ?? [])
    .filter((r) => r.user_id === drill.userId && WHICH[drill.figure].includes(r.status) && (typeId === null || r.leave_type_id === typeId))
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
    .map((r) => ({
      id: r.id, startDate: r.start_date, endDate: r.end_date, days: r.days, status: r.status,
      reason: `${typeName.get(r.leave_type_id) ?? r.leave_type_name ?? 'Leave'}${r.reason ? ` · ${r.reason}` : ''}`,
    }));

  const pick = (id: number) => {
    const r = (all ?? []).find((x) => x.id === id);
    if (r) setDays({ from: r.start_date.slice(0, 10), to: r.end_date.slice(0, 10) });
  };

  return (
    <>
    <LeaveBalanceDrawer
      title={`${TITLE[drill.figure]} leave`}
      subtitle={`${drill.name} · tap a request to change its days`}
      note={error || (all === null ? 'Loading…' : `${NOTE[drill.figure]} Tap a number to see only that leave type.`)}
      breakdown={drill.types.map((t) => ({ id: t.id, label: t.name, value: t[drill.figure] }))}
      selectedId={typeId}
      onSelectBreakdown={setTypeId}
      rows={rows}
      onPick={pick}
      onClose={onClose}
    />
    {days && all && (
      <LeaveDaysDrawer
        token={token} name={drill.name} userId={drill.userId} from={days.from} to={days.to}
        requests={all} onBack={() => setDays(null)} onChanged={changed} onMark={setMark}
      />
    )}
    {mark && <MarkAttendanceDrawer target={mark} token={token} onClose={() => setMark(null)} onSaved={changed} />}
    </>
  );
}
