import { useState } from 'react';
import { api } from '../api.js';

export default function AuthPage({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [details, setDetails] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setDetails({});
    try {
      const body = mode === 'login' ? { email: form.email, password: form.password } : form;
      const data = await api(`/auth/${mode === 'login' ? 'login' : 'register'}`, { method: 'POST', body, auth: false });
      onLogin(data.token, data.user);
    } catch (err) {
      setError(err.message);
      setDetails(err.details || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth">
      <div className="auth-intro">
        <h1>Semua laporan gangguan layanan, di satu tempat.</h1>
        <p>
          Catat nomor tiket dari ISP, PLN, bengkel, atau tempat servis. Pantau statusnya dan kapan harus
          menagih kabar, tanpa mencari ulang di riwayat chat.
        </p>
      </div>
      <form className="card auth-card" onSubmit={submit} noValidate>
        <div className="tabs">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>
            Masuk
          </button>
          <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>
            Daftar
          </button>
        </div>
        {mode === 'register' && (
          <label>
            Nama
            <input value={form.name} onChange={set('name')} autoComplete="name" />
            {details.name && <em>{details.name}</em>}
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
          {details.email && <em>{details.email}</em>}
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={set('password')}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
          {details.password && <em>{details.password}</em>}
        </label>
        {error && <p className="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Buat akun'}
        </button>
        <p className="hint">
          Akun demo: <code>rina@tiketku.test</code> / <code>DemoTiketKu#1</code>
        </p>
      </form>
    </section>
  );
}
