"""Deteksi tiang/trafo dari foto survei sungguhan (pengganti simulate.py).

Belum dipakai oleh demo publik karena belum ada foto survei. Cara pakai:

    pip install -r pipeline/requirements-detect.txt
    python pipeline/detect.py --photos foto_survei/ --weights model/tiang-trafo.pt \
        --out data/detections.geojson

Kebutuhan:
- Foto JPG dengan GPS di EXIF (drone dan kebanyakan kamera HP menyimpannya).
- Bobot model YOLO yang sudah dilatih dengan kelas `tiang`, `menara`, `trafo`
  (lihat README bagian "Melatih model").

Catatan posisi: script ini memakai posisi GPS foto ditambah perkiraan arah
dan jarak objek dari kamera (dari heading EXIF dan tinggi kotak deteksi).
Untuk akurasi tinggi gunakan foto nadir drone + orthomosaic, atau
fotogrametri (posisi objek dari beberapa foto).
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

KELAS_VALID = {"tiang", "menara", "trafo"}
TINGGI_TIANG_M = 9.0   # tinggi tiang distribusi umum, dipakai untuk taksiran jarak
FOKUS_PX_DEFAULT = 1500.0


def exif_gps(path: Path):
    from PIL import ExifTags, Image

    img = Image.open(path)
    exif = img.getexif()
    gps = exif.get_ifd(ExifTags.IFD.GPSInfo)
    if not gps:
        return None

    def deg(v, ref):
        d = float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600
        return -d if ref in ("S", "W") else d

    lat = deg(gps[2], gps[1])
    lon = deg(gps[4], gps[3])
    heading = float(gps[17]) if 17 in gps else None
    return lon, lat, heading, img.width, img.height


def offset(lon, lat, bearing_deg, dist_m):
    r = 6_371_008.8
    b = math.radians(bearing_deg)
    dlat = dist_m * math.cos(b) / r
    dlon = dist_m * math.sin(b) / (r * math.cos(math.radians(lat)))
    return lon + math.degrees(dlon), lat + math.degrees(dlat)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--photos", type=Path, required=True)
    ap.add_argument("--weights", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("data/detections.geojson"))
    ap.add_argument("--conf", type=float, default=0.5)
    args = ap.parse_args()

    from ultralytics import YOLO

    model = YOLO(str(args.weights))
    feats, n = [], 0
    for photo in sorted(args.photos.glob("*.[jJ][pP]*[gG]")):
        meta = exif_gps(photo)
        if not meta:
            print(f"lewati {photo.name}: tidak ada GPS")
            continue
        lon, lat, heading, w, h = meta
        for box in model(str(photo), conf=args.conf, verbose=False)[0].boxes:
            kelas = model.names[int(box.cls)]
            if kelas not in KELAS_VALID:
                continue
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            if heading is not None:
                sudut = heading + ((x1 + x2) / 2 - w / 2) / w * 60  # FOV horizontal ~60°
                jarak = TINGGI_TIANG_M * FOKUS_PX_DEFAULT / max(y2 - y1, 1)
                plon, plat = offset(lon, lat, sudut, min(jarak, 40))
            else:
                plon, plat = lon, lat
            n += 1
            feats.append({"type": "Feature", "properties": {
                "detection_id": f"DET-{n:05d}", "kelas": kelas, "material": None,
                "confidence": round(float(box.conf), 2), "foto": photo.name,
                "bbox": [round(v) for v in (x1, y1, x2, y2)], "simulated": False},
                "geometry": {"type": "Point", "coordinates": [round(plon, 7), round(plat, 7)]}})
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
    print(f"{n} deteksi ditulis ke {args.out}")


if __name__ == "__main__":
    main()
