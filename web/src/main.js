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
import { setLocale } from "@arcgis/core/intl.js";
import GeoJSONLayer from "@arcgis/core/layers/GeoJSONLayer.js";

import { t, lang, locale, setLang, initialLang, onLangChange, translateDom, domVars } from "./i18n.js";

// Aset Calcite (ikon, terjemahan internal) dimuat dari CDN js.arcgis.com, default resmi Esri.
defineCustomElements();

// Kunci API opsional untuk basemap Esri. Tanpa kunci, peta memakai basemap OSM.
const API_KEY = import.meta.env.VITE_ARCGIS_API_KEY;
if (API_KEY) esriConfig.apiKey = API_KEY;
const REPO_URL = import.meta.env.VITE_REPO_URL || "https://github.com/knlathifah/utility-network";

const DATA = "./data/";
const STATUS_COLOR = {
  cocok: [53, 172, 70],
  baru: [248, 153, 39],
  hilang: [216, 48, 32],
  atribut_beda: [0, 122, 194],
};
const STATUS_KEYS = Object.keys(STATUS_COLOR);
const STATUS_ORDER = { baru: 0, hilang: 1, atribut_beda: 2, cocok: 3 };
const PAGE = 150;
const MOBILE = window.matchMedia("(max-width: 720px)");
// Di tablet dua panel samping sekaligus membuat peta terlalu sempit, jadi hanya satu yang dibuka.
const NARROW = window.matchMedia("(max-width: 1100px)");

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

const statusLabel = (s) => t(`status.${s}`);
const regionLabel = (r) => (r ? t(`region.${r}`).replace(/^region\./, "") : "–");
const statusShort = (s) => t(`statusShort.${s}`);
const kelasLabel = (k) => (k ? t(`kelas.${k}`) : "–").replace(/^kelas\./, "");
const materialLabel = (m) => (m ? t(`material.${m}`).replace(/^material\./, "") : null);
const num = (n) => new Intl.NumberFormat(locale()).format(n);
const pctValue = (n, total) => (total ? (n / total) * 100 : 0);
const pct = (n, total) => (total ? `${pctValue(n, total).toLocaleString(locale(), { maximumFractionDigits: 1 })}%` : "–");
const confidence = (c) => `${Math.round(c * 100)}%`;

const shell = {
  start: $("#panel-start"),
  end: $("#panel-end"),
  actionBar: $("#action-bar"),
  detailPanel: $("#detail-panel"),
};
$("#repo-link").href = REPO_URL;

// Navigasi panel: action bar + panel, pola standar Calcite. Di layar sempit panel pindah ke bawah peta.
const actions = shell.actionBar.querySelectorAll("calcite-action");
let activePanel = "ringkasan";

function openPanel(name, { expand = true } = {}) {
  if (name !== "detail") activePanel = name;
  actions.forEach((a) => (a.active = a.dataset.panel === name));
  shell.start.querySelectorAll("[data-panel-id]").forEach((p) => (p.hidden = p.dataset.panelId !== name));
  if (!expand) return;
  shell.start.collapsed = false;
  if (!MOBILE.matches && NARROW.matches) shell.end.collapsed = true;
}

actions.forEach((a) =>
  a.addEventListener("click", () => {
    if (a.active && !shell.start.collapsed) shell.start.collapsed = true;
    else openPanel(a.dataset.panel);
  }),
);

function applyLayout() {
  const mobile = MOBILE.matches;
  shell.start.slot = mobile ? "panel-bottom" : "panel-start";
  shell.start.layout = mobile ? "horizontal" : "vertical";
  shell.actionBar.layout = mobile ? "horizontal" : "vertical";
  shell.actionBar.expandDisabled = mobile;
  $("#status-filter").scale = mobile ? "m" : "s";

  // Di ponsel detail tampil di panel bawah yang sama, supaya peta tidak tertutup dua panel.
  const detailOpen = mobile ? !shell.end.collapsed : shell.detailPanel.dataset.panelId === "detail" && !shell.detailPanel.hidden;
  if (mobile) {
    shell.detailPanel.dataset.panelId = "detail";
    shell.start.append(shell.detailPanel);
    shell.end.collapsed = true;
    openPanel(detailOpen ? "detail" : activePanel, { expand: false });
  } else {
    delete shell.detailPanel.dataset.panelId;
    shell.detailPanel.hidden = false;
    shell.end.append(shell.detailPanel);
    shell.end.collapsed = !detailOpen;
    openPanel(activePanel, { expand: false });
  }
  applyHeaderText();
}

function showDetail() {
  if (MOBILE.matches) return openPanel("detail");
  shell.end.collapsed = false;
  if (NARROW.matches) shell.start.collapsed = true;
}

function closeDetail() {
  selected = null;
  renderDetail();
  clearHighlight();
  $("#daftar-list").querySelectorAll("calcite-list-item[selected]").forEach((i) => (i.selected = false));
  if (MOBILE.matches) openPanel(activePanel);
  else shell.end.collapsed = true;
}

shell.detailPanel.addEventListener("calcitePanelClose", () => {
  shell.detailPanel.closed = false;
  closeDetail();
});

const openAbout = () => ($("#about-dialog").open = true);
$("#about-btn").addEventListener("click", openAbout);
$("#about-link").addEventListener("click", openAbout);
$("#about-close").addEventListener("click", () => ($("#about-dialog").open = false));

// Simbol dan teks lapisan. Teks legenda dan popup dibangun ulang saat bahasa berganti.
const marker = (style, color, size, outline = [255, 255, 255, 1], width = 1) => ({
  type: "simple-marker", style, color, size, outline: { color: outline, width },
});
const NAVY = [21, 54, 99];

// Isi popup dibangun dengan DOM (bukan template string) supaya nilai kode dari data ikut diterjemahkan.
function popupRows(attrs, rows) {
  // Popup dirender di shadow DOM, jadi gaya ditulis inline, bukan lewat style.css.
  const dl = el("dl", { style: "display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:0" });
  for (const [label, field, format] of rows) {
    const raw = attrs[field];
    const value = raw == null || raw === "" ? "–" : String(format ? format(raw) ?? raw : raw);
    dl.append(
      el("dt", { text: t(label), style: "color:var(--calcite-color-text-2)" }),
      el("dd", { text: value, style: "margin:0;overflow-wrap:anywhere" }),
    );
  }
  return dl;
}
const PURPLE = [120, 60, 200, 0.9];

const layers = {
  boundary: new GeoJSONLayer({ url: DATA + "boundary.geojson", legendEnabled: false, popupEnabled: false }),
  lines: new GeoJSONLayer({ url: DATA + "network_lines.geojson" }),
  gis: new GeoJSONLayer({ url: DATA + "gis_assets.geojson", visible: false, minScale: 150000 }),
  detections: new GeoJSONLayer({ url: DATA + "detections.geojson", visible: false, minScale: 150000 }),
  rekon: new GeoJSONLayer({ url: DATA + "reconciliation.geojson", popupEnabled: false, outFields: ["*"] }),
};

function applyLayerText() {
  layers.boundary.title = t("layer.boundary");
  layers.boundary.renderer = {
    type: "simple",
    symbol: { type: "simple-fill", color: [0, 0, 0, 0], outline: { color: [50, 50, 50, 0.8], width: 1.5, style: "dash" } },
  };

  layers.lines.title = t("layer.lines");
  layers.lines.renderer = {
    type: "unique-value", field: "power", defaultLabel: t("line.other"),
    defaultSymbol: { type: "simple-line", color: [...NAVY, 0.85], width: 1.25 },
    uniqueValueInfos: [
      { value: "line", label: t("line.line"), symbol: { type: "simple-line", color: [...NAVY, 0.95], width: 2 } },
      { value: "minor_line", label: t("line.minor_line"), symbol: { type: "simple-line", color: [...NAVY, 0.8], width: 1.25 } },
      { value: "cable", label: t("line.cable"), symbol: { type: "simple-line", color: [...NAVY, 0.8], width: 1.25, style: "dash" } },
    ],
  };
  layers.lines.popupTemplate = {
    title: ({ graphic: g }) => t(`line.${g.attributes.power}`).replace(/^line\./, t("line.other")),
    content: ({ graphic: g }) => popupRows(g.attributes, [
      ["popup.id", "line_id"], ["popup.name", "name"], ["popup.voltage", "voltage"], ["popup.operator", "operator"]]),
  };

  layers.gis.title = t("layer.gis");
  layers.gis.renderer = { type: "simple", symbol: marker("circle", [70, 70, 70, 0.8], 4, [255, 255, 255, 0.8], 0.5), label: t("layer.gisLegend") };
  layers.gis.popupTemplate = {
    title: ({ graphic: g }) => `${kelasLabel(g.attributes.kelas)} ${g.attributes.asset_id}`,
    content: ({ graphic: g }) => popupRows(g.attributes, [
      ["popup.material", "material", materialLabel], ["popup.operator", "operator"], ["popup.ref", "ref"]]),
  };

  layers.detections.title = t("layer.detections");
  layers.detections.renderer = { type: "simple", symbol: marker("x", PURPLE, 6, PURPLE, 1.5), label: t("layer.detectionsLegend") };
  layers.detections.popupTemplate = {
    title: ({ graphic: g }) => t("popup.detTitle", { id: g.attributes.detection_id }),
    content: ({ graphic: g }) => popupRows(g.attributes, [
      ["popup.kelas", "kelas", kelasLabel], ["popup.confidence", "confidence", confidence], ["popup.foto", "foto"]]),
  };

  layers.rekon.title = t("layer.rekon");
  layers.rekon.renderer = {
    type: "unique-value",
    field: "status",
    legendOptions: { title: t("layer.rekonLegend") },
    uniqueValueInfos: [
      { value: "cocok", label: statusLabel("cocok"), symbol: marker("circle", [...STATUS_COLOR.cocok, 0.9], 6, [255, 255, 255, 0.9], 0.75) },
      { value: "atribut_beda", label: statusLabel("atribut_beda"), symbol: marker("square", STATUS_COLOR.atribut_beda, 9) },
      { value: "hilang", label: statusLabel("hilang"), symbol: marker("circle", [255, 255, 255, 0.9], 9, STATUS_COLOR.hilang, 2.5) },
      { value: "baru", label: statusLabel("baru"), symbol: marker("diamond", STATUS_COLOR.baru, 11) },
    ],
    orderByClassesEnabled: true,
  };
}

const LAYER_SWITCHES = ["rekon", "lines", "gis", "detections", "boundary"];
const switchLabels = {};
for (const key of LAYER_SWITCHES) {
  const sw = el("calcite-switch", { checked: layers[key].visible });
  sw.addEventListener("calciteSwitchChange", () => (layers[key].visible = sw.checked));
  switchLabels[key] = el("span");
  $("#layer-switches").append(el("calcite-label", { layout: "inline-space-between" }, switchLabels[key], sw));
}

// Peta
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
    const { extent } = await layers.boundary.queryExtent();
    if (extent) {
      await mapEl.goTo(extent.expand(1.05), { animate: false });
      const home = $("arcgis-home");
      if (home) home.viewpoint = mapEl.viewpoint.clone();
    }
  } catch { /* batas wilayah opsional; peta tetap di posisi awal */ }
});

mapEl.addEventListener("arcgisViewClick", async (event) => {
  const res = await mapEl.hitTest(event.detail, { include: [layers.rekon] });
  const hit = res.results.find((r) => r.graphic?.layer === layers.rekon);
  const f = hit && byId.get(hit.graphic.attributes.rekon_id);
  if (f) select(f, false);
});

// Data
let summary = null;
let rekonFeatures = [];
const byId = new Map();
let listFilter = "perlu";
let shown = 0;
let selected = null;

async function loadJSON(name) {
  const r = await fetch(DATA + name, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.json();
}

function renderSummary() {
  if (!summary) return;
  const s = summary.status;
  const total = summary.total;

  // Kartu "Cocok" bukan tombol: daftar temuan hanya memuat status yang perlu dicek.
  $("#stats").replaceChildren(
    ...STATUS_KEYS.map((key) => {
      const body = [
        el("span", { class: "label" }, el("span", { class: `swatch ${key}`, "aria-hidden": "true" }), statusShort(key)),
        el("span", { class: "value", text: num(s[key] ?? 0) }),
        el("span", { class: "pct", text: t("ringkasan.ofTotal", { pct: pct(s[key] ?? 0, total) }) }),
      ];
      return key === "cocok"
        ? el("div", { class: "stat" }, ...body)
        : el("button", {
          class: "stat stat-link", type: "button",
          "aria-label": `${t("ringkasan.openList", { status: statusLabel(key).toLowerCase() })}: ${num(s[key] ?? 0)}`,
          onclick: () => { setFilter(key); openPanel("daftar"); },
        }, ...body);
    }),
  );

  const bar = $("#status-bar");
  bar.setAttribute("aria-label", t("ringkasan.barLabel", {
    rincian: STATUS_KEYS.map((k) => `${statusShort(k)} ${pct(s[k] ?? 0, total)}`).join(", "),
  }));
  bar.replaceChildren(...STATUS_KEYS.map((k) =>
    el("span", { style: `width:${pctValue(s[k] ?? 0, total)}%;background:rgb(${STATUS_COLOR[k]})` })));

  $("#kelas-table").replaceChildren(
    el("calcite-table-row", { slot: "table-header" },
      el("calcite-table-header", { heading: t("ringkasan.tableJenis") }),
      ...STATUS_KEYS.map((k) => el("calcite-table-header", { heading: statusShort(k), alignment: "end" }))),
    ...Object.entries(summary.per_kelas)
      .filter(([, v]) => Object.values(v).some((n) => n > 0))
      .map(([k, v]) => el("calcite-table-row", {},
        el("calcite-table-cell", { text: kelasLabel(k) }),
        ...STATUS_KEYS.map((st) => el("calcite-table-cell", { alignment: "end", text: num(v[st] ?? 0) })))),
  );

  const dibuat = new Date(summary.dibuat).toLocaleString(locale(), { dateStyle: "long", timeStyle: "short" });
  const snap = summary.osm_snapshot ? new Date(summary.osm_snapshot).toLocaleDateString(locale(), { dateStyle: "long" }) : "–";
  const aset = Object.entries(summary.jumlah_aset_gis)
    .map(([k, n]) => t(`kelasN.${k}`, { n: num(n) }).replace(/^kelasN\./, `${num(n)} `))
    .join(", ");
  const rows = [
    ["meta.wilayah", regionLabel(summary.wilayah)],
    ["meta.aset", aset],
    ["meta.segmen", num(summary.jumlah_jaringan)],
    ["meta.deteksi", num(summary.jumlah_deteksi)],
    ["meta.radius", `${num(summary.radius_m)} m`],
    ["meta.snapshot", snap],
    ["meta.diproses", dibuat],
  ];
  $("#meta").replaceChildren(...rows.flatMap(([a, b]) => [el("dt", { text: t(a) }), el("dd", { text: b })]));
  $('[data-panel-id="ringkasan"]').description = t("ringkasan.desc", { wilayah: regionLabel(summary.wilayah), tanggal: snap });
}

function itemLabel(p) {
  return `${kelasLabel(p.kelas)} · ${p.asset_id ?? p.detection_id}`;
}

function itemDesc(p) {
  if (p.status === "baru") return t("item.baru", { status: statusLabel("baru"), pct: confidence(p.confidence) });
  if (p.status === "hilang") return statusLabel("hilang");
  if (p.status === "atribut_beda") {
    return t("item.atribut", { gis: materialLabel(p.material_gis) ?? "–", foto: materialLabel(p.material_deteksi) ?? "–" });
  }
  return t("item.cocok", { status: statusLabel("cocok"), m: p.jarak_m });
}

function filtered() {
  return rekonFeatures.filter((f) => {
    const st = f.properties.status;
    return listFilter === "perlu" ? st !== "cocok" : st === listFilter;
  });
}

// Saat bahasa berganti atau filter diganti, daftar digambar ulang; append menambah satu halaman.
function renderList({ append = false } = {}) {
  const list = $("#daftar-list");
  const items = filtered();
  const start = append ? shown : 0;
  const end = append ? shown + PAGE : Math.max(shown, PAGE);
  if (!append) list.querySelectorAll("calcite-list-item, .list-empty").forEach((n) => n.remove());
  for (const f of items.slice(start, end)) {
    const p = f.properties;
    list.append(el("calcite-list-item", {
      label: itemLabel(p), description: itemDesc(p), value: p.rekon_id,
      selected: selected?.properties.rekon_id === p.rekon_id,
      onclick: () => select(f, true),
    }, el("span", { slot: "content-start", class: `swatch ${p.status}`, "aria-hidden": "true" })));
  }
  shown = Math.min(end, items.length);
  if (!items.length) list.append(el("p", { class: "list-empty pad small", text: t("daftar.empty") }));

  const more = $("#more-btn");
  more.hidden = shown >= items.length;
  more.textContent = t("daftar.more", { n: num(Math.min(PAGE, items.length - shown)) });
  $('[data-panel-id="daftar"]').description = t("daftar.desc", { n: num(items.length) });
}
$("#more-btn").addEventListener("click", () => renderList({ append: true }));

function setFilter(value) {
  listFilter = value;
  $("#status-filter").querySelectorAll("calcite-segmented-control-item").forEach((i) => (i.checked = i.value === value));
  shown = 0;
  renderList();
}
$("#status-filter").addEventListener("calciteSegmentedControlChange", (e) => setFilter(e.target.value));

function osmLink(osmId) {
  const type = osmId && { n: "node", w: "way", r: "relation" }[osmId[0]];
  return type ? `https://www.openstreetmap.org/${type}/${osmId.slice(1)}` : null;
}

function renderDetail() {
  if (!selected) {
    $("#detail").replaceChildren(el("p", { class: "detail-empty", text: t("detail.empty") }));
    shell.detailPanel.heading = t("detail.heading");
    return;
  }
  const f = selected;
  const p = f.properties;
  const rows = [
    ["detail.jenis", kelasLabel(p.kelas)],
    ["detail.assetId", p.asset_id ?? t("detail.assetNone")],
    ["detail.detId", p.detection_id ?? t("detail.detNone")],
    ["detail.confidence", p.confidence != null ? confidence(p.confidence) : "–"],
    ["detail.jarak", p.jarak_m != null ? `${p.jarak_m} m` : "–"],
    ["detail.materialGis", materialLabel(p.material_gis) ?? t("detail.materialNone")],
    ["detail.materialFoto", materialLabel(p.material_deteksi) ?? "–"],
    ["detail.foto", p.foto ?? "–"],
    ["detail.koordinat", f.geometry.coordinates.map((c) => c.toFixed(6)).join(", ")],
  ];
  const link = osmLink(p.osm_id);
  $("#detail").replaceChildren(...[
    el("calcite-chip", { scale: "s", appearance: "outline-fill", kind: "neutral", label: statusLabel(p.status) },
      el("span", { slot: "image", class: `swatch ${p.status}`, style: "margin:3px", "aria-hidden": "true" }), statusLabel(p.status)),
    el("dl", { class: "detail-grid" }, ...rows.flatMap(([a, b]) => [el("dt", { text: t(a) }), el("dd", { text: b })])),
    el("calcite-notice", { open: true, kind: p.status === "cocok" ? "success" : "info", scale: "s", width: "full" },
      el("div", { slot: "message", text: t(`detail.next.${p.status}`) })),
    p.simulated ? el("p", { class: "small", text: t("detail.simulated") }) : null,
    link ? el("calcite-link", { href: link, target: "_blank", rel: "noopener", "icon-end": "launch", class: "osm-link" }, t("detail.osm")) : null,
  ].filter(Boolean));
  shell.detailPanel.heading = itemLabel(p);
}

async function select(f, zoom) {
  selected = f;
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
    mapEl.goTo({ center: [lon, lat], zoom: Math.max(mapEl.zoom, 17) }).catch(() => {});
  }
  renderDetail();
  showDetail();
  $("#daftar-list").querySelectorAll("calcite-list-item").forEach((i) => (i.selected = i.value === p.rekon_id));
}

// Bahasa
function applyHeaderText() {
  const mobile = MOBILE.matches;
  const logo = $("#nav-logo");
  // Di ponsel header hanya memuat judul, label simulasi, dan pilihan bahasa.
  // Tentang proyek tetap bisa dibuka dari panel Data & metode.
  logo.heading = mobile ? t("nav.headingShort") : t("nav.heading");
  logo.description = mobile ? "" : t("nav.description");
  if (mobile) { logo.icon = undefined; logo.removeAttribute("icon"); } else logo.icon = "utility-network";
  $("#sim-chip").textContent = mobile ? t("nav.simShort") : t("nav.sim");
  $("#sim-chip").label = t("nav.sim");
  $("#about-btn").hidden = mobile;
}

function applyLanguage(code) {
  document.documentElement.lang = code;
  document.title = t("meta.title");
  setLocale(code);
  $("#legend-expand").expandTooltip = t("map.legend");
  document.querySelectorAll(".lang-switch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === code)));
  if (summary) domVars.radius = num(summary.radius_m);
  translateDom();
  applyHeaderText();
  LAYER_SWITCHES.forEach((key) => (switchLabels[key].textContent = t(`layer.${key}`)));
  applyLayerText();
  renderSummary();
  if (rekonFeatures.length) renderList();
  renderDetail();
}

document.querySelectorAll(".lang-switch button").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.lang !== lang()) setLang(b.dataset.lang);
  }),
);
onLangChange(applyLanguage);

MOBILE.addEventListener("change", applyLayout);

(async function init() {
  setLang(initialLang());
  applyLayout();
  if (MOBILE.matches) shell.start.collapsed = true;
  try {
    const [s, rekon] = await Promise.all([loadJSON("summary.json"), loadJSON("reconciliation.geojson")]);
    summary = s;
    rekonFeatures = rekon.features.sort((a, b) =>
      STATUS_ORDER[a.properties.status] - STATUS_ORDER[b.properties.status]
      || (b.properties.confidence ?? 0) - (a.properties.confidence ?? 0));
    rekonFeatures.forEach((f) => byId.set(f.properties.rekon_id, f));
    applyLanguage(lang());
    $("#loader").hidden = true;
    $("#ringkasan").hidden = false;
  } catch (err) {
    console.error(err);
    $("#loader").hidden = true;
    const notice = () => el("calcite-notice", { open: true, kind: "danger", icon: "exclamation-mark-circle", class: "pad" },
      el("div", { slot: "title", "data-i18n": "error.title", text: t("error.title") }),
      el("div", { slot: "message", "data-i18n": "error.body", text: t("error.body") }));
    $('[data-panel-id="ringkasan"]').append(notice());
    $('[data-panel-id="daftar"]').append(notice());
  }
})();
