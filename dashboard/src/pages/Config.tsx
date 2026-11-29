import { useEffect, useState, type FormEvent } from 'react';
import api from '../api';
import { h1, card, labelStyle, inputStyle, btnPrimary } from '../styles';

interface Config {
  location_interval_minutes: number;
  sync_interval_minutes: number;
}

export default function Config() {
  const [config, setConfig] = useState<Config>({ location_interval_minutes: 5, sync_interval_minutes: 10 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);

  useEffect(() => {
    api.get<Config>('/location/config')
      .then(({ data }) => setConfig(data))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/admin/config', config);
      setToast({ msg: 'Settings saved.', ok: true });
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setToast({ msg: `Failed to save: ${detail ?? 'Unknown error'}`, ok: false });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 3500);
    }
  }

  return (
    <div>
      <h1 style={h1}>Configuration</h1>
      <p style={{ color: '#6B7280', marginTop: 6, marginBottom: 28, fontSize: 14 }}>
        Changes take effect when a rep opens the app (on next consent or app launch).
      </p>

      {toast && (
        <div style={{ background: toast.ok ? '#D1FAE5' : '#FEE2E2', color: toast.ok ? '#065F46' : '#B91C1C', borderRadius: 8, padding: '10px 16px', marginBottom: 20, fontSize: 14 }}>
          {toast.msg}
        </div>
      )}

      {loading ? (
        <div style={{ color: '#6B7280' }}>Loading…</div>
      ) : (
        <div style={{ ...card, maxWidth: 480 }}>
          <form onSubmit={handleSave}>
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>Location update interval (minutes)</label>
              <input
                type="number" min={1} max={60} required style={inputStyle}
                value={config.location_interval_minutes}
                onChange={e => setConfig(c => ({ ...c, location_interval_minutes: Number(e.target.value) }))}
              />
              <p style={{ color: '#9CA3AF', fontSize: 12, marginTop: 4 }}>
                How often the phone records a GPS point. Default: 5 min.
              </p>
            </div>

            <div style={{ marginBottom: 28 }}>
              <label style={labelStyle}>Sync interval (minutes)</label>
              <input
                type="number" min={1} max={60} required style={inputStyle}
                value={config.sync_interval_minutes}
                onChange={e => setConfig(c => ({ ...c, sync_interval_minutes: Number(e.target.value) }))}
              />
              <p style={{ color: '#9CA3AF', fontSize: 12, marginTop: 4 }}>
                How often queued GPS points are uploaded to the server. Default: 10 min.
              </p>
            </div>

            <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
