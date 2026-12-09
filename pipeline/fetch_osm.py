"""Ambil data jaringan listrik Kota Yogyakarta dari OpenStreetMap (Overpass API)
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

# Kota Yogyakarta = admin_level 5 di bawah Provinsi DIY.
AREA = '["boundary"="administrative"]["admin_level"="5"]["name"~"^(Kota )?Yogyakarta$"]'
# Cadangan jika area tidak ditemukan: kotak batas kota (selatan, barat, utara, timur).
BBOX = (-7.8400, 110.3400, -7.7550, 110.4120)

QUERY_AREA = f"""
[out:json][timeout:240];
rel{AREA}->.r;
.r map_to_area->.a;
(
  node["power"~"^(pole|tower|transformer|substation)$"](area.a);
  way["power"~"^(line|minor_line|cable|substation)$"](area.a);
);
out tags geom;
.r out tags geom;
"""


def query_bbox() -> str:
    s, w, n, e = BBOX
    b = f"({s},{w},{n},{e})"
    return f"""
[out:json][timeout:240];
(
  node["power"~"^(pole|tower|transformer|substation)$"]{b};
  way["power"~"^(line|minor_line|cable|substation)$"]{b};
);
out tags geom;
"""


def overpass(query: str) -> dict:
    last = None
    for attempt in range(3):
        for url in ENDPOINTS:
            try:
                r = requests.post(url, data={"data": query}, timeout=300,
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
        time.sleep(20 * (attempt + 1))
    raise RuntimeError(f"Overpass gagal: {last}")


def fetch(raw_path: Path) -> dict:
    data = overpass(QUERY_AREA)
    n_power = sum(1 for el in data.get("elements", []) if el.get("tags", {}).get("power"))
    print(f"Overpass (area Kota Yogyakarta): {len(data.get('elements', []))} elemen, {n_power} bertag power")
    if not n_power:
        print("Area admin tidak ditemukan / kosong, memakai bbox cadangan.")
        data = overpass(query_bbox())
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
    for el in raw.get("elements", []):
        tags = el.get("tags", {})
        power = tags.get("power")
        osm_id = f"{el['type'][0]}{el['id']}"
        if el["type"] == "relation" and tags.get("boundary") == "administrative":
            outer = [[[p["lon"], p["lat"]] for p in m["geometry"]]
                     for m in el.get("members", [])
                     if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("geometry")]
            rings = assemble_rings(outer)
            if rings:
                boundary.append({"type": "Feature", "properties": {"name": tags.get("name"), "osm_id": osm_id},
                                 "geometry": {"type": "MultiPolygon", "coordinates": [[r] for r in rings]}})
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
