import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const CATEGORIES = ['internet', 'listrik', 'air', 'elektronik', 'kendaraan', 'hunian', 'lainnya'];
const STATUSES = ['baru', 'diproses', 'menunggu', 'selesai'];
const STATUS_LABEL = { baru: 'Baru', diproses: 'Diproses', menunggu: 'Menunggu', selesai: 'Selesai' };
const EMPTY = { title: '', provider: '', ref_number: '', category: 'internet', priority: 'sedang', description: '', follow_up_date: '' };

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function TicketsPage({ user }) {
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [details, setDetails] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (status) params.set('status', status);
      const data = await api(`/tickets?${params}`);
      setItems(data.items);
      setCounts(data.counts);
      setTotal(data.total);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    const t = setTimeout(load, 250); // debounce pencarian
    return () => clearTimeout(t);
  }, [load]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function create(e) {
    e.preventDefault();
    setDetails({});
    try {
      await api('/tickets', { method: 'POST', body: { ...form, follow_up_date: form.follow_up_date || null } });
      setForm(EMPTY);
      setShowForm(false);
      load();
    } catch (err) {
      setError(err.message);
      setDetails(err.details || {});
    }
  }

  async function changeStatus(t, next) {
    await api(`/tickets/${t.id}`, { method: 'PATCH', body: { status: next } }).catch((err) => setError(err.message));
    load();
  }

  async function remove(t) {
    if (!window.confirm(`Hapus tiket "${t.title}"?`)) return;
    await api(`/tickets/${t.id}`, { method: 'DELETE' }).catch((err) => setError(err.message));
    load();
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Tiket milik {user.name.split(' ')[0]}</h2>
          <p className="muted">Hanya kamu yang bisa melihat tiket di halaman ini.</p>
        </div>
        <button className="primary" onClick={() => setShowForm((s) => !s)}>
          {showForm ? 'Tutup form' : '+ Tiket baru'}
        </button>
      </div>

      <div className="stats">
        {STATUSES.map((s) => (
          <button key={s} className={`stat s-${s} ${status === s ? 'on' : ''}`} onClick={() => setStatus(status === s ? '' : s)}>
            <b>{counts[s] ?? 0}</b>
            <span>{STATUS_LABEL[s]}</span>
          </button>
        ))}
      </div>

      {showForm && (
        <form className="card form-grid" onSubmit={create} noValidate>
          <label className="wide">
            Judul masalah
            <input value={form.title} onChange={set('title')} placeholder="Contoh: Internet mati sejak pagi" />
            {details.title && <em>{details.title}</em>}
          </label>
          <label>
            Penyedia layanan
            <input value={form.provider} onChange={set('provider')} placeholder="ISP, PLN, bengkel…" />
            {details.provider && <em>{details.provider}</em>}
          </label>
          <label>
            Nomor tiket dari penyedia
            <input value={form.ref_number} onChange={set('ref_number')} placeholder="opsional" />
          </label>
          <label>
            Kategori
            <select value={form.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Prioritas
            <select value={form.priority} onChange={set('priority')}>
              <option>rendah</option>
              <option>sedang</option>
              <option>tinggi</option>
            </select>
          </label>
          <label>
            Tanggal follow-up
            <input type="date" value={form.follow_up_date} onChange={set('follow_up_date')} />
            {details.follow_up_date && <em>{details.follow_up_date}</em>}
          </label>
          <label className="wide">
            Catatan
            <textarea rows="3" value={form.description} onChange={set('description')} placeholder="Kronologi, janji teknisi, biaya…" />
          </label>
          <div className="wide actions">
            <button className="primary">Simpan tiket</button>
          </div>
        </form>
      )}

      <div className="toolbar">
        <input
          type="search"
          placeholder="Cari judul, penyedia, nomor tiket, atau catatan…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Cari tiket"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
          <option value="">Semua status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <span className="muted">{loading ? 'memuat…' : `${total} tiket`}</span>
      </div>

      {error && <p className="alert">{error}</p>}

      {!loading && items.length === 0 && (
        <p className="empty">{q || status ? 'Tidak ada tiket yang cocok dengan pencarian.' : 'Belum ada tiket. Buat tiket pertamamu.'}</p>
      )}

      <ul className="tickets">
        {items.map((t) => {
          const overdue = t.follow_up_date && t.follow_up_date < today && t.status !== 'selesai';
          return (
            <li key={t.id} className={`card ticket p-${t.priority}`}>
              <div className="ticket-top">
                <span className={`badge s-${t.status}`}>{STATUS_LABEL[t.status]}</span>
                <span className="cat">{t.category}</span>
                {t.ref_number && <code>{t.ref_number}</code>}
                <span className="muted right">dibuat {fmtDate(t.created_at)}</span>
              </div>
              <h3>{t.title}</h3>
              <p className="provider">{t.provider}</p>
              {t.description && <p className="desc">{t.description}</p>}
              {t.follow_up_date && (
                <p className={overdue ? 'follow overdue' : 'follow'}>
                  Follow-up: {fmtDate(t.follow_up_date)} {overdue && '(lewat)'}
                </p>
              )}
              <div className="ticket-actions">
                {STATUSES.filter((s) => s !== t.status).map((s) => (
                  <button key={s} className="ghost small" onClick={() => changeStatus(t, s)}>
                    → {STATUS_LABEL[s]}
                  </button>
                ))}
                <button className="ghost small danger" onClick={() => remove(t)}>
                  Hapus
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
