import { useState, useEffect } from 'react';
import Auth from './screens/Auth';
import Dashboard from './screens/Dashboard';
import History from './screens/History';

export default function App() {
  const [screen, setScreen] = useState('auth');
  const [user, setUser] = useState(null);

  useEffect(() => {
    const stored = localStorage.getItem('user');
    if (stored) {
      setUser(JSON.parse(stored));
      setScreen('dashboard');
    }
  }, []);

  const handleLogin = (userData) => {
    localStorage.setItem('token', userData.token);
    localStorage.setItem('user', JSON.stringify(userData.user));
    setUser(userData.user);
    setScreen('dashboard');
  };

  const handleLogout = () => {
    localStorage.clear();
    setUser(null);
    setScreen('auth');
  };

  if (screen === 'auth') return <Auth onLogin={handleLogin} />;

  return (
    <div style={{ minHeight: '100vh' }}>
      <Nav
        user={user}
        screen={screen}
        setScreen={setScreen}
        onLogout={handleLogout}
      />
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '32px 20px' }}>
        {screen === 'dashboard' && <Dashboard />}
        {screen === 'history'   && <History />}
      </main>
    </div>
  );
}

function Nav({ user, screen, setScreen, onLogout }) {
  return (
    <nav style={{
      borderBottom: '1px solid var(--border)',
      padding: '0 32px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 56,
      background: 'var(--surface)',
    }}>
      <span style={{ fontWeight: 700, fontSize: 16, color: 'var(--primary)' }}>
        ₹ PaySystem
      </span>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {['dashboard', 'history'].map(s => (
          <button
            key={s}
            onClick={() => setScreen(s)}
            style={{
              background: screen === s ? 'var(--primary)' : 'transparent',
              color: screen === s ? '#fff' : 'var(--muted)',
              padding: '6px 14px',
              textTransform: 'capitalize',
            }}
          >
            {s}
          </button>
        ))}
        <span style={{ color: 'var(--muted)', fontSize: 13, marginLeft: 8 }}>
          {user?.name}
        </span>
        <button
          onClick={onLogout}
          style={{ background: 'transparent', color: 'var(--danger)', padding: '6px 14px' }}
        >
          Logout
        </button>
      </div>
    </nav>
  );
}