import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import Login from './pages/Login';
import Live from './pages/Live';
import Reps from './pages/Reps';
import Config from './pages/Config';
import Reports from './pages/Reports';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/live"    element={<Live />} />
              <Route path="/reps"    element={<Reps />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/config"  element={<Config />} />
              <Route path="/" element={<Navigate to="/live" replace />} />
              <Route path="*" element={<Navigate to="/live" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
