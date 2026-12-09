"""Rekonsiliasi deteksi lapangan vs aset GIS.

Logika yang sama dipakai di backend Laravel (PostGIS `ST_DWithin`):
1. Pasangan (deteksi, aset GIS) dengan kelas sepadan dan jarak <= RADIUS
   diurutkan dari yang terdekat; dipasangkan satu-satu (greedy).
2. Pasangan dengan material berbeda (keduanya terisi) -> "atribut_beda",
   selain itu -> "cocok".
3. Deteksi tanpa pasangan -> "baru"; aset GIS tanpa pasangan -> "hilang".
"""
from __future__ import annotations

from collections import Counter

from geo import GridIndex, LocalProjection

RADIUS_M = 5.0
# Kelas yang boleh dipasangkan (deteksi -> kelas GIS).
COMPATIBLE = {"tiang": {"tiang", "menara"}, "menara": {"menara", "tiang"}, "trafo": {"trafo"}}
STATUS_LABEL = {"cocok": "Cocok", "baru": "Baru, belum di GIS",
                "hilang": "Tidak terlihat di foto", "atribut_beda": "Atribut berbeda"}


def reconcile(gis_assets: dict, detections: dict, radius: float = RADIUS_M) -> tuple[dict, dict]:
    gis = [f for f in gis_assets["features"] if f["properties"]["kelas"] in {"tiang", "menara", "trafo"}]
    det = detections["features"]
    allpts = gis + det
    if not allpts:
        return {"type": "FeatureCollection", "features": []}, {"total": 0, "status": {}}
    lon0 = sum(f["geometry"]["coordinates"][0] for f in allpts) / len(allpts)
    lat0 = sum(f["geometry"]["coordinates"][1] for f in allpts) / len(allpts)
    proj = LocalProjection(lon0, lat0)

    idx = GridIndex(cell=radius * 2)
    for i, f in enumerate(gis):
        idx.add(*proj.to_xy(*f["geometry"]["coordinates"]), i)

    candidates = []
    for j, d in enumerate(det):
        x, y = proj.to_xy(*d["geometry"]["coordinates"])
        ok = COMPATIBLE.get(d["properties"]["kelas"], set())
        for dist, i in idx.within(x, y, radius):
            if gis[i]["properties"]["kelas"] in ok:
                candidates.append((dist, j, i))
    candidates.sort()

    used_d, used_g, results = set(), set(), []
    for dist, j, i in candidates:
        if j in used_d or i in used_g:
            continue
        used_d.add(j)
        used_g.add(i)
        dp, gp = det[j]["properties"], gis[i]["properties"]
        status = "cocok"
        if dp.get("material") and gp.get("material") and dp["material"] != gp["material"]:
            status = "atribut_beda"
        results.append(_feature(status, det[j], gis[i], dist))
    for j, d in enumerate(det):
        if j not in used_d:
            results.append(_feature("baru", d, None, None))
    for i, g in enumerate(gis):
        if i not in used_g:
            results.append(_feature("hilang", None, g, None))

    results.sort(key=lambda f: f["properties"]["rekon_id"])
    counts = Counter(f["properties"]["status"] for f in results)
    by_class = Counter((f["properties"]["kelas"], f["properties"]["status"]) for f in results)
    summary = {
        "total": len(results),
        "radius_m": radius,
        "status": {k: counts.get(k, 0) for k in STATUS_LABEL},
        "per_kelas": {k: {s: by_class.get((k, s), 0) for s in STATUS_LABEL} for k in ("tiang", "menara", "trafo")},
    }
    return {"type": "FeatureCollection", "features": results}, summary


def _feature(status, det, gis, dist):
    src = det or gis
    dp = det["properties"] if det else {}
    gp = gis["properties"] if gis else {}
    key = gp.get("asset_id") or dp.get("detection_id")
    props = {
        "rekon_id": f"RK-{key}",
        "status": status,
        "status_label": STATUS_LABEL[status],
        "kelas": dp.get("kelas") or gp.get("kelas"),
        "detection_id": dp.get("detection_id"),
        "asset_id": gp.get("asset_id"),
        "osm_id": gp.get("osm_id"),
        "confidence": dp.get("confidence"),
        "material_deteksi": dp.get("material"),
        "material_gis": gp.get("material"),
        "jarak_m": round(dist, 2) if dist is not None else None,
        "foto": dp.get("foto"),
        "simulated": bool(det),
        "review": "menunggu" if status != "cocok" else "otomatis",
    }
    return {"type": "Feature", "properties": props, "geometry": src["geometry"]}
