"""Uji pipeline dengan data buatan (bukan data OSM asli)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fetch_osm import convert  # noqa: E402
from geo import LocalProjection, haversine_m  # noqa: E402
from reconcile import reconcile  # noqa: E402
from simulate import simulate  # noqa: E402

LON0, LAT0 = 110.3650, -7.8010


def synthetic_overpass(n_poles=200, spacing=40.0):
    proj = LocalProjection(LON0, LAT0)
    els, line_geom = [], []
    for i in range(n_poles):
        lon, lat = proj.to_lonlat(i * spacing, 0)
        tags = {"power": "pole"}
        if i % 3 == 0:
            tags["material"] = "concrete"
        els.append({"type": "node", "id": 1000 + i, "lat": lat, "lon": lon, "tags": tags})
        line_geom.append({"lat": lat, "lon": lon})
    for i in range(10):
        lon, lat = proj.to_lonlat(i * 400 + 20, 0)
        els.append({"type": "node", "id": 5000 + i, "lat": lat, "lon": lon, "tags": {"power": "transformer"}})
    # jalur terpisah tanpa tiang (tempat tiang "baru" bisa disisipkan)
    gap_line = [dict(zip(("lon", "lat"), proj.to_lonlat(0, 300 + j * 50))) for j in range(40)]
    els.append({"type": "way", "id": 9000, "tags": {"power": "minor_line"}, "geometry": line_geom})
    els.append({"type": "way", "id": 9001, "tags": {"power": "minor_line"}, "geometry": gap_line})
    sq = [proj.to_lonlat(*p) for p in [(-100, -100), (9000, -100), (9000, 2500), (-100, 2500)]]
    half1 = [{"lon": a, "lat": b} for a, b in sq[:3]]
    half2 = [{"lon": a, "lat": b} for a, b in sq[2:] + sq[:1]]
    els.append({"type": "relation", "id": 1, "tags": {"boundary": "administrative", "name": "Kota Uji"},
                "members": [{"type": "way", "role": "outer", "geometry": half1},
                            {"type": "way", "role": "outer", "geometry": half2}]})
    return {"elements": els, "osm3s": {"timestamp_osm_base": "2026-01-01T00:00:00Z"}}


def test_convert_layers():
    layers = convert(synthetic_overpass())
    assert len(layers["gis_assets"]["features"]) == 210
    assert len(layers["network_lines"]["features"]) == 2
    assert layers["boundary"]["features"][0]["geometry"]["type"] == "MultiPolygon"


def test_projection_matches_haversine():
    proj = LocalProjection(LON0, LAT0)
    lon, lat = proj.to_lonlat(30, 40)
    assert abs(haversine_m(LON0, LAT0, lon, lat) - 50) < 0.01


def test_simulation_is_deterministic_and_flagged():
    layers = convert(synthetic_overpass())
    a = simulate(layers["gis_assets"], layers["network_lines"])
    b = simulate(layers["gis_assets"], layers["network_lines"])
    assert a == b
    assert all(f["properties"]["simulated"] for f in a["features"])


def test_reconcile_statuses_add_up():
    layers = convert(synthetic_overpass())
    det = simulate(layers["gis_assets"], layers["network_lines"])
    rekon, summary = reconcile(layers["gis_assets"], det)
    s = summary["status"]
    n_gis, n_det = 210, len(det["features"])
    matched = s["cocok"] + s["atribut_beda"]
    assert matched + s["hilang"] == n_gis
    assert matched + s["baru"] == n_det
    assert s["baru"] > 0 and s["hilang"] > 0 and matched > 180


def test_reconcile_exact_cases():
    def pt(fid, kelas, lon, lat, **p):
        return {"type": "Feature", "properties": {"kelas": kelas, **fid, **p},
                "geometry": {"type": "Point", "coordinates": [lon, lat]}}
    proj = LocalProjection(LON0, LAT0)
    g = {"type": "FeatureCollection", "features": [
        pt({"asset_id": "A"}, "tiang", *proj.to_lonlat(0, 0), material="concrete"),
        pt({"asset_id": "B"}, "tiang", *proj.to_lonlat(100, 0), material="concrete"),
        pt({"asset_id": "C"}, "trafo", *proj.to_lonlat(200, 0)),
    ]}
    d = {"type": "FeatureCollection", "features": [
        pt({"detection_id": "1"}, "tiang", *proj.to_lonlat(2, 0), material="concrete"),   # cocok A
        pt({"detection_id": "2"}, "tiang", *proj.to_lonlat(103, 1), material="steel"),    # beda B
        pt({"detection_id": "3"}, "tiang", *proj.to_lonlat(203, 0)),                       # kelas beda -> baru
        pt({"detection_id": "4"}, "tiang", *proj.to_lonlat(50, 0)),                        # baru
    ]}
    rekon, summary = reconcile(g, d)
    assert summary["status"] == {"cocok": 1, "baru": 2, "hilang": 1, "atribut_beda": 1}
    byid = {f["properties"]["rekon_id"]: f["properties"] for f in rekon["features"]}
    assert byid["RK-A"]["status"] == "cocok" and abs(byid["RK-A"]["jarak_m"] - 2) < 0.01
    assert byid["RK-B"]["status"] == "atribut_beda"
    assert byid["RK-C"]["status"] == "hilang"


def test_transmission_network_creates_new_towers():
    """Jaringan transmisi saja (kondisi nyata OSM di DIY): menara tiap ~300 m."""
    proj = LocalProjection(LON0, LAT0)
    els, geom = [], []
    for i in range(150):
        lon, lat = proj.to_lonlat(i * 300, i * 40)
        els.append({"type": "node", "id": 7000 + i, "lat": lat, "lon": lon, "tags": {"power": "tower"}})
        geom.append({"lat": lat, "lon": lon})
    # jalur kedua tanpa menara terpetakan
    geom2 = [dict(zip(("lon", "lat"), proj.to_lonlat(0, 5000 + j * 400))) for j in range(30)]
    els.append({"type": "way", "id": 9100, "tags": {"power": "line", "voltage": "150000"}, "geometry": geom})
    els.append({"type": "way", "id": 9101, "tags": {"power": "line"}, "geometry": geom2})
    layers = convert({"elements": els})
    det = simulate(layers["gis_assets"], layers["network_lines"])
    rekon, summary = reconcile(layers["gis_assets"], det)
    baru = [f for f in rekon["features"] if f["properties"]["status"] == "baru"]
    assert baru and all(f["properties"]["kelas"] == "menara" for f in baru)
    assert summary["per_kelas"]["menara"]["cocok"] > 130
