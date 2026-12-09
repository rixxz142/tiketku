import { useEffect, useState } from 'react';

// Halaman monitoring: membaca /api/health dan /api/metrics setiap 5 detik.
export default function StatusPage() {
  const [health, setHealth] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);

  async function refresh() {
    const h = await fetch('/api/health')
      .then(async (r) => ({ http: r.status, ...(await r.json()) }))
      .catch(() => ({ http: 0, status: 'down', db: 'unknown' }));
    setHealth(h);
    const m = await fetch('/api/metrics').then((r) => r.json()).catch(() => null);
    setMetrics(m);
    setCheckedAt(new Date());
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, []);

  const ok = health?.status === 'ok';
  const routes = metrics ? Object.entries(metrics.routes).sort((a, b) => b[1].count - a[1].count) : [];

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Status sistem</h2>
          <p className="muted">Diperbarui tiap 5 detik{checkedAt && `, terakhir ${checkedAt.toLocaleTimeString('id-ID')}`}.</p>
        </div>
      </div>

      <div className="stats">
        <div className={`stat ${ok ? 's-selesai' : 's-baru'}`}>
          <b>{health ? (ok ? 'OK' : 'GANGGUAN') : '…'}</b>
          <span>API (HTTP {health?.http ?? '-'})</span>
        </div>
        <div className={`stat ${health?.db === 'up' ? 's-selesai' : 's-baru'}`}>
          <b>{health?.db === 'up' ? `${health.db_latency_ms} ms` : 'DOWN'}</b>
          <span>Database</span>
        </div>
        <div className="stat">
          <b>{metrics?.totals.requests ?? '-'}</b>
          <span>Request sejak start</span>
        </div>
        <div className="stat">
          <b>{metrics ? `${(metrics.error_rate_5xx * 100).toFixed(2)}%` : '-'}</b>
          <span>Error 5xx</span>
        </div>
      </div>

      <div className="card">
        <h3>Latensi per endpoint (1000 sampel terakhir)</h3>
        <table className="metrics">
          <thead>
            <tr>
              <th>Endpoint</th>
              <th>Jumlah</th>
              <th>p50 (ms)</th>
              <th>p95 (ms)</th>
              <th>Maks (ms)</th>
              <th>5xx</th>
            </tr>
          </thead>
          <tbody>
            {routes.map(([k, r]) => (
              <tr key={k}>
                <td>
                  <code>{k}</code>
                </td>
                <td>{r.count}</td>
                <td>{r.p50_ms}</td>
                <td>{r.p95_ms}</td>
                <td>{r.max_ms}</td>
                <td>{r.errors_5xx}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {metrics && (
          <p className="muted">
            Uptime {metrics.uptime_s} detik · memori {metrics.memory_mb} MB
          </p>
        )}
      </div>
    </section>
  );
}
