// Teks antarmuka dalam dua bahasa. Kunci yang sama wajib ada di "id" dan "en".
// Nilai berisi {nama} diisi lewat t(kunci, { nama }).
const STRINGS = {
  id: {
    "meta.title": "Rekon Aset GeoAI · D.I. Yogyakarta",
    "meta.description": "Rekonsiliasi aset jaringan transmisi listrik D.I. Yogyakarta: data OpenStreetMap dibandingkan dengan deteksi AI (simulasi) memakai ArcGIS Maps SDK for JavaScript dan Calcite Design System.",

    "nav.heading": "Rekon Aset GeoAI",
    "nav.headingShort": "Rekon Aset GeoAI",
    "nav.description": "D.I. Yogyakarta · jaringan transmisi OSM vs deteksi AI",
    "nav.sim": "Deteksi AI: simulasi",
    "nav.simShort": "Simulasi",
    "nav.about": "Tentang data",

    "action.ringkasan": "Ringkasan",
    "action.daftar": "Daftar temuan",
    "action.lapisan": "Lapisan",
    "action.metode": "Data & metode",

    "ringkasan.heading": "Ringkasan rekonsiliasi",
    "ringkasan.loading": "Memuat data…",
    "ringkasan.desc": "{wilayah} · data OSM per {tanggal}",
    "ringkasan.perKelas": "Per jenis aset",
    "ringkasan.tableCaption": "Jumlah per jenis aset dan status",
    "ringkasan.tableJenis": "Jenis",
    "ringkasan.dataset": "Dataset",
    "ringkasan.barLabel": "Proporsi status: {rincian}",
    "ringkasan.ofTotal": "{pct} dari total",
    "ringkasan.openList": "Lihat daftar {status}",

    "meta.wilayah": "Wilayah",
    "meta.aset": "Aset GIS (OSM)",
    "meta.segmen": "Segmen jalur",
    "meta.deteksi": "Deteksi (simulasi)",
    "meta.radius": "Radius cocok",
    "meta.snapshot": "Data OSM per",
    "meta.diproses": "Diproses",

    "daftar.heading": "Daftar temuan",
    "daftar.desc": "{n} temuan · pilih untuk melihat di peta",
    "daftar.filterLabel": "Saring menurut status",
    "daftar.filter.perlu": "Perlu dicek",
    "daftar.filter.baru": "Baru",
    "daftar.filter.hilang": "Hilang",
    "daftar.filter.atribut_beda": "Atribut",
    "daftar.listLabel": "Daftar temuan rekonsiliasi",
    "daftar.search": "Cari ID aset atau deteksi",
    "daftar.more": "Tampilkan {n} lagi",
    "daftar.empty": "Tidak ada temuan dengan status ini.",

    "lapisan.heading": "Lapisan",

    "metode.heading": "Data & metode",
    "metode.simTitle": "Deteksi AI adalah simulasi",
    "metode.simBody": "Belum ada citra atau foto survei berlabel yang publik untuk wilayah ini. Titik deteksi dibuat dari data OSM dengan aturan dan seed acak yang tetap, untuk memperagakan alur kerja. Status di peta <b>bukan</b> kondisi lapangan sebenarnya.",
    "metode.sumber": "Sumber data",
    "metode.sumberAset": "<b>Aset GIS dan jaringan:</b> menara transmisi (<code>power=tower</code>), tiang (<code>power=pole</code>), trafo, gardu, dan jalur SUTT/SUTET dari <a href=\"https://www.openstreetmap.org/copyright\" target=\"_blank\" rel=\"noopener\">OpenStreetMap</a> untuk wilayah administratif D.I. Yogyakarta, diambil lewat Overpass API dan diperbarui otomatis setiap minggu.",
    "metode.sumberFokus": "Jaringan distribusi PLN (tiang dan trafo) di DIY hampir belum dipetakan di OSM, jadi demo ini berfokus pada jaringan <b>transmisi</b>. Begitu tiang dan trafo dipetakan di OSM, data itu ikut diproses.",
    "metode.sumberDeteksi": "<b>Deteksi lapangan:</b> simulasi. Sekitar 95% aset OSM terdeteksi dengan pergeseran posisi acak ±1–2 m, sebagian kecil sengaja tidak terdeteksi, sebagian kecil materialnya dibaca berbeda, dan menara baru disisipkan di sepanjang jalur SUTT/SUTET pada titik yang berjarak ≥ 150 m dari menara yang ada.",
    "metode.aturan": "Aturan rekonsiliasi",
    "metode.aturanCocok": "<b>Cocok</b>: deteksi dan aset GIS sejenis berjarak ≤ {radius} m.",
    "metode.aturanAtribut": "<b>Atribut berbeda</b>: posisinya cocok, tetapi materialnya berbeda.",
    "metode.aturanBaru": "<b>Baru</b>: deteksi tanpa aset GIS di dekatnya.",
    "metode.aturanHilang": "<b>Tidak terlihat di foto</b>: aset GIS tanpa deteksi di dekatnya.",
    "metode.aturanPasangan": "Pasangan dipilih dari jarak terdekat, satu-satu. Backend Laravel memakai logika yang sama dengan PostGIS <code>ST_DWithin</code>.",
    "metode.unduh": "Unduh data",
    "metode.unduhRekon": "Hasil rekonsiliasi (GeoJSON)",
    "metode.unduhAset": "Aset GIS dari OSM (GeoJSON)",
    "metode.unduhJalur": "Jalur listrik dari OSM (GeoJSON)",
    "metode.unduhDeteksi": "Deteksi simulasi (GeoJSON)",
    "metode.unduhRingkasan": "Ringkasan (JSON)",
    "metode.atribusi": "Data jaringan © kontributor OpenStreetMap, lisensi <a href=\"https://opendatacommons.org/licenses/odbl/\" target=\"_blank\" rel=\"noopener\">ODbL 1.0</a>.",
    "metode.kode": "Kode sumber di GitHub",

    "detail.heading": "Detail temuan",
    "detail.empty": "Pilih titik di peta atau di daftar.",
    "detail.approve": "Setujui",
    "detail.reject": "Tolak",
    "detail.readonly": "Demo publik hanya bisa dibaca. Review butuh backend Laravel (lihat README).",
    "detail.jenis": "Jenis aset",
    "detail.assetId": "ID aset GIS",
    "detail.assetNone": "Belum ada di GIS",
    "detail.detId": "ID deteksi",
    "detail.detNone": "Tidak terdeteksi",
    "detail.confidence": "Keyakinan model",
    "detail.jarak": "Selisih posisi",
    "detail.materialGis": "Material (GIS)",
    "detail.materialFoto": "Material (foto)",
    "detail.materialNone": "Tidak tercatat",
    "detail.foto": "Foto",
    "detail.koordinat": "Koordinat",
    "detail.simulated": "Deteksi untuk titik ini adalah simulasi.",
    "detail.osm": "Lihat aset di OpenStreetMap",
    "detail.next.baru": "Usulan: tambahkan aset ke Utility Network setelah dicek petugas.",
    "detail.next.hilang": "Usulan: kirim tim survei untuk memastikan aset masih ada.",
    "detail.next.atribut_beda": "Usulan: perbarui atribut material di GIS setelah dicek.",
    "detail.next.cocok": "Tidak perlu tindakan.",

    "item.baru": "{status} · keyakinan {pct}",
    "item.atribut": "Material GIS {gis}, foto {foto}",
    "item.cocok": "{status} · selisih {m} m",

    "about.heading": "Tentang proyek ini",
    "about.p1": "Prototipe <b>rekonsiliasi aset jaringan listrik</b> dengan GeoAI. Hasil deteksi menara, tiang, dan trafo dari citra atau foto survei dibandingkan dengan data GIS jaringan untuk menemukan aset yang belum terdata, hilang, atau atributnya salah.",
    "about.p2": "Di demo publik ini data GIS berasal dari OpenStreetMap, dan <b>deteksi AI masih simulasi</b>. Pipeline deteksi untuk foto sungguhan dan backend Laravel + PostGIS ada di repositori.",
    "about.p3": "Bukan produk resmi Esri atau PLN. Dibangun dengan ArcGIS Maps SDK for JavaScript dan Calcite Design System.",
    "about.close": "Tutup",

    "error.title": "Data belum tersedia",
    "error.body": "Jalankan pipeline data (python pipeline/run_all.py) atau tunggu GitHub Actions selesai.",

    "status.cocok": "Cocok",
    "status.baru": "Baru, belum di GIS",
    "status.hilang": "Tidak terlihat di foto",
    "status.atribut_beda": "Atribut berbeda",
    "statusShort.cocok": "Cocok",
    "statusShort.baru": "Baru",
    "statusShort.hilang": "Hilang",
    "statusShort.atribut_beda": "Atribut",

    "kelas.tiang": "Tiang",
    "kelas.menara": "Menara",
    "kelas.trafo": "Trafo",
    "kelas.gardu": "Gardu",
    "kelasN.tiang": "{n} tiang",
    "kelasN.menara": "{n} menara",
    "kelasN.trafo": "{n} trafo",
    "kelasN.gardu": "{n} gardu",
    "material.concrete": "Beton",
    "material.steel": "Besi/baja",
    "material.wood": "Kayu",

    "layer.rekon": "Hasil rekonsiliasi",
    "layer.rekonLegend": "Status rekonsiliasi",
    "layer.lines": "Jalur listrik (OSM)",
    "layer.gis": "Aset GIS (OSM)",
    "layer.gisLegend": "Aset dari OSM",
    "layer.detections": "Deteksi AI (simulasi)",
    "layer.detectionsLegend": "Titik deteksi simulasi",
    "layer.boundary": "Batas D.I. Yogyakarta",
    "line.line": "SUTT/SUTET (transmisi)",
    "line.minor_line": "Jaringan distribusi",
    "line.cable": "Kabel",
    "line.other": "Lainnya",
    "popup.id": "ID",
    "popup.name": "Nama",
    "popup.voltage": "Tegangan (V)",
    "popup.operator": "Operator",
    "popup.material": "Material",
    "popup.ref": "Ref",
    "popup.kelas": "Jenis",
    "popup.confidence": "Keyakinan",
    "popup.foto": "Foto",
    "popup.detTitle": "Deteksi {id} (simulasi)",
    "map.legend": "Legenda",
    "region.D.I. Yogyakarta": "D.I. Yogyakarta",
  },

  en: {
    "meta.title": "GeoAI Asset Reconciliation · Yogyakarta",
    "meta.description": "Power transmission asset reconciliation for the Special Region of Yogyakarta: OpenStreetMap data compared with simulated AI detections, built with ArcGIS Maps SDK for JavaScript and Calcite Design System.",

    "nav.heading": "GeoAI Asset Reconciliation",
    "nav.headingShort": "Reconciliation",
    "nav.description": "Yogyakarta · OSM transmission network vs AI detections",
    "nav.sim": "AI detection: simulated",
    "nav.simShort": "Simulated",
    "nav.about": "About the data",

    "action.ringkasan": "Summary",
    "action.daftar": "Findings",
    "action.lapisan": "Layers",
    "action.metode": "Data & method",

    "ringkasan.heading": "Reconciliation summary",
    "ringkasan.loading": "Loading data…",
    "ringkasan.desc": "{wilayah} · OSM data as of {tanggal}",
    "ringkasan.perKelas": "By asset type",
    "ringkasan.tableCaption": "Count by asset type and status",
    "ringkasan.tableJenis": "Type",
    "ringkasan.dataset": "Dataset",
    "ringkasan.barLabel": "Status breakdown: {rincian}",
    "ringkasan.ofTotal": "{pct} of total",
    "ringkasan.openList": "Show {status} findings",

    "meta.wilayah": "Region",
    "meta.aset": "GIS assets (OSM)",
    "meta.segmen": "Line segments",
    "meta.deteksi": "Detections (simulated)",
    "meta.radius": "Match radius",
    "meta.snapshot": "OSM data as of",
    "meta.diproses": "Processed",

    "daftar.heading": "Findings",
    "daftar.desc": "{n} findings · select one to see it on the map",
    "daftar.filterLabel": "Filter by status",
    "daftar.filter.perlu": "To check",
    "daftar.filter.baru": "New",
    "daftar.filter.hilang": "Missing",
    "daftar.filter.atribut_beda": "Attribute",
    "daftar.listLabel": "Reconciliation findings",
    "daftar.search": "Search asset or detection ID",
    "daftar.more": "Show {n} more",
    "daftar.empty": "No findings with this status.",

    "lapisan.heading": "Layers",

    "metode.heading": "Data & method",
    "metode.simTitle": "AI detections are simulated",
    "metode.simBody": "No labeled imagery or survey photos are publicly available for this region yet. Detection points are generated from OSM data with fixed rules and a fixed random seed to demonstrate the workflow. The statuses on the map do <b>not</b> reflect real field conditions.",
    "metode.sumber": "Data sources",
    "metode.sumberAset": "<b>GIS assets and network:</b> transmission towers (<code>power=tower</code>), poles (<code>power=pole</code>), transformers, substations, and high-voltage lines from <a href=\"https://www.openstreetmap.org/copyright\" target=\"_blank\" rel=\"noopener\">OpenStreetMap</a> for the Special Region of Yogyakarta, fetched through the Overpass API and refreshed every week.",
    "metode.sumberFokus": "The PLN distribution network (poles and transformers) in the region is barely mapped in OSM, so this demo focuses on the <b>transmission</b> network. Poles and transformers are processed as soon as they are mapped in OSM.",
    "metode.sumberDeteksi": "<b>Field detections:</b> simulated. About 95% of OSM assets are detected with a random position offset of ±1–2 m, a small share is left undetected on purpose, a small share has its material read differently, and new towers are inserted along high-voltage lines at points ≥ 150 m from existing towers.",
    "metode.aturan": "Reconciliation rules",
    "metode.aturanCocok": "<b>Match</b>: a detection and a GIS asset of the same type are ≤ {radius} m apart.",
    "metode.aturanAtribut": "<b>Attribute mismatch</b>: the positions match but the materials differ.",
    "metode.aturanBaru": "<b>New</b>: a detection with no GIS asset nearby.",
    "metode.aturanHilang": "<b>Not seen in photos</b>: a GIS asset with no detection nearby.",
    "metode.aturanPasangan": "Pairs are chosen by nearest distance, one to one. The Laravel backend applies the same logic with PostGIS <code>ST_DWithin</code>.",
    "metode.unduh": "Download data",
    "metode.unduhRekon": "Reconciliation results (GeoJSON)",
    "metode.unduhAset": "GIS assets from OSM (GeoJSON)",
    "metode.unduhJalur": "Power lines from OSM (GeoJSON)",
    "metode.unduhDeteksi": "Simulated detections (GeoJSON)",
    "metode.unduhRingkasan": "Summary (JSON)",
    "metode.atribusi": "Network data © OpenStreetMap contributors, licensed under <a href=\"https://opendatacommons.org/licenses/odbl/\" target=\"_blank\" rel=\"noopener\">ODbL 1.0</a>.",
    "metode.kode": "Source code on GitHub",

    "detail.heading": "Finding details",
    "detail.empty": "Select a point on the map or in the list.",
    "detail.approve": "Approve",
    "detail.reject": "Reject",
    "detail.readonly": "The public demo is read-only. Reviews need the Laravel backend (see the README).",
    "detail.jenis": "Asset type",
    "detail.assetId": "GIS asset ID",
    "detail.assetNone": "Not in GIS yet",
    "detail.detId": "Detection ID",
    "detail.detNone": "Not detected",
    "detail.confidence": "Model confidence",
    "detail.jarak": "Position offset",
    "detail.materialGis": "Material (GIS)",
    "detail.materialFoto": "Material (photo)",
    "detail.materialNone": "Not recorded",
    "detail.foto": "Photo",
    "detail.koordinat": "Coordinates",
    "detail.simulated": "The detection for this point is simulated.",
    "detail.osm": "View asset on OpenStreetMap",
    "detail.next.baru": "Suggested: add the asset to the Utility Network after a field check.",
    "detail.next.hilang": "Suggested: send a survey team to confirm the asset still exists.",
    "detail.next.atribut_beda": "Suggested: update the material attribute in GIS after a check.",
    "detail.next.cocok": "No action needed.",

    "item.baru": "{status} · {pct} confidence",
    "item.atribut": "GIS material {gis}, photo {foto}",
    "item.cocok": "{status} · {m} m offset",

    "about.heading": "About this project",
    "about.p1": "A prototype for <b>power network asset reconciliation</b> with GeoAI. Towers, poles, and transformers detected in imagery or survey photos are compared with GIS network data to find assets that are unrecorded, missing, or have wrong attributes.",
    "about.p2": "In this public demo the GIS data comes from OpenStreetMap and the <b>AI detections are simulated</b>. The detection pipeline for real photos and the Laravel + PostGIS backend are in the repository.",
    "about.p3": "Not an official Esri or PLN product. Built with ArcGIS Maps SDK for JavaScript and Calcite Design System.",
    "about.close": "Close",

    "error.title": "Data not available yet",
    "error.body": "Run the data pipeline (python pipeline/run_all.py) or wait for GitHub Actions to finish.",

    "status.cocok": "Match",
    "status.baru": "New, not in GIS",
    "status.hilang": "Not seen in photos",
    "status.atribut_beda": "Attribute mismatch",
    "statusShort.cocok": "Match",
    "statusShort.baru": "New",
    "statusShort.hilang": "Missing",
    "statusShort.atribut_beda": "Attribute",

    "kelas.tiang": "Pole",
    "kelas.menara": "Tower",
    "kelas.trafo": "Transformer",
    "kelas.gardu": "Substation",
    "kelasN.tiang": "{n} poles",
    "kelasN.menara": "{n} towers",
    "kelasN.trafo": "{n} transformers",
    "kelasN.gardu": "{n} substations",
    "material.concrete": "Concrete",
    "material.steel": "Steel",
    "material.wood": "Wood",

    "layer.rekon": "Reconciliation results",
    "layer.rekonLegend": "Reconciliation status",
    "layer.lines": "Power lines (OSM)",
    "layer.gis": "GIS assets (OSM)",
    "layer.gisLegend": "Assets from OSM",
    "layer.detections": "AI detections (simulated)",
    "layer.detectionsLegend": "Simulated detection points",
    "layer.boundary": "Yogyakarta boundary",
    "line.line": "High-voltage (transmission)",
    "line.minor_line": "Distribution network",
    "line.cable": "Cable",
    "line.other": "Other",
    "popup.id": "ID",
    "popup.name": "Name",
    "popup.voltage": "Voltage (V)",
    "popup.operator": "Operator",
    "popup.material": "Material",
    "popup.ref": "Ref",
    "popup.kelas": "Type",
    "popup.confidence": "Confidence",
    "popup.foto": "Photo",
    "popup.detTitle": "Detection {id} (simulated)",
    "map.legend": "Legend",
    "region.D.I. Yogyakarta": "Special Region of Yogyakarta",
  },
};

export const LANGS = ["id", "en"];
const LOCALE = { id: "id-ID", en: "en-GB" };
const STORAGE_KEY = "rekon-lang";

let current = "en";
const listeners = new Set();

export function initialLang() {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (LANGS.includes(fromUrl)) return fromUrl;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* penyimpanan bisa diblokir (mode privat, iframe) */ }
  return "en";
}

export const lang = () => current;
export const locale = () => LOCALE[current];

// Placeholder yang tidak ada di vars dibiarkan apa adanya, supaya {field} di popup ArcGIS tetap utuh.
export function t(key, vars) {
  const s = STRINGS[current][key] ?? STRINGS.en[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
}

export function onLangChange(fn) {
  listeners.add(fn);
}

export function setLang(next) {
  if (!LANGS.includes(next)) return;
  current = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* lihat initialLang */ }
  listeners.forEach((fn) => fn(next));
}

// Nilai yang baru diketahui setelah data dimuat, misalnya radius dari summary.json.
export const domVars = { radius: 5 };

// data-i18n="kunci" mengisi teks, data-i18n-html="kunci" mengisi markup dari kamus di atas,
// data-i18n-attr="atribut:kunci;atribut:kunci" mengisi atribut.
export function translateDom(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n, domVars)));
  root.querySelectorAll("[data-i18n-html]").forEach((n) => (n.innerHTML = t(n.dataset.i18nHtml, domVars)));
  root.querySelectorAll("[data-i18n-attr]").forEach((n) => {
    for (const pair of n.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":");
      n.setAttribute(attr.trim(), t(key.trim()));
    }
  });
}
