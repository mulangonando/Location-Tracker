import { useEffect, useState, useCallback } from 'react';
import {
  BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts';
import * as XLSX from 'xlsx';
import api from '../api';
import { h1, card, labelStyle, inputStyle, btnPrimary } from '../styles';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Rep { id: string; full_name: string; email: string; }
interface HistoryPoint {
  latitude: number; longitude: number;
  accuracy: number | null; speed: number | null;
  captured_at: string; received_at: string;
}
interface HistoryResponse { total: number; points: HistoryPoint[]; }
interface RepTotal { id: string; name: string; fullName: string; total: number; }
interface DayPoint { date: string; count: number; }
interface HourPoint { hour: string; count: number; }

// ── Helpers ───────────────────────────────────────────────────────────────────

function utcMidnightDaysAgo(n: number): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - n));
}

function fmtDate(isoDay: string): string {
  return new Date(isoDay + 'T12:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function fillDays(points: HistoryPoint[], fromISO: string): DayPoint[] {
  const byDay = new Map<string, number>();
  points.forEach(p => {
    const day = p.captured_at.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  });
  const result: DayPoint[] = [];
  const cursor = new Date(fromISO.slice(0, 10) + 'T00:00:00Z');
  const today = utcMidnightDaysAgo(0);
  while (cursor <= today) {
    const key = cursor.toISOString().slice(0, 10);
    result.push({ date: fmtDate(key), count: byDay.get(key) ?? 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function KpiTile({ label, value, color, loading }: { label: string; value: number; color: string; loading: boolean }) {
  return (
    <div style={{ ...card, flex: '1 1 160px' }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 }}>
        {label}
      </div>
      <div style={{ fontSize: 38, fontWeight: 800, color, lineHeight: 1 }}>
        {loading ? '—' : value.toLocaleString()}
      </div>
    </div>
  );
}

function SectionHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div style={{ borderLeft: '4px solid #1A56DB', paddingLeft: 14, marginBottom: 20, marginTop: 36 }}>
      <div style={{ fontSize: 17, fontWeight: 700, color: '#111827' }}>{title}</div>
      {sub && <div style={{ fontSize: 13, color: '#6B7280', marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function Reports() {
  const [reps, setReps]       = useState<Rep[]>([]);
  const [loading, setLoading] = useState(true);

  const [kpi, setKpi] = useState({ totalReps: 0, activeToday: 0, pointsToday: 0, pointsWeek: 0 });
  const [repTotals, setRepTotals] = useState<RepTotal[]>([]);
  const [hourlyData, setHourlyData] = useState<HourPoint[]>([]);

  const [activityDays, setActivityDays]     = useState(7);
  const [activityRepId, setActivityRepId]   = useState('all');
  const [activityData, setActivityData]     = useState<DayPoint[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);

  const [exportRepId, setExportRepId] = useState('all');
  const [exportFrom, setExportFrom]   = useState('');
  const [exportTo, setExportTo]       = useState('');
  const [exporting, setExporting]     = useState(false);
  const [exportMsg, setExportMsg]     = useState('');

  // ── Initial load: KPI tiles, Chart A (all-time), Chart C (hourly) ─────────
  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const { data: repList } = await api.get<Rep[]>('/admin/users');
        setReps(repList);
        if (repList.length === 0) return;

        const weekFrom = utcMidnightDaysAgo(7).toISOString();
        const todayStartMs = utcMidnightDaysAgo(0).getTime();

        const results = await Promise.all(
          repList.map(rep => Promise.all([
            api.get<HistoryResponse>(`/location/history/${rep.id}?limit=1`),
            api.get<HistoryResponse>(`/location/history/${rep.id}?limit=500&from_date=${weekFrom}`),
          ]))
        );

        const totals: RepTotal[] = [];
        const hourBuckets: HourPoint[] = Array.from({ length: 24 }, (_, i) => ({
          hour: String(i).padStart(2, '0') + ':00',
          count: 0,
        }));
        let activeToday = 0, pointsToday = 0, pointsWeek = 0;

        results.forEach(([allRes, weekRes], idx) => {
          const rep = repList[idx];
          totals.push({ id: rep.id, name: rep.full_name.split(' ')[0], fullName: rep.full_name, total: allRes.data.total });
          pointsWeek += weekRes.data.total;

          let repActiveToday = false;
          weekRes.data.points.forEach(p => {
            hourBuckets[new Date(p.captured_at).getUTCHours()].count++;
            if (new Date(p.captured_at).getTime() >= todayStartMs) {
              pointsToday++;
              repActiveToday = true;
            }
          });
          if (repActiveToday) activeToday++;
        });

        setRepTotals(totals.sort((a, b) => b.total - a.total));
        setKpi({ totalReps: repList.length, activeToday, pointsToday, pointsWeek });
        setHourlyData(hourBuckets);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // ── Chart B: Activity Over Time (refetch when controls change) ────────────
  const loadActivityChart = useCallback(async (repsArg: Rep[]) => {
    if (repsArg.length === 0) return;
    setActivityLoading(true);
    try {
      const from = utcMidnightDaysAgo(activityDays).toISOString();
      let points: HistoryPoint[] = [];
      if (activityRepId === 'all') {
        const rs = await Promise.all(
          repsArg.map(r => api.get<HistoryResponse>(`/location/history/${r.id}?limit=500&from_date=${from}`))
        );
        rs.forEach(r => points.push(...r.data.points));
      } else {
        const { data } = await api.get<HistoryResponse>(`/location/history/${activityRepId}?limit=500&from_date=${from}`);
        points = data.points;
      }
      setActivityData(fillDays(points, from));
    } finally {
      setActivityLoading(false);
    }
  }, [activityDays, activityRepId]);

  useEffect(() => {
    if (!loading && reps.length > 0) loadActivityChart(reps);
  }, [loading, reps, loadActivityChart]);

  // ── Export ────────────────────────────────────────────────────────────────
  async function handleExport(format: 'csv' | 'xlsx') {
    setExporting(true);
    setExportMsg('');
    try {
      const from = exportFrom
        ? new Date(exportFrom + 'T00:00:00Z').toISOString()
        : utcMidnightDaysAgo(30).toISOString();
      const to = exportTo
        ? new Date(exportTo + 'T23:59:59Z').toISOString()
        : new Date().toISOString();

      const repsToExport = exportRepId === 'all' ? reps : reps.filter(r => r.id === exportRepId);
      type Row = Record<string, string | number>;
      const rows: Row[] = [];

      for (const rep of repsToExport) {
        let skip = 0;
        for (;;) {
          const { data } = await api.get<HistoryResponse>(
            `/location/history/${rep.id}?limit=500&skip=${skip}&from_date=${encodeURIComponent(from)}&to_date=${encodeURIComponent(to)}`
          );
          data.points.forEach(p => rows.push({
            'Rep Name':     rep.full_name,
            'Email':        rep.email,
            'Latitude':     p.latitude,
            'Longitude':    p.longitude,
            'Accuracy (m)': p.accuracy ?? '',
            'Speed (m/s)':  p.speed ?? '',
            'Captured At':  p.captured_at,
            'Received At':  p.received_at,
          }));
          skip += 500;
          if (data.points.length < 500) break;
        }
      }

      if (rows.length === 0) { setExportMsg('No data found for the selected filters.'); return; }

      const ws = XLSX.utils.json_to_sheet(rows);
      if (format === 'csv') {
        const csv = XLSX.utils.sheet_to_csv(ws);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'salestrack_locations.csv'; a.click();
        URL.revokeObjectURL(url);
      } else {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Location Data');
        XLSX.writeFile(wb, 'salestrack_locations.xlsx');
      }
      setExportMsg(`Exported ${rows.length.toLocaleString()} row${rows.length === 1 ? '' : 's'}.`);
    } catch {
      setExportMsg('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  const exportIsError = exportMsg.startsWith('No data') || exportMsg.startsWith('Export failed');

  return (
    <div>
      <h1 style={h1}>Reports</h1>
      <p style={{ color: '#6B7280', marginTop: 6, marginBottom: 0, fontSize: 14 }}>
        Location activity analytics for your sales team.
      </p>

      {/* ── KPI Tiles ── */}
      <SectionHead title="Key Metrics" sub="Based on GPS data received from reps" />
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <KpiTile label="Total Reps"       value={kpi.totalReps}   color="#1A56DB" loading={loading} />
        <KpiTile label="Active Today"     value={kpi.activeToday} color="#10B981" loading={loading} />
        <KpiTile label="Points Today"     value={kpi.pointsToday} color="#F59E0B" loading={loading} />
        <KpiTile label="Points This Week" value={kpi.pointsWeek}  color="#8B5CF6" loading={loading} />
      </div>

      {/* ── Chart A: Total Points per Rep ── */}
      <SectionHead title="Total Points per Rep" sub="All-time GPS points submitted by each rep" />
      <div style={card}>
        {loading ? (
          <div style={{ color: '#6B7280', padding: '40px 0', textAlign: 'center' }}>Loading…</div>
        ) : repTotals.length === 0 ? (
          <div style={{ color: '#9CA3AF', textAlign: 'center', padding: '40px 0' }}>No data yet.</div>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(200, repTotals.length * 52)}>
            <BarChart data={repTotals} layout="vertical" margin={{ left: 10, right: 28, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#F3F4F6" />
              <XAxis type="number" tick={{ fontSize: 12, fill: '#6B7280' }} />
              <YAxis type="category" dataKey="fullName" width={140} tick={{ fontSize: 13, fill: '#374151' }} />
              <Tooltip
                formatter={(v) => [(v as number).toLocaleString(), 'GPS Points']}
                contentStyle={{ borderRadius: 8, fontSize: 13 }}
              />
              <Bar dataKey="total" fill="#1A56DB" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Chart B: Activity Over Time ── */}
      <SectionHead title="Activity Over Time" sub="Daily GPS points — spot field patterns and quiet days" />
      <div style={card}>
        <div style={{ display: 'flex', gap: 16, marginBottom: 24, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label style={labelStyle}>Rep</label>
            <select
              value={activityRepId}
              onChange={e => setActivityRepId(e.target.value)}
              style={{ ...inputStyle, width: 190, background: '#fff' }}
            >
              <option value="all">All Reps</option>
              {reps.map(r => <option key={r.id} value={r.id}>{r.full_name}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Range</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {([7, 14, 30] as const).map(d => (
                <button
                  key={d}
                  onClick={() => setActivityDays(d)}
                  style={{
                    border: '1.5px solid',
                    borderColor: activityDays === d ? '#1A56DB' : '#D1D5DB',
                    borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer',
                    fontWeight: activityDays === d ? 700 : 400,
                    background: activityDays === d ? '#EFF6FF' : '#fff',
                    color: activityDays === d ? '#1A56DB' : '#374151',
                  }}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
        </div>

        {activityLoading ? (
          <div style={{ color: '#6B7280', padding: '40px 0', textAlign: 'center' }}>Loading…</div>
        ) : activityData.every(d => d.count === 0) ? (
          <div style={{ color: '#9CA3AF', textAlign: 'center', padding: '40px 0' }}>No data for this period.</div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={activityData} margin={{ left: 0, right: 20, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
              <XAxis
                dataKey="date" tick={{ fontSize: 11, fill: '#6B7280' }}
                interval={activityDays === 30 ? 4 : activityDays === 14 ? 1 : 0}
              />
              <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} allowDecimals={false} />
              <Tooltip
                formatter={(v) => [(v as number).toLocaleString(), 'GPS Points']}
                contentStyle={{ borderRadius: 8, fontSize: 13 }}
              />
              <Line
                type="monotone" dataKey="count" stroke="#1A56DB"
                strokeWidth={2.5} dot={activityDays <= 7} activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Chart C: Activity by Hour ── */}
      <SectionHead title="Activity by Hour of Day" sub="All reps · last 7 days — shows when your team is most active in the field" />
      <div style={card}>
        {loading ? (
          <div style={{ color: '#6B7280', padding: '40px 0', textAlign: 'center' }}>Loading…</div>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={hourlyData} margin={{ left: 0, right: 20, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
              <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#6B7280' }} interval={1} />
              <YAxis tick={{ fontSize: 12, fill: '#6B7280' }} allowDecimals={false} />
              <Tooltip
                formatter={(v) => [(v as number).toLocaleString(), 'GPS Points']}
                contentStyle={{ borderRadius: 8, fontSize: 13 }}
              />
              <Bar dataKey="count" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ── Sales Activity placeholder ── */}
      <SectionHead title="Sales Activity" sub="Contacts, registrations, samples, and sales performance" />
      <div style={{ ...card, background: '#F9FAFB', border: '1.5px dashed #D1D5DB' }}>
        <div style={{ textAlign: 'center', padding: '36px 16px' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#374151', marginBottom: 8 }}>
            Activity Logging — Coming in Phase 14
          </div>
          <div style={{ fontSize: 13, color: '#6B7280', maxWidth: 520, margin: '0 auto', lineHeight: 1.6 }}>
            Once the Activity Logging form is enabled, reps will record client contacts, prospect registrations,
            samples &amp; giveaways distributed, and sales closed. Those metrics will power the charts below.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 24, flexWrap: 'wrap' }}>
            {['Contacts Made', 'Registrations', 'Samples Given', 'Sales Closed'].map(label => (
              <div
                key={label}
                style={{ background: '#E5E7EB', borderRadius: 8, padding: '10px 18px', fontSize: 13, color: '#9CA3AF', fontWeight: 600 }}
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Export ── */}
      <SectionHead title="Export Data" sub="Download location history as CSV or Excel" />
      <div style={card}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px 20px', marginBottom: 20 }}>
          <div>
            <label style={labelStyle}>Rep</label>
            <select
              value={exportRepId}
              onChange={e => setExportRepId(e.target.value)}
              style={{ ...inputStyle, background: '#fff' }}
            >
              <option value="all">All Reps</option>
              {reps.map(r => <option key={r.id} value={r.id}>{r.full_name}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>From</label>
            <input type="date" style={inputStyle} value={exportFrom} onChange={e => setExportFrom(e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>To</label>
            <input type="date" style={inputStyle} value={exportTo} onChange={e => setExportTo(e.target.value)} />
          </div>
        </div>

        {exportMsg && (
          <div style={{
            background: exportIsError ? '#FEE2E2' : '#D1FAE5',
            color: exportIsError ? '#B91C1C' : '#065F46',
            borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 16,
          }}>
            {exportMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => handleExport('csv')}
            disabled={exporting || loading}
            style={{ ...btnPrimary, opacity: exporting || loading ? 0.6 : 1 }}
          >
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            onClick={() => handleExport('xlsx')}
            disabled={exporting || loading}
            style={{
              border: '1.5px solid #1A56DB', borderRadius: 10, padding: '10px 20px',
              fontSize: 14, fontWeight: 700, cursor: 'pointer',
              background: '#fff', color: '#1A56DB',
              opacity: exporting || loading ? 0.6 : 1,
            }}
          >
            {exporting ? 'Exporting…' : 'Export Excel'}
          </button>
        </div>
        <p style={{ fontSize: 12, color: '#9CA3AF', marginTop: 10, lineHeight: 1.5 }}>
          Defaults to the last 30 days when no dates are selected. Automatically pages through large exports.
          Columns: Rep Name, Email, Lat, Lon, Accuracy (m), Speed (m/s), Captured At, Received At.
        </p>
      </div>
    </div>
  );
}
