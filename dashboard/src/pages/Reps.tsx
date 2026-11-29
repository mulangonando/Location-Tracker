import { useEffect, useState, type FormEvent } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { h1, card, tableWrap, table, th, td, badge, labelStyle, inputStyle, btnPrimary, errorBox } from '../styles';

interface Rep {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}

interface NewRepForm {
  full_name: string;
  email: string;
  password: string;
  role: string;
}

const EMPTY_FORM: NewRepForm = { full_name: '', email: '', password: '', role: 'sales_rep' };

export default function Reps() {
  const { user: adminUser } = useAuth();
  const [reps, setReps] = useState<Rep[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewRepForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadReps() {
    try {
      const { data } = await api.get<Rep[]>('/admin/users');
      setReps(data);
    } catch {
      setError('Could not load reps.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadReps(); }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.post('/admin/users', form);
      setShowForm(false);
      setForm(EMPTY_FORM);
      await loadReps();
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setFormError(detail ?? 'Failed to create rep.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(rep: Rep) {
    try {
      await api.patch(`/admin/users/${rep.id}`, { is_active: !rep.is_active });
      await loadReps();
    } catch {
      alert('Failed to update rep status.');
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={h1}>Rep Management</h1>
        <button onClick={() => { setShowForm(s => !s); setFormError(''); }} style={btnPrimary}>
          {showForm ? 'Cancel' : '+ Add Rep'}
        </button>
      </div>

      {showForm && (
        <div style={{ ...card, marginBottom: 24 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>New Sales Rep</h2>
          <form onSubmit={handleAdd} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 20px' }}>
            <div>
              <label style={labelStyle}>Full Name</label>
              <input required style={inputStyle} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
            </div>
            <div>
              <label style={labelStyle}>Email</label>
              <input required type="email" style={inputStyle} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div>
              <label style={labelStyle}>Password (min 6 characters)</label>
              <input required minLength={6} type="password" style={inputStyle} value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
            </div>
            <div>
              <label style={labelStyle}>Role</label>
              <select style={{ ...inputStyle, background: '#fff' }} value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                <option value="sales_rep">Sales Rep</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            {formError && <div style={{ ...errorBox, gridColumn: '1/-1', marginBottom: 0 }}>{formError}</div>}
            <div style={{ gridColumn: '1/-1' }}>
              <button type="submit" disabled={saving} style={{ ...btnPrimary, opacity: saving ? 0.7 : 1 }}>
                {saving ? 'Creating…' : 'Create Rep'}
              </button>
            </div>
          </form>
        </div>
      )}

      {error && <div style={errorBox}>{error}</div>}

      {loading ? (
        <div style={{ color: '#6B7280' }}>Loading…</div>
      ) : (
        <div style={tableWrap}>
          <table style={table}>
            <thead>
              <tr>
                {['Name', 'Email', 'Role', 'Status', 'Action'].map(h => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reps.map(rep => (
                <tr key={rep.id} style={{ borderBottom: '1px solid #F3F4F6', opacity: rep.is_active ? 1 : 0.6 }}>
                  <td style={{ ...td, fontWeight: 600 }}>{rep.full_name}</td>
                  <td style={{ ...td, color: '#6B7280' }}>{rep.email}</td>
                  <td style={td}>
                    <span style={{ ...badge, background: '#EFF6FF', color: '#1D4ED8' }}>
                      {rep.role === 'admin' ? 'Admin' : 'Sales Rep'}
                    </span>
                  </td>
                  <td style={td}>
                    {rep.is_active
                      ? <span style={{ ...badge, background: '#D1FAE5', color: '#065F46' }}>Active</span>
                      : <span style={{ ...badge, background: '#F3F4F6', color: '#6B7280' }}>Inactive</span>}
                  </td>
                  <td style={td}>
                    {rep.id !== adminUser?.id ? (
                      <button
                        onClick={() => toggleActive(rep)}
                        style={{
                          border: 'none', borderRadius: 6, padding: '5px 12px', fontSize: 13, fontWeight: 600,
                          background: rep.is_active ? '#FEE2E2' : '#D1FAE5',
                          color: rep.is_active ? '#B91C1C' : '#065F46',
                        }}
                      >
                        {rep.is_active ? 'Deactivate' : 'Reactivate'}
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: '#9CA3AF' }}>You</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
