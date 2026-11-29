import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV = [
  { path: '/live',    label: 'Live Locations' },
  { path: '/reps',    label: 'Rep Management' },
  { path: '/reports', label: 'Reports' },
  { path: '/config',  label: 'Configuration' },
];

export function Layout() {
  const { user, logout } = useAuth();

  return (
    <div style={{ display: 'flex', height: '100vh' }}>
      <aside style={{ width: 220, background: '#1A56DB', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '24px 20px', borderBottom: '1px solid rgba(255,255,255,0.15)' }}>
          <div style={{ color: '#fff', fontWeight: 800, fontSize: 18 }}>SalesTrack</div>
          <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 2 }}>Admin Portal</div>
        </div>

        <nav style={{ flex: 1, paddingTop: 12 }}>
          {NAV.map(({ path, label }) => (
            <NavLink
              key={path}
              to={path}
              style={({ isActive }) => ({
                display: 'block',
                padding: '11px 20px',
                color: isActive ? '#fff' : 'rgba(255,255,255,0.7)',
                background: isActive ? 'rgba(255,255,255,0.15)' : 'transparent',
                fontSize: 14,
                fontWeight: isActive ? 700 : 400,
                borderLeft: isActive ? '3px solid #fff' : '3px solid transparent',
              })}
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.15)' }}>
          <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, marginBottom: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.full_name}
          </div>
          <button
            onClick={logout}
            style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 12px', fontSize: 13, width: '100%' }}
          >
            Logout
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, overflow: 'auto', padding: 32, background: '#F0F4FF' }}>
        <Outlet />
      </main>
    </div>
  );
}
