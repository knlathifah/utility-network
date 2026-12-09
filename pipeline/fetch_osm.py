"""Ambil data jaringan listrik D.I. Yogyakarta dari OpenStreetMap (Overpass API)
lalu ubah menjadi GeoJSON yang dipakai pipeline.

Data OSM: © kontributor OpenStreetMap, lisensi ODbL 1.0.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import requests

from geo import assemble_rings, centroid

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

# Relasi OSM "Daerah Istimewa Yogyakarta" (admin_level 4). Di OSM, jaringan distribusi
# (tiang/trafo) di DIY hampir belum dipetakan, jadi proyek ini fokus ke jaringan transmisi.
REL_ID = 5616105
AREA_ID = 3_600_000_000 + REL_ID
WILAYAH = "D.I. Yogyakarta"
# Cadangan jika area gagal: kotak batas DIY (selatan, barat, utara, timur).
BBOX = (-8.2100, 110.0000, -7.5400, 110.8400)

QUERY_AREA = f"""
[out:json][timeout:600];
area({AREA_ID})->.a;
(
  node["power"~"^(pole|tower|transformer|substation)$"](area.a);
  way["power"~"^(line|minor_line|cable|substation)$"](area.a);
);
out tags geom;
"""

QUERY_BOUNDARY = f"[out:json][timeout:300];rel({REL_ID});out tags geom;"


def query_bbox() -> str:
    s, w, n, e = BBOX
    b = f"({s},{w},{n},{e})"
    return f"""
[out:json][timeout:600];
(
  node["power"~"^(pole|tower|transformer|substation)$"]{b};
  way["power"~"^(line|minor_line|cable|substation)$"]{b};
);
out tags geom;
"""


def overpass(query: str) -> dict:
    last = None
    for attempt in range(5):
        for url in ENDPOINTS:
            try:
                r = requests.post(url, data={"data": query}, timeout=660,
                                  headers={"User-Agent": "geoai-rekon-aset-yogyakarta (github)"})
                if r.status_code == 200:
                    data = r.json()
                    if data.get("remark"):
                        print(f"::warning::Overpass {url}: {data['remark'][:300]}")
                    return data
                last = f"{url} -> HTTP {r.status_code}: {r.text[:200]}"
            except (requests.RequestException, ValueError) as exc:  # noqa: PERF203
                last = f"{url} -> {exc}"
            print(f"::warning::{last}")
        time.sleep(min(30 * 2 ** attempt, 300))  # server Overpass sering penuh: tunggu makin lama
    raise RuntimeError(f"Overpass gagal: {last}")


def fetch(raw_path: Path) -> dict:
    data = overpass(QUERY_AREA)
    n_power = sum(1 for el in data.get("elements", []) if el.get("tags", {}).get("power"))
    print(f"Overpass (area {WILAYAH}): {len(data.get('elements', []))} elemen, {n_power} bertag power")
    if not n_power:
        print("Area admin tidak ditemukan / kosong, memakai bbox cadangan.")
        data = overpass(query_bbox())
    try:  # batas wilayah diambil terpisah; gagal di sini tidak menghentikan pipeline
        data["elements"] += overpass(QUERY_BOUNDARY).get("elements", [])
    except RuntimeError as exc:
        print(f"::warning::Batas wilayah gagal diambil: {exc}")
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    raw_path.write_text(json.dumps(data))
    return data


ASSET_CLASS = {"pole": "tiang", "tower": "menara", "transformer": "trafo", "substation": "gardu"}


def _clean_tags(tags: dict) -> dict:
    keep = ("power", "material", "height", "operator", "ref", "voltage", "transformer",
            "location", "line_management", "design", "name", "cables", "frequency")
    return {k: v for k, v in tags.items() if k in keep}


def convert(raw: dict) -> dict[str, dict]:
    """OSM JSON -> {'boundary','network_lines','gis_assets'} sebagai FeatureCollection."""
    lines, assets, boundary = [], [], []
    rels = [el for el in raw.get("elements", []) if el["type"] == "relation"]
    roles = sorted({(m.get("type"), m.get("role"), "geometry" in m) for r in rels for m in r.get("members", [])})
    print(f"::notice title=Relasi batas::{len(rels)} relasi; tag={[r.get('tags', {}).get('boundary') for r in rels]}; anggota={roles[:8]}")
    for el in raw.get("elements", []):
        tags = el.get("tags", {})
        power = tags.get("power")
        osm_id = f"{el['type'][0]}{el['id']}"
        if el["type"] == "relation" and tags.get("boundary") == "administrative":
            outer = [[[p["lon"], p["lat"]] for p in m["geometry"]]
                     for m in el.get("members", [])
                     if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("geometry")]
            rings = assemble_rings(outer)
            print(f"::notice title=Batas wilayah::{len(outer)} potongan garis -> {len(rings)} ring tertutup")
            if rings:
                geometry = {"type": "MultiPolygon", "coordinates": [[r] for r in rings]}
            elif outer:  # cadangan: tampilkan sebagai garis tepi
                print("::warning::Batas wilayah tidak tertutup; disimpan sebagai MultiLineString.")
                geometry = {"type": "MultiLineString", "coordinates": outer}
            else:
                continue
            boundary.append({"type": "Feature", "properties": {"name": tags.get("name"), "osm_id": osm_id},
                             "geometry": geometry})
            continue
        if el["type"] == "node" and power in ASSET_CLASS:
            props = {"asset_id": f"OSM-{osm_id}", "osm_id": osm_id, "kelas": ASSET_CLASS[power], **_clean_tags(tags)}
            # Tiang yang menyandang trafo ditandai sebagai trafo juga.
            if power == "pole" and tags.get("transformer"):
                props["has_trafo"] = True
            assets.append({"type": "Feature", "properties": props,
                           "geometry": {"type": "Point", "coordinates": [el["lon"], el["lat"]]}})
        elif el["type"] == "way" and el.get("geometry"):
            coords = [[p["lon"], p["lat"]] for p in el["geometry"]]
            if power == "substation":
                lon, lat = centroid(coords)
                assets.append({"type": "Feature",
                               "properties": {"asset_id": f"OSM-{osm_id}", "osm_id": osm_id, "kelas": "gardu",
                                              **_clean_tags(tags)},
                               "geometry": {"type": "Point", "coordinates": [lon, lat]}})
            elif power in ("line", "minor_line", "cable") and len(coords) >= 2:
                lines.append({"type": "Feature",
                              "properties": {"line_id": f"OSM-{osm_id}", "osm_id": osm_id,
                                             "jenis": {"line": "SUTT/SUTM", "minor_line": "jaringan distribusi",
                                                       "cable": "kabel"}[power],
                                             **_clean_tags(tags)},
                              "geometry": {"type": "LineString", "coordinates": coords}})
    fc = lambda feats: {"type": "FeatureCollection", "features": feats}  # noqa: E731
    return {"boundary": fc(boundary), "network_lines": fc(lines), "gis_assets": fc(assets),
            "osm_base": raw.get("osm3s", {}).get("timestamp_osm_base")}
