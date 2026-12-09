"""SIMULASI hasil deteksi AI dari foto survei.

Belum ada foto drone/citra berlabel publik untuk D.I. Yogyakarta, jadi hasil
"deteksi" di sini dibangkitkan dari data OSM dengan aturan yang tetap dan
seed acak yang tetap (hasil selalu sama untuk data OSM yang sama).
Setiap fitur diberi `simulated: true`. Ganti file ini dengan keluaran model
sungguhan (lihat pipeline/detect.py) ketika foto survei sudah tersedia.

Aturan:
- Tiap tiang/menara/trafo OSM terdeteksi dengan peluang P_DETECT, posisinya
  bergeser acak (GPS + error model) rata-rata ~1,5 m.
- Sebagian kecil aset OSM sengaja tidak terdeteksi -> akan jadi status "hilang".
- Untuk aset yang punya tag `material`, sebagian kecil deteksi membaca
  material berbeda -> status "atribut_beda".
- Aset "baru" disisipkan di sepanjang jalur listrik OSM pada titik yang jauh
  dari aset mana pun (>= MIN_GAP_NEW m; untuk SUTT/SUTET >= MIN_GAP_TOWER m,
  karena jarak antarmenara ratusan meter) -> status "baru". Di jalur transmisi
  yang disisipkan adalah menara, di jaringan distribusi adalah tiang.
"""
from __future__ import annotations

import math
import random

from geo import GridIndex, LocalProjection, line_length_m, point_along

SEED = 20261210
P_DETECT = 0.955
P_MATERIAL_MISREAD = 0.06
NEW_RATIO = 0.035
MIN_GAP_NEW = 25.0
MIN_GAP_TOWER = 150.0
POS_SIGMA_M = 1.2
MATERIALS = ["concrete", "steel", "wood"]
DETECTABLE = {"tiang", "menara", "trafo"}


def _confidence(rng: random.Random) -> float:
    return round(min(0.99, max(0.55, rng.betavariate(9, 1.6))), 2)


def simulate(gis_assets: dict, network_lines: dict) -> dict:
    rng = random.Random(SEED)
    feats = [f for f in gis_assets["features"] if f["properties"]["kelas"] in DETECTABLE]
    feats.sort(key=lambda f: f["properties"]["asset_id"])  # urutan stabil
    if not feats:
        return {"type": "FeatureCollection", "features": []}
    lon0 = sum(f["geometry"]["coordinates"][0] for f in feats) / len(feats)
    lat0 = sum(f["geometry"]["coordinates"][1] for f in feats) / len(feats)
    proj = LocalProjection(lon0, lat0)

    out = []
    n = 0

    def add(lon, lat, kelas, material, source_note):
        nonlocal n
        n += 1
        out.append({"type": "Feature", "properties": {
            "detection_id": f"DET-{n:05d}", "kelas": kelas, "material": material,
            "confidence": _confidence(rng), "foto": f"SIM-IMG-{(n - 1) // 3 + 1:05d}",
            "simulated": True, "catatan_simulasi": source_note},
            "geometry": {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}})

    index = GridIndex(cell=MIN_GAP_NEW)
    for f in feats:
        lon, lat = f["geometry"]["coordinates"]
        x, y = proj.to_xy(lon, lat)
        index.add(x, y, f)
        p = f["properties"]
        if rng.random() > P_DETECT:
            continue  # sengaja tidak terdeteksi
        dx, dy = rng.gauss(0, POS_SIGMA_M), rng.gauss(0, POS_SIGMA_M)
        material = p.get("material")
        note = "posisi OSM + noise"
        if material and rng.random() < P_MATERIAL_MISREAD:
            material = rng.choice([m for m in MATERIALS if m != material])
            note = "material sengaja dibuat berbeda"
        dlon, dlat = proj.to_lonlat(x + dx, y + dy)
        add(dlon, dlat, p["kelas"], material, note)

    # Aset baru di sepanjang jalur listrik (menara di SUTT/SUTET, tiang di distribusi).
    lines = [l for l in network_lines["features"] if l["properties"].get("power") in ("minor_line", "line")]
    lines.sort(key=lambda l: l["properties"]["line_id"])
    target = max(1, round(len(feats) * NEW_RATIO)) if lines else 0
    tries = 0
    while target > 0 and tries < target * 60:
        tries += 1
        line = rng.choice(lines)
        transmisi = line["properties"].get("power") == "line"
        gap = MIN_GAP_TOWER if transmisi else MIN_GAP_NEW
        coords = line["geometry"]["coordinates"]
        length = line_length_m(proj, coords)
        if length < gap * 2:
            continue
        lon, lat = point_along(proj, coords, rng.uniform(gap, length - gap))
        x, y = proj.to_xy(lon, lat)
        if index.within(x, y, gap):
            continue
        index.add(x, y, None)
        dlon, dlat = proj.to_lonlat(x + rng.gauss(0, POS_SIGMA_M), y + rng.gauss(0, POS_SIGMA_M))
        if transmisi:
            add(dlon, dlat, "menara", "steel", "menara baru di jalur SUTT/SUTET OSM")
        else:
            add(dlon, dlat, "tiang", rng.choice(["concrete", "concrete", "steel"]), "tiang baru di jalur OSM")
        target -= 1

    return {"type": "FeatureCollection", "features": out}
