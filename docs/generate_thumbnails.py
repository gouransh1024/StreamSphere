import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "media-ai"))

from app.services.processor import generate_neon_thumbnail

ITEMS = [
    ("neon-odyssey", "Neon Odyssey", "Sci-Fi", "#a855f7", "#38bdf8"),
    ("crimson-protocol", "Crimson Protocol", "Thriller", "#ff2a6d", "#7c3aed"),
    ("skyline-echoes", "Skyline Echoes", "Drama", "#38bdf8", "#a855f7"),
    ("quantum-drift", "Quantum Drift", "Sci-Fi", "#6366f1", "#38bdf8"),
    ("cyber-ronin", "Cyber Ronin", "Anime", "#ff2a6d", "#38bdf8"),
    ("velvet-nebula", "Velvet Nebula", "Documentary", "#7c3aed", "#ff2a6d"),
    ("zero-gravity-dj", "Zero Gravity Live", "Music", "#38bdf8", "#ff2a6d"),
    ("phantom-firewall", "Phantom Firewall", "Thriller", "#ef4444", "#a855f7"),
    ("orbital-pulse", "Orbital Pulse", "Sci-Fi", "#0ea5e9", "#7c3aed"),
    ("aurora-archive", "Aurora Archive", "Documentary", "#a855f7", "#38bdf8"),
    ("midnight-circuit", "Midnight Circuit", "Action", "#ff2a6d", "#0ea5e9"),
    ("solar-syndicate", "Solar Syndicate", "Drama", "#9333ea", "#ef4444"),
]

if __name__ == "__main__":
    for cid, title, cat, c1, c2 in ITEMS:
        res = generate_neon_thumbnail(
            content_id=cid,
            title=title,
            category=cat,
            accent_hex=c1,
            secondary_hex=c2,
        )
        print(f"Rendered {res['thumbnail_filename']} ({res['render_ms']} ms)")
