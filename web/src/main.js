import "@esri/calcite-components/main.css";
import "@arcgis/map-components/main.css";
import "./style.css";

import { defineCustomElements } from "@esri/calcite-components/loader";
import "@arcgis/map-components/components/arcgis-map";
import "@arcgis/map-components/components/arcgis-zoom";
import "@arcgis/map-components/components/arcgis-home";
import "@arcgis/map-components/components/arcgis-expand";
import "@arcgis/map-components/components/arcgis-legend";
import "@arcgis/map-components/components/arcgis-scale-bar";

import esriConfig from "@arcgis/core/config.js";
import GeoJSONLayer from "@arcgis/core/layers/GeoJSONLayer.js";

// Aset (ikon, worker, terjemahan) dimuat dari CDN js.arcgis.com (default resmi Esri).
defineCustomElements();

// Kunci API ArcGIS opsional (untuk basemap Esri). Tanpa kunci, peta memakai basemap OSM.
const API_KEY = import.meta.env.VITE_ARCGIS_API_KEY;
if (API_KEY) esriConfig.apiKey = API_KEY;
const REPO_URL = import.meta.env.VITE_REPO_URL || "https://github.com";

const DATA = "./data/";
const STATUS = {
  cocok: { label: "Cocok", color: [53, 172, 70], short: "Cocok", stat: "Cocok" },
  baru: { label: "Baru, belum di GIS", color: [248, 153, 39], short: "Baru", stat: "Baru" },
  hilang: { label: "Tidak terlihat di foto", color: [216, 48, 32], short: "Hilang", stat: "Hilang" },
  atribut_beda: { label: "Atribut berbeda", color: [0, 122, 194], short: "Atribut", stat: "Atribut beda" },
};
const KELAS = { tiang: "Tiang", menara: "Menara", trafo: "Trafo", gardu: "Gardu" };
const MATERIAL = { concrete: "Beton", steel: "Besi/baja", wood: "Kayu" };
const fmt = new Intl.NumberFormat("id-ID");
const PAGE = 150;

const $ = (sel) => document.querySelector(sel);
const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children) if (c != null) n.append(c);
  return n;
};

$("#repo-link").href = REPO_URL;

// ---------- Panel navigasi (pola Calcite: action bar + panel) ----------
const actions = document.querySelectorAll("#action-bar calcite-action");
function openPanel(name) {
  actions.forEach((a) => (a.active = a.dataset.panel === name));
  document.querySelectorAll("[data-panel-id]").forEach((p) => (p.hidden = p.dataset.panelId !== name));
  $("#panel-start").collapsed = false;
}
actions.forEach((a) =>
  a.addEventListener("click", () => {
    const already = a.active && !$("#panel-start").collapsed;
    if (already) $("#panel-start").collapsed = true;
    else openPanel(a.dataset.panel);
  }),
);
if (window.matchMedia("(max-width: 720px)").matches) $("#panel-start").collapsed = true;
$("#about-btn").addEventListener("click", () => ($("#about-dialog").open = true));
$("#about-close").addEventListener("click", () => ($("#about-dialog").open = false));
$("#detail-panel").addEventListener("calcitePanelClose", () => {
  $("#panel-end").collapsed = true;
  $("#detail-panel").closed = false;
  clearHighlight();
});

// ---------- Simbol ----------
const marker = (style, color, size, outline = [255, 255, 255, 1], width = 1) => ({
  type: "simple-marker", style, color, size, outline: { color: outline, width },
});
const rekonRenderer = {
  type: "unique-value",
  field: "status",
  legendOptions: { title: "Status rekonsiliasi" },
  uniqueValueInfos: [
    { value: "cocok", label: STATUS.cocok.label, symbol: marker("circle", [...STATUS.cocok.color, 0.9], 6, [255, 255, 255, 0.9], 0.75) },
    { value: "atribut_beda", label: STATUS.atribut_beda.label, symbol: marker("square", STATUS.atribut_beda.color, 9) },
    { value: "hilang", label: STATUS.hilang.label, symbol: marker("circle", [255, 255, 255, 0.9], 9, STATUS.hilang.color, 2.5) },
    { value: "baru", label: STATUS.baru.label, symbol: marker("diamond", STATUS.baru.color, 11) },
  ],
  orderByClassesEnabled: true,
};

const layers = {
  boundary: new GeoJSONLayer({
    url: DATA + "boundary.geojson", title: "Batas D.I. Yogyakarta", legendEnabled: false,
    renderer: { type: "simple", symbol: { type: "simple-fill", color: [0, 0, 0, 0], outline: { color: [50, 50, 50, 0.8], width: 1.5, style: "dash" } } },
    popupEnabled: false,
  }),
  lines: new GeoJSONLayer({
    url: DATA + "network_lines.geojson", title: "Jalur listrik (OSM)",
    renderer: {
      type: "unique-value", field: "power", defaultLabel: "Lainnya",
      defaultSymbol: { type: "simple-line", color: [21, 54, 99, 0.85], width: 1.25 },
      uniqueValueInfos: [
        { value: "line", label: "SUTT/SUTET (transmisi)", symbol: { type: "simple-line", color: [21, 54, 99, 0.95], width: 2 } },
        { value: "minor_line", label: "Jaringan distribusi", symbol: { type: "simple-line", color: [21, 54, 99, 0.8], width: 1.25 } },
        { value: "cable", label: "Kabel", symbol: { type: "simple-line", color: [21, 54, 99, 0.8], width: 1.25, style: "dash" } },
      ],
    },
    popupTemplate: { title: "{jenis}", content: "ID: {line_id}<br>Nama: {name}<br>Tegangan (V): {voltage}<br>Operator: {operator}" },
  }),
  gis: new GeoJSONLayer({
    url: DATA + "gis_assets.geojson", title: "Aset GIS (OSM)", visible: false, minScale: 150000,
    renderer: { type: "simple", symbol: marker("circle", [70, 70, 70, 0.8], 4, [255, 255, 255, 0.8], 0.5), label: "Aset dari OSM" },
    popupTemplate: { title: "{kelas} {asset_id}", content: "Material: {material}<br>Operator: {operator}<br>Ref: {ref}" },
  }),
  detections: new GeoJSONLayer({
    url: DATA + "detections.geojson", title: "Deteksi AI (simulasi)", visible: false, minScale: 150000,
    renderer: { type: "simple", symbol: marker("x", [120, 60, 200, 0.9], 6, [120, 60, 200, 0.9], 1.5), label: "Titik deteksi simulasi" },
    popupTemplate: { title: "Deteksi {detection_id} (simulasi)", content: "Kelas: {kelas}<br>Keyakinan: {confidence}<br>Foto: {foto}" },
  }),
  rekon: new GeoJSONLayer({
    url: DATA + "reconciliation.geojson", title: "Hasil rekonsiliasi",
    renderer: rekonRenderer, popupEnabled: false, outFields: ["*"],
  }),
};

const LAYER_SWITCHES = [
  ["rekon", "Hasil rekonsiliasi"],
  ["lines", "Jalur listrik (OSM)"],
  ["gis", "Aset GIS (OSM)"],
  ["detections", "Deteksi AI (simulasi)"],
  ["boundary", "Batas kota"],
];
for (const [key, label] of LAYER_SWITCHES) {
  const sw = el("calcite-switch", { checked: layers[key].visible });
  sw.addEventListener("calciteSwitchChange", () => (layers[key].visible = sw.checked));
  $("#layer-switches").append(el("calcite-label", { layout: "inline-space-between" }, label, sw));
}

// ---------- Peta ----------
const mapEl = $("#map");
if (API_KEY) mapEl.basemap = "arcgis/light-gray";
let rekonView = null;
let highlight = null;

function clearHighlight() {
  highlight?.remove();
  highlight = null;
}

mapEl.addEventListener("arcgisViewReadyChange", async () => {
  if (!mapEl.ready) return;
  mapEl.map.addMany([layers.boundary, layers.lines, layers.gis, layers.detections, layers.rekon]);
  rekonView = await mapEl.whenLayerView(layers.rekon);
  try {
    const ext = await layers.boundary.queryExtent();
    if (ext.extent) {
      await mapEl.goTo(ext.extent.expand(1.05), { animate: false });
      const home = document.querySelector("arcgis-home");
      if (home) home.viewpoint = mapEl.viewpoint.clone();
    }
  } catch { /* batas kota opsional */ }
});

mapEl.addEventListener("arcgisViewClick", async (event) => {
  const res = await mapEl.hitTest(event.detail, { include: [layers.rekon] });
  const hit = res.results.find((r) => r.graphic?.layer === layers.rekon);
  if (hit) {
    const id = hit.graphic.attributes.rekon_id;
    const f = byId.get(id);
    if (f) select(f, false);
  }
});

// ---------- Data ----------
let rekonFeatures = [];
const byId = new Map();
let listFilter = "perlu";
let shown = 0;

async function loadJSON(name) {
  const r = await fetch(DATA + name, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.json();
}

function pct(n, total) {
  return total ? `${((n / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "–";
}

function renderSummary(summary) {
  const s = summary.status;
  const total = summary.total;
  $("#stats").replaceChildren(
    ...Object.entries(STATUS).map(([key, info]) =>
      el("button", { class: "stat", type: "button", onclick: () => { setFilter(key === "cocok" ? "perlu" : key); openPanel("daftar"); } },
        el("span", { class: "label" }, el("span", { class: `swatch ${key}` }), info.stat),
        el("span", { class: "value", text: fmt.format(s[key] ?? 0) }),
        el("span", { class: "pct", text: `${pct(s[key] ?? 0, total)} · ${info.label.toLowerCase()}` }),
      ),
    ),
  );
  const bar = el("div", { class: "bar", role: "img", "aria-label": "Proporsi status" },
    ...Object.entries(STATUS).map(([k, info]) => el("span", { style: `width:${pct(s[k] ?? 0, total).replace(",", ".")};background:rgb(${info.color})` })));
  $("#stats").after(bar);

  const table = $("#kelas-table");
  table.replaceChildren(
    el("calcite-table-row", { slot: "table-header" },
      el("calcite-table-header", { heading: "Jenis" }),
      ...Object.values(STATUS).map((i) => el("calcite-table-header", { heading: i.short, alignment: "end" }))),
    ...Object.entries(summary.per_kelas)
      .filter(([, v]) => Object.values(v).some((n) => n > 0))
      .map(([k, v]) => el("calcite-table-row", {},
        el("calcite-table-cell", { text: KELAS[k] ?? k }),
        ...Object.keys(STATUS).map((st) => el("calcite-table-cell", { alignment: "end", text: fmt.format(v[st] ?? 0) })))),
  );

  const dibuat = new Date(summary.dibuat).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
  const snap = summary.osm_snapshot ? new Date(summary.osm_snapshot).toLocaleDateString("id-ID", { dateStyle: "long" }) : "–";
  const aset = Object.entries(summary.jumlah_aset_gis).map(([k, n]) => `${fmt.format(n)} ${(KELAS[k] ?? k).toLowerCase()}`).join(", ");
  const rows = [
    ["Wilayah", summary.wilayah],
    ["Aset GIS (OSM)", aset],
    ["Segmen jalur", fmt.format(summary.jumlah_jaringan)],
    ["Deteksi (simulasi)", fmt.format(summary.jumlah_deteksi)],
    ["Radius cocok", `${summary.radius_m} m`],
    ["Data OSM per", snap],
    ["Diproses", dibuat],
  ];
  $("#meta").replaceChildren(...rows.flatMap(([a, b]) => [el("dt", { text: a }), el("dd", { text: b })]));
  document.querySelectorAll(".radius").forEach((n) => (n.textContent = summary.radius_m));
  const panel = document.querySelector('[data-panel-id="ringkasan"]');
  panel.description = `${summary.wilayah} · data OSM per ${snap}`;
}

function itemLabel(p) {
  return `${KELAS[p.kelas] ?? p.kelas} · ${p.asset_id ?? p.detection_id}`;
}
function itemDesc(p) {
  if (p.status === "baru") return `${STATUS.baru.label} · keyakinan ${Math.round(p.confidence * 100)}%`;
  if (p.status === "hilang") return `${STATUS.hilang.label}`;
  if (p.status === "atribut_beda") return `Material GIS ${MATERIAL[p.material_gis] ?? p.material_gis}, foto ${MATERIAL[p.material_deteksi] ?? p.material_deteksi}`;
  return `${STATUS.cocok.label} · selisih ${p.jarak_m} m`;
}

function filtered() {
  return rekonFeatures.filter((f) => {
    const st = f.properties.status;
    return listFilter === "perlu" ? st !== "cocok" : st === listFilter;
  });
}

function renderList(reset = true) {
  const list = $("#daftar-list");
  const items = filtered();
  if (reset) { list.replaceChildren(); shown = 0; }
  const next = items.slice(shown, shown + PAGE);
  for (const f of next) {
    const p = f.properties;
    list.append(el("calcite-list-item", {
      label: itemLabel(p), description: itemDesc(p), value: p.rekon_id,
      onclick: () => select(f, true),
    }, el("span", { slot: "content-start", class: `swatch ${p.status}`, "aria-hidden": "true" })));
  }
  shown += next.length;
  $("#more-btn").hidden = shown >= items.length;
  $("#more-btn").textContent = `Tampilkan lebih banyak (${fmt.format(items.length - shown)} lagi)`;
  document.querySelector('[data-panel-id="daftar"]').description = `${fmt.format(items.length)} temuan · klik untuk melihat di peta`;
}
$("#more-btn").addEventListener("click", () => renderList(false));

function setFilter(value) {
  listFilter = value;
  const sc = $("#status-filter");
  sc.querySelectorAll("calcite-segmented-control-item").forEach((i) => (i.checked = i.value === value));
  renderList();
}
$("#status-filter").addEventListener("calciteSegmentedControlChange", (e) => setFilter(e.target.value));

function osmLink(osmId) {
  if (!osmId) return null;
  const type = { n: "node", w: "way", r: "relation" }[osmId[0]];
  return `https://www.openstreetmap.org/${type}/${osmId.slice(1)}`;
}

async function select(f, zoom) {
  const p = f.properties;
  clearHighlight();
  if (rekonView) {
    const q = layers.rekon.createQuery();
    q.where = `rekon_id = '${p.rekon_id.replace(/'/g, "''")}'`;
    const { features } = await layers.rekon.queryFeatures(q);
    if (features.length) highlight = rekonView.highlight(features[0]);
  }
  if (zoom) {
    const [lon, lat] = f.geometry.coordinates;
    mapEl.goTo({ center: [lon, lat], zoom: Math.max(mapEl.zoom, 17) });
  }
  const info = STATUS[p.status];
  const rows = [
    ["Jenis aset", KELAS[p.kelas] ?? p.kelas],
    ["ID aset GIS", p.asset_id ?? "— (belum ada di GIS)"],
    ["ID deteksi", p.detection_id ?? "— (tidak terdeteksi)"],
    ["Keyakinan model", p.confidence != null ? `${Math.round(p.confidence * 100)}%` : "–"],
    ["Selisih posisi", p.jarak_m != null ? `${p.jarak_m} m` : "–"],
    ["Material (GIS)", MATERIAL[p.material_gis] ?? p.material_gis ?? "tidak tercatat"],
    ["Material (foto)", MATERIAL[p.material_deteksi] ?? p.material_deteksi ?? "–"],
    ["Foto", p.foto ?? "–"],
    ["Koordinat", f.geometry.coordinates.map((c) => c.toFixed(6)).join(", ")],
  ];
  const next = {
    baru: "Usulan: tambahkan aset ke Utility Network setelah dicek petugas.",
    hilang: "Usulan: kirim tim survei untuk memastikan aset masih ada.",
    atribut_beda: "Usulan: perbarui atribut material di GIS setelah dicek.",
    cocok: "Tidak perlu tindakan.",
  }[p.status];
  const link = osmLink(p.osm_id);
  $("#detail").replaceChildren(...[
    el("calcite-chip", { scale: "s", appearance: "outline-fill", kind: "neutral" },
      el("span", { slot: "image", class: `swatch ${p.status}`, style: "margin:3px" }), info.label),
    el("dl", { class: "detail-grid" }, ...rows.flatMap(([a, b]) => [el("dt", { text: a }), el("dd", { text: b })])),
    el("calcite-notice", { open: true, kind: p.status === "cocok" ? "success" : "info", scale: "s", width: "full" },
      el("div", { slot: "message", text: next })),
    p.simulated ? el("p", { class: "small", text: "Data deteksi untuk titik ini adalah simulasi." }) : null,
    link ? el("calcite-link", { href: link, target: "_blank", "icon-end": "launch", style: "display:inline-block;margin-top:8px" }, "Lihat aset di OpenStreetMap") : null,
  ].filter(Boolean));
  $("#detail-panel").heading = itemLabel(p);
  $("#panel-end").collapsed = false;
  const list = $("#daftar-list");
  list.querySelectorAll("calcite-list-item").forEach((i) => (i.selected = i.value === p.rekon_id));
}

(async function init() {
  try {
    const [summary, rekon] = await Promise.all([loadJSON("summary.json"), loadJSON("reconciliation.geojson")]);
    rekonFeatures = rekon.features;
    const order = { baru: 0, hilang: 1, atribut_beda: 2, cocok: 3 };
    rekonFeatures.sort((a, b) => order[a.properties.status] - order[b.properties.status] || (b.properties.confidence ?? 0) - (a.properties.confidence ?? 0));
    rekonFeatures.forEach((f) => byId.set(f.properties.rekon_id, f));
    renderSummary(summary);
    renderList();
    $("#loader").hidden = true;
    $("#ringkasan").hidden = false;
    $("#detail").replaceChildren(el("p", { class: "detail-empty", text: "Pilih titik di peta atau di daftar." }));
  } catch (err) {
    console.error(err);
    $("#loader").hidden = true;
    const panel = document.querySelector('[data-panel-id="ringkasan"]');
    panel.append(el("calcite-notice", { open: true, kind: "danger", icon: "exclamation-mark-circle", class: "pad" },
      el("div", { slot: "title", text: "Data belum tersedia" }),
      el("div", { slot: "message", text: "Jalankan pipeline data (python pipeline/run_all.py) atau tunggu GitHub Actions selesai." })));
  }
})();

