import { useEffect, useState } from 'react';
import { api, session } from './api.js';
import AuthPage from './pages/AuthPage.jsx';
import TicketsPage from './pages/TicketsPage.jsx';
import StatusPage from './pages/StatusPage.jsx';

export default function App() {
  const [user, setUser] = useState(session.user);
  const [view, setView] = useState(window.location.hash === '#status' ? 'status' : 'tickets');

  useEffect(() => {
    const onLogout = () => setUser(null);
    const onHash = () => setView(window.location.hash === '#status' ? 'status' : 'tickets');
    window.addEventListener('tiketku:logout', onLogout);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('tiketku:logout', onLogout);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* token mungkin sudah kedaluwarsa, tetap hapus sesi lokal */
    }
    session.clear();
    setUser(null);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#">
          <img src="/favicon.svg" alt="" width="26" height="26" />
          <span>TiketKu</span>
          <small>pelacak tiket layanan</small>
        </a>
        <nav>
          {user && (
            <a href="#" className={view === 'tickets' ? 'active' : ''}>
              Tiket saya
            </a>
          )}
          <a href="#status" className={view === 'status' ? 'active' : ''}>
            Status sistem
          </a>
          {user && (
            <span className="who">
              {user.name}
              <button className="ghost" onClick={logout}>
                Keluar
              </button>
            </span>
          )}
        </nav>
      </header>

      <main>
        {view === 'status' ? (
          <StatusPage />
        ) : user ? (
          <TicketsPage user={user} />
        ) : (
          <AuthPage
            onLogin={(token, u) => {
              session.save(token, u);
              setUser(u);
            }}
          />
        )}
      </main>
    </div>
  );
}
