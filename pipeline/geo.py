"""Fungsi geometri kecil tanpa dependensi eksternal.

Untuk area sebesar satu kota, proyeksi equirectangular lokal cukup akurat
(error jauh di bawah 1 cm per 5 m), jadi jarak dihitung dalam meter di
bidang datar di sekitar titik acuan.
"""
from __future__ import annotations

import math
from collections import defaultdict
from typing import Iterable

EARTH_R = 6_371_008.8  # meter


class LocalProjection:
    """Konversi lon/lat <-> meter di sekitar titik acuan."""

    def __init__(self, lon0: float, lat0: float):
        self.lon0 = lon0
        self.lat0 = lat0
        self.kx = math.radians(1) * EARTH_R * math.cos(math.radians(lat0))
        self.ky = math.radians(1) * EARTH_R

    def to_xy(self, lon: float, lat: float) -> tuple[float, float]:
        return ((lon - self.lon0) * self.kx, (lat - self.lat0) * self.ky)

    def to_lonlat(self, x: float, y: float) -> tuple[float, float]:
        return (self.lon0 + x / self.kx, self.lat0 + y / self.ky)


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_R * math.asin(math.sqrt(a))


class GridIndex:
    """Indeks grid sederhana untuk mencari titik terdekat dalam radius (meter)."""

    def __init__(self, cell: float = 10.0):
        self.cell = cell
        self.cells: dict[tuple[int, int], list[tuple[float, float, object]]] = defaultdict(list)

    def _key(self, x: float, y: float) -> tuple[int, int]:
        return (math.floor(x / self.cell), math.floor(y / self.cell))

    def add(self, x: float, y: float, item: object) -> None:
        self.cells[self._key(x, y)].append((x, y, item))

    def within(self, x: float, y: float, radius: float) -> list[tuple[float, object]]:
        r = math.ceil(radius / self.cell)
        kx, ky = self._key(x, y)
        out = []
        for i in range(kx - r, kx + r + 1):
            for j in range(ky - r, ky + r + 1):
                for px, py, item in self.cells.get((i, j), ()):
                    d = math.hypot(px - x, py - y)
                    if d <= radius:
                        out.append((d, item))
        out.sort(key=lambda t: t[0])
        return out


def line_length_m(proj: LocalProjection, coords: list[list[float]]) -> float:
    pts = [proj.to_xy(*c) for c in coords]
    return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))


def point_along(proj: LocalProjection, coords: list[list[float]], dist: float) -> tuple[float, float]:
    """Titik (lon, lat) pada jarak `dist` meter dari awal garis."""
    pts = [proj.to_xy(*c) for c in coords]
    walked = 0.0
    for a, b in zip(pts, pts[1:]):
        seg = math.hypot(b[0] - a[0], b[1] - a[1])
        if seg > 0 and walked + seg >= dist:
            t = (dist - walked) / seg
            return proj.to_lonlat(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
        walked += seg
    return tuple(coords[-1])  # type: ignore[return-value]


def centroid(coords: Iterable[list[float]]) -> tuple[float, float]:
    pts = list(coords)
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def assemble_rings(ways: list[list[list[float]]]) -> list[list[list[float]]]:
    """Gabungkan potongan garis (anggota relasi batas) menjadi ring tertutup."""
    # Bulatkan koordinat agar ujung-ujung garis yang sama persis cocok.
    pool = [[[round(x, 7), round(y, 7)] for x, y in w] for w in ways if len(w) >= 2]
    rings = []
    while pool:
        ring = pool.pop(0)
        changed = True
        while ring[0] != ring[-1] and changed:
            changed = False
            for i, w in enumerate(pool):
                if w[0] == ring[-1]:
                    ring += w[1:]
                elif w[-1] == ring[-1]:
                    ring += list(reversed(w))[1:]
                elif w[-1] == ring[0]:
                    ring = w[:-1] + ring
                elif w[0] == ring[0]:
                    ring = list(reversed(w))[:-1] + ring
                else:
                    continue
                pool.pop(i)
                changed = True
                break
        if ring[0] == ring[-1] and len(ring) >= 4:
            rings.append(ring)
    return rings
