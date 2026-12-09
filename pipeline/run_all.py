"""Jalankan seluruh pipeline: OSM -> simulasi deteksi -> rekonsiliasi.

    python pipeline/run_all.py                 # ambil data OSM terbaru
    python pipeline/run_all.py --raw file.json # pakai file Overpass yang sudah ada

Keluaran ditulis ke data/ dan disalin ke web/public/data/.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from fetch_osm import WILAYAH, convert, fetch  # noqa: E402
from reconcile import reconcile  # noqa: E402
from simulate import SEED, simulate  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def write(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", type=Path, help="file JSON Overpass (lewati unduhan)")
    ap.add_argument("--out", type=Path, default=ROOT / "data")
    ap.add_argument("--web", type=Path, default=ROOT / "web" / "public" / "data")
    args = ap.parse_args()

    raw = json.loads(args.raw.read_text()) if args.raw else fetch(ROOT / "build" / "osm_raw.json")
    layers = convert(raw)
    # Server Overpass sering penuh; jika batas wilayah gagal diambil, pakai versi sebelumnya.
    prev = args.out / "boundary.geojson"
    if not layers["boundary"]["features"] and prev.exists():
        old = json.loads(prev.read_text())
        if old.get("features"):
            print("Batas wilayah memakai snapshot sebelumnya.")
            layers["boundary"] = old
    detections = simulate(layers["gis_assets"], layers["network_lines"])
    rekon, summary = reconcile(layers["gis_assets"], detections)

    kelas_count: dict[str, int] = {}
    for f in layers["gis_assets"]["features"]:
        k = f["properties"]["kelas"]
        kelas_count[k] = kelas_count.get(k, 0) + 1

    summary.update({
        "wilayah": WILAYAH,
        "dibuat": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "osm_snapshot": layers["osm_base"],
        "jumlah_aset_gis": kelas_count,
        "jumlah_jaringan": len(layers["network_lines"]["features"]),
        "jumlah_deteksi": len(detections["features"]),
        "simulasi": {"seed": SEED, "keterangan": "Deteksi AI adalah SIMULASI dari data OSM, bukan hasil foto nyata."},
        "atribusi": "Data jaringan © kontributor OpenStreetMap (ODbL 1.0)",
    })

    outputs = {
        "boundary.geojson": layers["boundary"],
        "network_lines.geojson": layers["network_lines"],
        "gis_assets.geojson": layers["gis_assets"],
        "detections.geojson": detections,
        "reconciliation.geojson": rekon,
        "summary.json": summary,
    }
    for name, obj in outputs.items():
        write(args.out / name, obj)
    if args.web:
        args.web.mkdir(parents=True, exist_ok=True)
        for name in outputs:
            shutil.copy(args.out / name, args.web / name)

    if not layers["gis_assets"]["features"]:
        print("::error::Tidak ada aset listrik ditemukan dari OSM.")
        return 1
    print(json.dumps({k: summary[k] for k in ("total", "status", "jumlah_aset_gis", "jumlah_deteksi")}, indent=2))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # tampilkan sebagai anotasi GitHub Actions
        import traceback

        tb = traceback.format_exc().replace("\n", "%0A")
        print(f"::error title=Pipeline gagal::{exc}%0A{tb}")
        raise
