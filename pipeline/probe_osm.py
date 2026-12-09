"""Diagnostik sementara: hitung data listrik OSM di beberapa wilayah."""
import time
import requests

URL = "https://overpass-api.de/api/interpreter"
HEAD = {"User-Agent": "geoai-rekon-aset-yogyakarta (github actions probe)"}
AREAS = {
    "Kota Yogyakarta (rel)": 'rel["boundary"="administrative"]["name"~"Yogyakarta"]',
    "DIY": 'rel["boundary"="administrative"]["admin_level"="4"]["name"~"Yogyakarta"]',
    "Sleman": 'rel["boundary"="administrative"]["admin_level"="5"]["name"~"Sleman"]',
    "Bantul": 'rel["boundary"="administrative"]["admin_level"="5"]["name"~"Bantul"]',
    "Kota Semarang": 'rel["boundary"="administrative"]["admin_level"="5"]["name"~"^(Kota )?Semarang$"]',
    "Kota Bandung": 'rel["boundary"="administrative"]["admin_level"="5"]["name"~"^(Kota )?Bandung$"]',
    "Kota Denpasar": 'rel["boundary"="administrative"]["admin_level"="5"]["name"~"Denpasar"]',
    "Kota Surabaya": 'rel["boundary"="administrative"]["admin_level"="5"]["name"~"Surabaya"]',
}
for name, sel in AREAS.items():
    if name.endswith("(rel)"):
        q = f"[out:json][timeout:120];{sel};out tags;"
        for attempt in range(3):
            try:
                r = requests.post(URL, data={"data": q}, timeout=200, headers=HEAD)
                rels = [(e["id"], e["tags"].get("name"), e["tags"].get("admin_level")) for e in r.json()["elements"]]
                print(f"::warning title=REL::{rels}")
                break
            except Exception as exc:
                print(f"::warning title=REL gagal::{exc} {r.text[:400]!r}")
                time.sleep(20)
        continue
    q = f"""[out:json][timeout:180];{sel}->.r;.r map_to_area->.a;
    node["power"="pole"](area.a);out count;node["power"="tower"](area.a);out count;
    node["power"="transformer"](area.a);out count;way["power"~"^(line|minor_line|cable)$"](area.a);out count;"""
    for attempt in range(3):
        try:
            r = requests.post(URL, data={"data": q}, timeout=240, headers=HEAD)
            c = [e["tags"].get("total") for e in r.json()["elements"]]
            print(f"::warning title={name}::pole,tower,trafo,lines = {c}")
            break
        except Exception as exc:
            print(f"::warning title={name} gagal::{exc} {r.text[:300]!r}")
            time.sleep(30)
    time.sleep(5)
