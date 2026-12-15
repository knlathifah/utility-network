# Rekon Aset GeoAI · Utility Network

Prototipe **rekonsiliasi aset jaringan listrik** dengan GeoAI untuk D.I. Yogyakarta.
Hasil deteksi menara, tiang, dan trafo dari citra atau foto survei dibandingkan dengan data GIS jaringan.
Tujuannya menemukan aset yang **belum terdata**, **hilang**, atau **atributnya salah**.

**Demo publik:** https://knlathifah.github.io/utility-network/

> ⚠️ **Deteksi AI di demo publik adalah SIMULASI.** Data jaringan (menara transmisi dan jalur SUTT/SUTET)
> adalah data nyata dari OpenStreetMap. Titik "deteksi" dibuat dari data OSM dengan aturan yang terdokumentasi,
> karena belum ada citra atau foto survei berlabel yang publik untuk wilayah ini. Status di peta **bukan** kondisi lapangan sebenarnya.
> Proyek ini bukan produk resmi Esri atau PLN.

---

## Alur kerja

```
Foto survei ──► Deteksi AI ──► Simpan & proses ──► Rekonsiliasi ──► Review petugas ──► Update GIS
(drone/HP)      (YOLO)         (Laravel+PostGIS)   (ST_DWithin 5 m)   (setujui/tolak)    (Utility Network)
```

| Status | Arti | Tindak lanjut |
|---|---|---|
| **Cocok** | Ada di foto dan di GIS (jarak ≤ 5 m, kelas sepadan) | — |
| **Baru, belum di GIS** | Terlihat di foto, belum ada di GIS | Tambahkan ke GIS setelah dicek |
| **Tidak terlihat di foto** | Ada di GIS, tidak terdeteksi | Kirim tim survei |
| **Atribut berbeda** | Posisi cocok, material berbeda | Perbarui atribut |

Pasangan dipilih dari jarak terdekat dan dipasangkan satu-satu. Aturannya sama persis di Python
(`pipeline/reconcile.py`) dan di Laravel/PostGIS (`backend/app/Services/Reconciler.php`), dan ini diuji.

## Isi repositori

```
pipeline/   Python: ambil OSM → simulasi deteksi → rekonsiliasi; detect.py untuk foto sungguhan
data/       Snapshot GeoJSON terbaru (diperbarui otomatis setiap Senin oleh GitHub Actions)
web/        Situs publik: ArcGIS Maps SDK for JavaScript + Calcite Design System (Vite)
backend/    Laravel 13 + PostgreSQL/PostGIS: API GeoJSON, rekonsiliasi, review petugas
.github/    Workflow: data & deploy GitHub Pages, uji backend
```

## Data

| Lapisan | Sumber | Tag OSM |
|---|---|---|
| Aset GIS | OpenStreetMap, wilayah administratif D.I. Yogyakarta (relasi [5616105](https://www.openstreetmap.org/relation/5616105)) | `power=tower`, `pole`, `transformer`, `substation` |
| Jalur listrik | OpenStreetMap | `power=line`, `minor_line`, `cable` |
| Deteksi | **Simulasi** (`pipeline/simulate.py`, seed tetap) | — |

Data diambil lewat Overpass API. Jika area administratif gagal diambil, dipakai kotak batas cadangan.

**Mengapa transmisi, bukan distribusi?** Saat proyek dibuat (Desember 2026), OSM untuk seluruh DIY hanya
memuat ±43 tiang distribusi dan tidak ada trafo, sedangkan menara transmisi ±500 buah dengan ±37 jalur.
Kota Yogyakarta sendiri hanya memuat 2 gardu. Karena itu demo berfokus ke jaringan transmisi. Pipeline tetap
mendukung tiang dan trafo, jadi begitu data distribusi bertambah di OSM (atau diganti data GIS sendiri),
data itu ikut diproses.
File di `data/` bisa diunduh langsung atau dari menu *Data & metode* di situs.

Aturan simulasi (bisa dicek di kode):
- ±95,5% aset OSM "terdeteksi", posisinya digeser acak (σ 1,2 m) untuk meniru error GPS dan model.
- Sisanya sengaja tidak terdeteksi, sehingga berstatus *hilang*.
- 6% aset yang punya tag `material` dibaca berbeda, sehingga berstatus *atribut berbeda*.
- Aset baru (±3,5% dari jumlah aset) disisipkan di sepanjang jalur listrik: menara di SUTT/SUTET (≥ 150 m
  dari menara OSM) atau tiang di jaringan distribusi (≥ 25 m). Statusnya *baru*.

Data jaringan © kontributor OpenStreetMap, lisensi [ODbL 1.0](https://opendatacommons.org/licenses/odbl/).
Turunan data di `data/` juga berlisensi ODbL.

## Menjalankan sendiri

### 1. Pipeline data (Python 3.11+)

```bash
pip install -r pipeline/requirements.txt
pytest -q pipeline/tests            # uji logika
python pipeline/run_all.py          # ambil OSM terbaru → data/ dan web/public/data/
```

### 2. Situs web

```bash
cd web
npm ci
npm run dev        # http://localhost:5173
npm run build      # hasil di web/dist
```

**Bahasa:** situs terbuka dalam bahasa Inggris. Tombol ID/EN di kanan atas mengganti bahasa situs, legenda,
dan popup peta, dan pilihannya disimpan di browser. Untuk tautan langsung ke versi Indonesia pakai `?lang=id`.
Semua teks ada di `web/src/i18n.js`.

**Ponsel:** di layar ≤ 720 px panel pindah ke bawah peta, dan detail temuan tampil di panel yang sama.

Opsional `VITE_ARCGIS_API_KEY` (atau *repository variable* `ARCGIS_API_KEY` di GitHub) untuk memakai
basemap Esri *Light Gray*. Tanpa kunci, peta memakai basemap OpenStreetMap.

**Tampilan:** komponen [Calcite Design System](https://developers.arcgis.com/calcite-design-system/)
(shell, action bar, panel, list, chip, dialog) dan map components ArcGIS, sama dengan aplikasi COTS
Esri seperti Instant Apps dan Experience Builder. Font mengikuti token Calcite:
`"Avenir Next", Avenir, "Helvetica Neue", sans-serif`. Avenir Next adalah font berlisensi, jadi tidak
disertakan di repo ini. Font itu tampil di perangkat yang sudah memilikinya (mis. macOS/iOS); perangkat
lain memakai font cadangan.

### 3. Backend Laravel + PostGIS

Dengan Docker:

```bash
python pipeline/run_all.py          # pastikan data/ terisi
docker compose up --build           # API di http://localhost:8000/api/summary
```

Tanpa Docker (PHP 8.3, Composer, PostgreSQL 16 + PostGIS 3):

```bash
cd backend
composer install
cp .env.example .env && php artisan key:generate   # isi DB_* dan REKON_REVIEW_TOKEN
php artisan migrate
php artisan rekon:import ../data
php artisan rekon:reconcile          # --radius=5
php artisan serve
php artisan test                     # butuh database rekon_test
```

#### API

| Metode | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/summary` | Ringkasan status, review, per kelas |
| GET | `/api/reconciliation?status=&kelas=&review=&bbox=&limit=&offset=` | GeoJSON temuan |
| GET | `/api/reconciliation/{rekon_id}` | Detail satu temuan |
| GET | `/api/gis-assets`, `/api/detections`, `/api/network-lines` | GeoJSON per lapisan (`bbox=minLon,minLat,maxLon,maxLat`) |
| POST | `/api/reconciliation/{rekon_id}/review` | `{keputusan: disetujui\|ditolak, reviewer, catatan}` · Bearer token |
| POST | `/api/detections` | Unggah FeatureCollection hasil `detect.py`, lalu rekonsiliasi ulang · Bearer token |

Saat temuan **baru** disetujui, aset ditulis lewat `AssetWriter`:
- `REKON_WRITER=database` (default): masuk tabel `gis_assets` dengan `source = review`.
- `REKON_WRITER=arcgis`: dikirim dengan `applyEdits` ke layer feature service, misalnya layer tiang
  Utility Network di ArcGIS Enterprise. Atur `ARCGIS_FEATURE_LAYER_URL`, `ARCGIS_TOKEN`, dan sebaiknya
  `ARCGIS_GDB_VERSION` (versi cabang), lalu sesuaikan nama field di `AssetWriter.php` dengan skema Anda.
  Mode ini belum diuji terhadap Utility Network sungguhan.

`php artisan rekon:export ../web/public/data` menulis hasil rekonsiliasi (termasuk status review)
dalam format yang dibaca situs statis.

## Memakai foto sungguhan

1. Kumpulkan citra atau foto ber-GPS (drone, kamera mobil, atau citra satelit resolusi tinggi), lalu beri
   label kotak `menara`, `tiang`, `trafo` (mis. dengan Label Studio atau CVAT). Mulai dari beberapa ratus contoh.
2. Latih model YOLO: `yolo detect train data=dataset.yaml model=yolo11n.pt epochs=100`.
   Alternatifnya, pakai `arcgis.learn` di ArcGIS Pro / ArcGIS Notebooks.
3. Jalankan `python pipeline/detect.py --photos foto/ --weights best.pt --out data/detections.geojson`.
4. Unggah ke backend (`POST /api/detections`) atau jalankan ulang `rekon:import` dan `rekon:reconcile`.

Posisi objek dari satu foto miring hanya perkiraan. Untuk akurasi tinggi pakai foto nadir/orthomosaic
atau fotogrametri.

## Lisensi

- Kode: MIT (lihat `LICENSE`).
- Data turunan OSM di `data/`: ODbL 1.0.
- ArcGIS Maps SDK for JavaScript dan Calcite Components: lisensi Esri (dimuat dari npm/CDN, tidak diubah).
