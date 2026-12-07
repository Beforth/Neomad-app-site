import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { PageHeader } from '@/components/ui/app-shell';
import { getAttendanceRecords, type AttendanceRecordOut } from '../../lib/hrmsApi';
import { listUserBiometricPins } from '../../lib/api';
import MarkAttendanceDrawer, { type MarkTarget } from './MarkAttendanceDrawer';

const pad = (n: number) => String(n).padStart(2, '0');
const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

interface Person {
  userId: number;
  name: string;
  byDay: Map<number, AttendanceRecordOut>;
}

/** Monthly check-in / check-out sheet: one block per employee, days across the top. */
export default function AttendanceSheet() {
  const { token } = useAuth();
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [records, setRecords] = useState<AttendanceRecordOut[]>([]);
  const [pins, setPins] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [markTarget, setMarkTarget] = useState<MarkTarget | null>(null);
  const [reload, setReload] = useState(0);

  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const isSunday = (day: number) => new Date(y, m - 1, day).getDay() === 0;
  const today = new Date();
  const todayDay = today.getFullYear() === y && today.getMonth() + 1 === m ? today.getDate() : -1;

  const shift = (delta: number) => setMonth(monthKey(new Date(y, m - 1 + delta, 1)));

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    getAttendanceRecords(token, { from_date: `${month}-01`, to_date: `${month}-${pad(daysInMonth)}` })
      .then((r) => { if (!cancelled) setRecords(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load attendance'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, month, daysInMonth, reload]);

  // Biometric ids are optional: the sheet still works if this call is not allowed.
  useEffect(() => {
    if (!token) return;
    listUserBiometricPins(token)
      .then((list) => {
        const by: Record<number, string[]> = {};
        list.filter((p) => p.is_active).forEach((p) => { (by[p.user_id] ||= []).push(p.pin_on_device); });
        setPins(Object.fromEntries(Object.entries(by).map(([k, v]) => [Number(k), [...new Set(v)].join(', ')])));
      })
      .catch(() => {});
  }, [token]);

  const people = useMemo<Person[]>(() => {
    const map = new Map<number, Person>();
    records.forEach((r) => {
      let p = map.get(r.user_id);
      if (!p) { p = { userId: r.user_id, name: r.staff_name || r.staff_email || `User ${r.user_id}`, byDay: new Map() }; map.set(r.user_id, p); }
      p.byDay.set(Number(r.date.slice(8, 10)), r);
    });
    const q = query.trim().toLowerCase();
    return [...map.values()]
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (pins[p.userId] || '').toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [records, query, pins]);

  const headCell = 'min-w-14 border-b border-l px-2 py-1.5 text-center text-xs font-medium tabular-nums';

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Attendance sheet"
        description="Check in and check out for every day of the month"
        actions={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or biometric id" className="w-60 pl-8" />
            </div>
            <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft /></Button>
            <span className="min-w-32 text-center text-sm font-medium">
              {new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </span>
            <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label="Next month"><ChevronRight /></Button>
          </div>
        }
      />

      {loading ? (
        <Card className="p-12 text-center text-sm text-muted-foreground"><Spinner className="mr-2 inline-block" /> Loading…</Card>
      ) : error ? (
        <Card className="p-8 text-center text-sm text-destructive">{error}</Card>
      ) : people.length === 0 ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">No attendance records for this month.</Card>
      ) : (
        people.map((p) => (
          <Card key={p.userId} className="overflow-hidden">
            <div className="flex flex-wrap items-baseline gap-x-3 border-b px-4 py-3">
              <h3 className="text-sm font-semibold">{p.name}</h3>
              <span className="text-xs text-muted-foreground">
                {pins[p.userId] ? `Biometric id: ${pins[p.userId]}` : 'No biometric id'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 w-28 min-w-28 border-b bg-card" />
                    {days.map((d) => (
                      <th key={d} className={`${headCell} ${isSunday(d) ? 'bg-muted text-muted-foreground' : ''} ${d === todayDay ? 'text-primary' : ''}`}>{d}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {([['Check in', 'check_in'], ['Check out', 'check_out']] as const).map(([label, key]) => (
                    <tr key={key} className="border-b last:border-b-0">
                      <th className="sticky left-0 z-10 bg-card px-4 py-2 text-left text-[13px] font-medium">{label}</th>
                      {days.map((d) => {
                        const rec = p.byDay.get(d);
                        const value = rec?.[key];
                        const missed = !!rec && key === 'check_out' && !!rec.check_in && !rec.check_out && d !== todayDay;
                        const date = `${month}-${pad(d)}`;
                        const open = () => setMarkTarget({
                          userId: p.userId, name: p.name, date,
                          recordId: rec?.id ?? null, recordStatus: rec?.status ?? null,
                          checkIn: rec?.check_in ?? null, checkOut: rec?.check_out ?? null,
                        });
                        return (
                          <td key={d} className={`${isSunday(d) ? 'bg-muted/60' : ''} ${rec?.status === 'absent' ? 'text-destructive' : ''} border-l p-0`}>
                            <button type="button" onClick={open}
                              aria-label={`${p.name}, ${date}: ${label} ${value || 'not set'}. Click to edit`}
                              title={rec ? `${rec.status.replace('_', ' ')}${rec.hours_worked ? ` · ${rec.hours_worked} h` : ''}. Click to edit` : 'Click to set attendance'}
                              className="block h-9 w-full min-w-14 px-2 text-center text-[13px] tabular-nums outline-none transition-colors hover:bg-accent focus-visible:bg-accent">
                              {value || (rec?.status === 'absent' && key === 'check_in' ? 'A' : '')}
                              {missed && <span className="text-warning" title="No check out">?</span>}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}

      {markTarget && token && (
        <MarkAttendanceDrawer target={markTarget} token={token} onClose={() => setMarkTarget(null)} onSaved={() => setReload((n) => n + 1)} />
      )}
    </div>
  );
}
