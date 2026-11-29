import { useEffect, useState, useCallback } from 'react';
import api from '../api';
import { h1, tableWrap, table, th, td, badge } from '../styles';

interface LiveRep {
  user_id: string;
  full_name: string;
  email: string;
  latitude: number;
  longitude: number;
  captured_at: string;
  is_paused: boolean;
  paused_until: string | null;
  pause_reason: string | null;
}

function formatDuration(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
}

function StatusBadge({ rep }: { rep: LiveRep }) {
  if (!rep.is_paused) {
    return <span style={{ ...badge, background: '#D1FAE5', color: '#065F46' }}>Active</span>;
  }
  if (rep.paused_until) {
    return (
      <span style={{ ...badge, background: '#FEF3C7', color: '#92400E' }}>
        Paused — resumes {new Date(rep.paused_until).toLocaleTimeString()}
      </span>
    );
  }
  return <span style={{ ...badge, background: '#FEE2E2', color: '#991B1B' }}>Paused indefinitely</span>;
}

export default function Live() {
  const [reps, setReps] = useState<LiveRep[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Incrementing this state every 60s triggers a re-render so formatDuration stays current
  const [, setTick] = useState(0);

  const fetchLive = useCallback(async () => {
    try {
      const { data } = await api.get<LiveRep[]>('/admin/locations/live');
      setReps(data);
      setError('');
    } catch {
      setError('Could not load live locations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLive();
    const pollTimer = setInterval(fetchLive, 30_000);
    const tickTimer = setInterval(() => setTick(t => t + 1), 60_000);
    return () => { clearInterval(pollTimer); clearInterval(tickTimer); };
  }, [fetchLive]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={h1}>Live Locations</h1>
        <span style={{ fontSize: 12, color: '#9CA3AF' }}>Auto-refreshes every 30 s</span>
      </div>

      {error && (
        <div style={{ background: '#FEE2E2', color: '#B91C1C', borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ color: '#6B7280' }}>Loading…</div>
      ) : reps.length === 0 ? (
        <div style={{ background: '#fff', borderRadius: 12, padding: 24, color: '#6B7280', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}>
          No reps have sent location data yet.
        </div>
      ) : (
        <div style={tableWrap}>
          <table style={table}>
            <thead>
              <tr>
                {['Name', 'Email', 'Coordinates', 'Last Seen', 'Time at Location', 'Status'].map(h => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reps.map(rep => (
                <tr key={rep.user_id} style={{ borderBottom: '1px solid #F3F4F6' }}>
                  <td style={{ ...td, fontWeight: 600 }}>{rep.full_name}</td>
                  <td style={{ ...td, color: '#6B7280' }}>{rep.email}</td>
                  <td style={{ ...td, fontFamily: 'monospace', fontSize: 13 }}>
                    {rep.latitude.toFixed(5)}, {rep.longitude.toFixed(5)}
                  </td>
                  <td style={{ ...td, color: '#6B7280', whiteSpace: 'nowrap' }}>
                    {new Date(rep.captured_at).toLocaleTimeString()}
                  </td>
                  <td style={{ ...td, fontWeight: 600, color: '#1A56DB' }}>
                    {formatDuration(rep.captured_at)}
                  </td>
                  <td style={td}><StatusBadge rep={rep} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
