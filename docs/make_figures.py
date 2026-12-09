"""Membuat gambar untuk paper: diagram arsitektur dan grafik p50/p95.
Jalankan dari folder program:  python docs/make_figures.py
Data latensi dibaca dari docs/hasil-uji/bench-lokal.json (hasil tools/bench.js).
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

HERE = Path(__file__).parent
OUT = HERE / "figures"
OUT.mkdir(exist_ok=True)
plt.rcParams["font.family"] = "Times New Roman"

INK = "#1c2321"
MUTED = "#5d6b66"
LINE = "#9aa7a2"
BLUE = "#257de0"
ORANGE = "#f47230"


def box(ax, x, y, w, h, title, lines, fc="#ffffff", ec=INK, lw=1.4, title_size=11):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.12", fc=fc, ec=ec, lw=lw))
    ax.text(x + w / 2, y + h - 0.28, title, ha="center", va="top", fontsize=title_size, fontweight="bold", color=INK)
    for i, ln in enumerate(lines):
        ax.text(x + w / 2, y + h - 0.72 - i * 0.36, ln, ha="center", va="top", fontsize=9, color=INK)


def arrow(ax, x1, y1, x2, y2, label="", both=True, dy=0.14, style="-"):
    a = FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="<|-|>" if both else "-|>", mutation_scale=12, lw=1.3, color=INK, linestyle=style)
    ax.add_patch(a)
    if label:
        ax.text((x1 + x2) / 2, (y1 + y2) / 2 + dy, label, ha="center", va="bottom", fontsize=8.5, color=INK)


def architecture():
    fig, ax = plt.subplots(figsize=(10, 5.6))
    ax.set_xlim(0, 14)
    ax.set_ylim(0, 8)
    ax.axis("off")

    # Pengguna
    box(ax, 0.2, 4.6, 2.3, 2.2, "Browser", ["Pengguna A", "Pengguna B", "(token JWT di", "localStorage)"], fc="#f5f7f6")

    # Host / Railway
    ax.add_patch(FancyBboxPatch((3.1, 0.5), 10.6, 7.1, boxstyle="round,pad=0.02,rounding_size=0.2", fc="#fbfcfb", ec=LINE, lw=1.2, linestyle="--"))
    ax.text(3.3, 7.45, "Docker Compose (lokal)  /  Railway PaaS (online)", fontsize=10, color=MUTED, va="top", style="italic")

    box(ax, 3.6, 4.4, 2.9, 2.6, "frontend", ["React + Vite (build)", "Nginx :80", "proxy /api ke backend", "port host 8080"], fc="#eef5ff", ec=BLUE)
    box(ax, 7.3, 3.6, 3.2, 3.4, "backend", ["Node.js + Express :3000", "/api/auth (JWT, bcrypt)", "/api/tickets (CRUD, cari)", "/health, /api/metrics", "validasi input", "log JSON ke stdout"], fc="#fff4ee", ec=ORANGE)
    box(ax, 11.1, 3.6, 2.4, 3.4, "db", ["PostgreSQL 16", "tabel users", "tabel tickets", "RLS: user_id =", "app.user_id"], fc="#eefaf5", ec="#067647")

    # volume
    box(ax, 11.1, 1.0, 2.4, 1.6, "volume pgdata", ["data tetap ada saat", "container dibuat ulang"], fc="#ffffff", ec=LINE, title_size=9.5)
    arrow(ax, 12.3, 3.6, 12.3, 2.6, both=True)

    # alat uji
    box(ax, 3.6, 1.0, 6.9, 1.6, "tools (Node.js)", ["uji-skenario.js · uji-gangguan.js · bench.js (p50/p95, 100x)"], fc="#ffffff", ec=LINE, title_size=9.5)
    arrow(ax, 8.9, 2.6, 8.9, 3.6, both=False)
    ax.text(9.05, 3.05, "HTTP", ha="left", va="center", fontsize=8.5, color=INK)

    # aliran
    arrow(ax, 2.5, 5.7, 3.6, 5.7)
    ax.text(3.05, 5.9, "HTTPS", ha="center", va="bottom", fontsize=8.5, color=INK, bbox=dict(fc="white", ec="none", pad=1))
    arrow(ax, 6.5, 5.7, 7.3, 5.7, "/api", dy=0.12)
    arrow(ax, 10.5, 5.3, 11.1, 5.3, "SQL", dy=0.12)

    ax.text(5.05, 3.95, "frontend-net", ha="center", fontsize=8, color=MUTED)
    ax.text(10.8, 3.2, "backend-net", ha="center", fontsize=8, color=MUTED)

    fig.tight_layout()
    fig.savefig(OUT / "fig1_arsitektur.png", dpi=300)
    plt.close(fig)


def latency():
    data = json.loads((HERE / "hasil-uji" / "bench-lokal.json").read_text(encoding="utf-8"))
    names = {"POST /api/tickets": "POST /tickets", "GET /api/tickets": "GET /tickets", "GET /api/tickets?q=": "GET /tickets?q=", "GET /health": "GET /health"}
    rows = [r for r in data["results"] if r["endpoint"] in names]
    labels = [names[r["endpoint"]] for r in rows]
    p50 = [r["p50_ms"] for r in rows]
    p95 = [r["p95_ms"] for r in rows]

    fig, ax = plt.subplots(figsize=(6.4, 3.4))
    x = range(len(rows))
    w = 0.36
    b1 = ax.bar([i - w / 2 - 0.01 for i in x], p50, w, color=BLUE, label="p50 (median)", zorder=3)
    b2 = ax.bar([i + w / 2 + 0.01 for i in x], p95, w, color=ORANGE, hatch="///", edgecolor="white", lw=0, label="p95", zorder=3)
    for bars in (b1, b2):
        for b in bars:
            ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 0.2, f"{b.get_height():.2f}", ha="center", va="bottom", fontsize=8.5, color=INK)
    ax.set_xticks(list(x))
    ax.set_xticklabels(labels, fontsize=9.5)
    ax.set_ylabel("Latensi (ms)", fontsize=10)
    ax.set_ylim(0, max(p95) * 1.22)
    ax.grid(axis="y", color="#e3e8e6", lw=0.8, zorder=0)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    ax.spines["left"].set_color(LINE)
    ax.spines["bottom"].set_color(LINE)
    ax.tick_params(colors=INK)
    ax.legend(frameon=False, fontsize=9, loc="upper left")
    fig.tight_layout()
    fig.savefig(OUT / "fig2_latensi_p50_p95.png", dpi=300)
    plt.close(fig)


if __name__ == "__main__":
    architecture()
    latency()
    print("gambar disimpan di", OUT)
