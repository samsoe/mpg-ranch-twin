import './styles.css';
import { createRanchMap } from './map.js';
import { createMapFly } from './mapFly.js';
import { createAoiDrawer } from './aoiDraw.js';
import {
  BAND_META,
  exportAoiCsv,
  exportAoiJson,
  formatHoverTooltip,
  formatInt,
  formatNum,
  normalizeTreatment,
  renderAoiQueryInspector,
  renderGcpInspector,
  renderH3Inspector,
  renderPlotInspector,
  renderSpectralPointInspector,
  renderTrailCameraInspector,
  renderWeatherStationInspector,
} from './ui.js';

const FLIGHT_SHORT_LABELS = {
  'mpg-2025-05-snowmelt': '2025-05 Snowmelt',
  'mpg-2024-08-summer': '2024-08 Summer',
  'mpg-2023-06-spring': '2023-06 Spring',
};

const state = {
  flights: [],
  flightId: 'mpg-2025-05-snowmelt',
  product: 'ndre',
  odmVisible: true,
  odmOpacity: 0.74,
  terrainEnabled: true,
  railCollapsed: true,

  layers: {
    'trail-cams': false,
    weather: true,
    plots: true,
    gcps: true,
    h3: false,
  },

  speciesFilter: 'all',
  weatherMetric: 'soilVwc',
  treatmentFilter: 'all',
  h3Metric: 'detections',
  yearRange: [2019, 2026],

  snapshot: null,
  lookup: {
    trailCameras: new Map(),
    weatherStations: new Map(),
    botanicalPlots: new Map(),
    gcps: new Map(),
    h3Cells: new Map(),
  },

  activeSelection: null, // { kind, id } | { kind: 'aoi', bbox, result } | { kind: 'spectral', sample }
  aoiBbox: null,
  aoiResult: null,
  mapLoaded: false,
};

// DOM references
const el = {
  toggleRail: document.getElementById('toggle-rail'),
  knowledgeRail: document.getElementById('knowledge-rail'),
  cameraPresets: document.getElementById('camera-presets'),
  toggleTerrain: document.getElementById('toggle-terrain'),
  btnFly: document.getElementById('btn-fly'),
  flySpeed: document.getElementById('fly-speed'),
  aoiDrawBanner: document.getElementById('aoi-draw-banner'),
  btnCancelAoi: document.getElementById('btn-cancel-aoi'),

  toggleOdm: document.getElementById('toggle-odm'),
  odmControls: document.getElementById('odm-controls'),
  odmBandGroup: document.getElementById('odm-band-group'),
  odmBandCaption: document.getElementById('odm-band-caption'),
  odmLegend: document.getElementById('odm-legend'),
  odmLegendBar: document.getElementById('odm-legend-bar'),
  odmLegendMin: document.getElementById('odm-legend-min'),
  odmLegendMid: document.getElementById('odm-legend-mid'),
  odmLegendMax: document.getElementById('odm-legend-max'),
  odmFlightSelect: document.getElementById('odm-flight-select'),
  odmGeodeticTag: document.getElementById('odm-geodetic-tag'),
  odmOpacitySlider: document.getElementById('odm-opacity-slider'),
  odmOpacityValue: document.getElementById('odm-opacity-value'),

  dataSourceTag: document.getElementById('data-source-tag'),
  toggleTrailCams: document.getElementById('toggle-trail-cams'),
  countTrailCams: document.getElementById('count-trail-cams'),
  speciesFilterGroup: document.getElementById('species-filter-group'),

  toggleWeather: document.getElementById('toggle-weather'),
  countWeather: document.getElementById('count-weather'),
  weatherMetricGroup: document.getElementById('weather-metric-group'),
  soilProbeNote: document.getElementById('soil-probe-note'),
  soilProbeNoteText: document.getElementById('soil-probe-note-text'),

  togglePlots: document.getElementById('toggle-plots'),
  countPlots: document.getElementById('count-plots'),
  treatmentFilterGroup: document.getElementById('treatment-filter-group'),

  toggleGcps: document.getElementById('toggle-gcps'),
  countGcps: document.getElementById('count-gcps'),

  toggleH3: document.getElementById('toggle-h3'),
  countH3: document.getElementById('count-h3'),
  h3MetricGroup: document.getElementById('h3-metric-group'),

  btnDrawAoi: document.getElementById('btn-draw-aoi'),
  btnDrawAoiLabel: document.getElementById('btn-draw-aoi-label'),
  btnClearAoi: document.getElementById('btn-clear-aoi'),

  inspectorDrawer: document.getElementById('inspector-drawer'),
  inspectorKicker: document.getElementById('inspector-kicker'),
  inspectorTitle: document.getElementById('inspector-title'),
  inspectorContent: document.getElementById('inspector-content'),
  btnCloseInspector: document.getElementById('btn-close-inspector'),

  timeWindow: document.getElementById('time-window'),
  yearStartSlider: document.getElementById('year-start-slider'),
  yearEndSlider: document.getElementById('year-end-slider'),
  yearRangeFill: document.getElementById('year-range-fill'),
  yearRangeLabel: document.getElementById('year-range-label'),
  totalDetectionsLabel: document.getElementById('total-detections-label'),
  cursorCoords: document.getElementById('cursor-coords'),
  cursorElev: document.getElementById('cursor-elev'),
  spectralReadout: document.getElementById('spectral-readout'),
};

function getActiveFlightMeta() {
  return state.flights.find((f) => f.id === state.flightId) || {
    id: state.flightId,
    title: FLIGHT_SHORT_LABELS[state.flightId] || state.flightId,
    crs: 'EPSG:32612',
    verticalDatum: 'NAVD88',
  };
}

function showInspector({ kicker, kickerClass = '', title, html }) {
  el.inspectorKicker.textContent = kicker;
  el.inspectorKicker.className = `inspector-kicker mono ${kickerClass}`.trim();
  el.inspectorTitle.textContent = title;
  el.inspectorContent.innerHTML = html;
  el.inspectorDrawer.classList.remove('is-hidden');
  el.inspectorDrawer.setAttribute('aria-hidden', 'false');
}

function hideInspector() {
  el.inspectorDrawer.classList.add('is-hidden');
  el.inspectorDrawer.setAttribute('aria-hidden', 'true');
  state.activeSelection = null;
  mapController.clearSelectionPoint();
}

function resolveFeatureRecord(kind, props) {
  if (!props) return null;
  if (kind === 'trail-camera') return state.lookup.trailCameras.get(props.id) || null;
  if (kind === 'weather-station') return state.lookup.weatherStations.get(props.id) || null;
  if (kind === 'plot') return state.lookup.botanicalPlots.get(props.id) || null;
  if (kind === 'gcp') return state.lookup.gcps.get(props.id) || null;
  if (kind === 'h3') return state.lookup.h3Cells.get(props.h3Index) || null;
  return null;
}

function openFeatureInspector(kind, record, lngLat) {
  if (!record) return;
  if (lngLat) {
    mapController.setSelectionPoint(lngLat.lng, lngLat.lat);
  } else if (Number.isFinite(record.lon) && Number.isFinite(record.lat)) {
    mapController.setSelectionPoint(record.lon, record.lat);
  }

  if (kind === 'trail-camera') {
    state.activeSelection = { kind, id: record.id };
    showInspector(renderTrailCameraInspector(record, state.yearRange));
  } else if (kind === 'weather-station') {
    state.activeSelection = { kind, id: record.device_sn || record.id };
    showInspector(renderWeatherStationInspector(record));
  } else if (kind === 'plot') {
    state.activeSelection = { kind, id: record.id };
    showInspector(renderPlotInspector(record));
  } else if (kind === 'gcp') {
    state.activeSelection = { kind, id: record.id };
    showInspector(renderGcpInspector(record));
  } else if (kind === 'h3') {
    state.activeSelection = { kind, id: record.h3Index };
    showInspector(renderH3Inspector(record));
  }
}

async function sampleOdmAtPoint(lng, lat) {
  if (!state.odmVisible) return;
  mapController.setSelectionPoint(lng, lat);
  el.spectralReadout.textContent = `${state.product.toUpperCase()} · sampling...`;

  try {
    const url = `/api/titiler/point/${encodeURIComponent(state.flightId)}/${encodeURIComponent(state.product)}?lon=${encodeURIComponent(lng.toFixed(6))}&lat=${encodeURIComponent(lat.toFixed(6))}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const sample = await res.json();

    const bandCode = (sample.product || state.product).toUpperCase();
    const valStr =
      sample.product === 'chm'
        ? `${formatNum(sample.chmM, 1)} m`
        : sample.product === 'rgb'
          ? `RGB(${(sample.rgb || []).join(',')})`
          : formatNum(sample.value, 3);

    el.spectralReadout.textContent = `${bandCode} ${valStr} · ${formatInt(sample.elevationM)} m`;
    state.activeSelection = { kind: 'spectral', sample };
    showInspector(renderSpectralPointInspector(sample, getActiveFlightMeta()));
  } catch {
    el.spectralReadout.textContent = `${state.product.toUpperCase()} · sample unavailable`;
  }
}

async function executeAoiQuery(bbox) {
  state.aoiBbox = bbox;
  mapController.setAoiBbox(bbox);
  mapController.clearSelectionPoint();
  el.btnClearAoi.classList.remove('is-hidden');

  showInspector({
    kicker: 'RESEARCH AOI QUERY',
    kickerClass: 'kicker-glacial',
    title: 'Querying MPG Ranch...',
    html: `<div class="loading-pulse mono">Aggregating trail cams, Zentra probes, GridVeg plots &amp; Mavic 3M pixels...</div>`,
  });

  try {
    const [yearStart, yearEnd] = state.yearRange;
    const res = await fetch('/api/ranch/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bbox,
        yearStart,
        yearEnd,
        flightId: state.flightId,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const result = await res.json();
    state.aoiResult = result;
    state.activeSelection = { kind: 'aoi', bbox, result };

    const rendered = renderAoiQueryInspector(result, bbox, state.yearRange, getActiveFlightMeta());
    showInspector(rendered);

    // Bind real CSV / JSON export buttons inside the rendered drawer
    const btnCsv = document.getElementById('btn-export-csv');
    const btnJson = document.getElementById('btn-export-json');
    if (btnCsv) {
      btnCsv.addEventListener('click', () => {
        exportAoiCsv(state.aoiResult, state.aoiBbox, state.yearRange, getActiveFlightMeta());
      });
    }
    if (btnJson) {
      btnJson.addEventListener('click', () => {
        exportAoiJson(state.aoiResult, state.aoiBbox, state.yearRange, getActiveFlightMeta());
      });
    }
  } catch (err) {
    showInspector({
      kicker: 'RESEARCH AOI QUERY',
      kickerClass: 'kicker-terracotta',
      title: 'Query Failed',
      html: `<div class="note-box">Could not query the selected area (${err.message}). Try dragging a box over MPG Ranch.</div>`,
    });
  }
}

// Build GeoJSON layers from snapshot + active filters
function syncMapGeoJson() {
  if (!state.snapshot || !state.mapLoaded) return;

  const { trailCameras = [], weatherStations = [], botanicalPlots = [], gcps = [], h3Cells = [] } = state.snapshot;

  // 1. Trail Cameras (filtered by active species pill)
  let totalFiltered = 0;
  const camFeatures = trailCameras
    .map((cam) => {
      const spBreakdown = cam.filteredSpeciesBreakdown || cam.speciesBreakdown || {};
      const countForFilter =
        state.speciesFilter === 'all'
          ? cam.filteredDetections
          : Number(spBreakdown[state.speciesFilter] || 0);
      totalFiltered += countForFilter;

      const dominantGroup =
        state.speciesFilter === 'all' ? cam.speciesGroup : state.speciesFilter;

      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [cam.lon, cam.lat] },
        properties: {
          id: cam.id,
          name: cam.name,
          filteredDetections: countForFilter,
          dominantGroup,
        },
      };
    })
    .filter((f) => state.speciesFilter === 'all' || f.properties.filteredDetections > 0);

  el.countTrailCams.textContent = String(camFeatures.length);
  el.totalDetectionsLabel.textContent = `${formatInt(totalFiltered)} detections`;
  mapController.setSourceData('trail-cameras', { type: 'FeatureCollection', features: camFeatures });

  // 2. Zentra Weather & Soil Stations
  const probeCount = weatherStations.filter((s) => s.hasSoilProbe).length;
  const proxyCount = weatherStations.length - probeCount;
  el.countWeather.textContent = String(weatherStations.length);
  el.soilProbeNoteText.textContent = `${probeCount}/${weatherStations.length} direct soil probes · ${proxyCount} weather-only proxies`;
  el.soilProbeNote.classList.toggle('is-subtle', state.weatherMetric !== 'soilVwc');

  const weatherFeatures = weatherStations.map((st) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [st.lon, st.lat] },
    properties: {
      id: st.device_sn || st.id,
      device_name: st.device_name,
      hasSoilProbe: Boolean(st.hasSoilProbe),
      tempC: st.tempC,
      soilVwcPct: st.soilVwcPct,
      windMps: st.windMps,
      precipMm24h: st.precipMm24h,
    },
  }));
  mapController.setSourceData('weather-stations', { type: 'FeatureCollection', features: weatherFeatures });

  // 3. GridVeg Plots (filtered by treatment pill)
  const plotFeatures = botanicalPlots
    .filter((p) => state.treatmentFilter === 'all' || normalizeTreatment(p.treatment) === state.treatmentFilter)
    .map((p) => ({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [p.ring] },
      properties: {
        id: p.id,
        survey_ID: p.survey_ID,
        name: p.name,
        treatmentNorm: normalizeTreatment(p.treatment),
      },
    }));
  el.countPlots.textContent = String(plotFeatures.length);
  mapController.setSourceData('botanical-plots', { type: 'FeatureCollection', features: plotFeatures });

  // 4. Emlid Annual GCPs
  const gcpFeatures = gcps.map((g) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [g.lon, g.lat] },
    properties: {
      id: g.id,
      name: g.name,
      elevationM: g.elevationM,
    },
  }));
  el.countGcps.textContent = String(gcpFeatures.length);
  mapController.setSourceData('gcps', { type: 'FeatureCollection', features: gcpFeatures });

  // 5. H3 Res-9 Knowledge Grid
  const h3Features = h3Cells.map((cell) => ({
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [cell.boundary] },
    properties: {
      h3Index: cell.h3Index,
      detections: cell.trailDetections || 0,
      meanNdre: cell.meanNdre ?? 0.25,
      soilVwc: cell.meanSoilVwcPct ?? 12,
    },
  }));
  el.countH3.textContent = h3Cells.length > 0 ? `Res 9 · ${h3Cells.length}` : 'Res 9';
  mapController.setSourceData('h3-cells', { type: 'FeatureCollection', features: h3Features });
}

async function fetchSnapshot() {
  const [yStart, yEnd] = state.yearRange;
  try {
    const res = await fetch(`/api/ranch/snapshot?yearStart=${yStart}&yearEnd=${yEnd}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.snapshot = data;

    state.lookup.trailCameras = new Map((data.trailCameras || []).map((c) => [c.id, c]));
    state.lookup.weatherStations = new Map((data.weatherStations || []).map((s) => [s.device_sn || s.id, s]));
    state.lookup.botanicalPlots = new Map((data.botanicalPlots || []).map((p) => [p.id, p]));
    state.lookup.gcps = new Map((data.gcps || []).map((g) => [g.id, g]));
    state.lookup.h3Cells = new Map((data.h3Cells || []).map((h) => [h.h3Index, h]));

    if (data.meta?.dataMode) {
      el.dataSourceTag.textContent = data.meta.dataMode === 'bigquery' ? 'BigQuery' : 'Live Sync';
    }

    syncMapGeoJson();

    // Refresh open trail-cam or H3 inspector when year range shifts
    if (state.activeSelection?.kind === 'trail-camera') {
      const updated = state.lookup.trailCameras.get(state.activeSelection.id);
      if (updated) showInspector(renderTrailCameraInspector(updated, state.yearRange));
    } else if (state.activeSelection?.kind === 'h3') {
      const updated = state.lookup.h3Cells.get(state.activeSelection.id);
      if (updated) showInspector(renderH3Inspector(updated));
    } else if (state.activeSelection?.kind === 'aoi' && state.aoiBbox) {
      executeAoiQuery(state.aoiBbox);
    }
  } catch (err) {
    console.error('Failed to load MPG Ranch snapshot:', err);
  }
}

async function fetchStacFlights() {
  try {
    const res = await fetch('/api/titiler/stac/items');
    if (!res.ok) return;
    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    if (items.length === 0) return;

    state.flights = items;
    el.odmFlightSelect.innerHTML = items
      .map((f) => {
        const label = FLIGHT_SHORT_LABELS[f.id] || f.title || f.id;
        return `<option value="${f.id}">${label}</option>`;
      })
      .join('');
    el.odmFlightSelect.value = state.flightId;
    updateGeodeticTag();
  } catch (err) {
    console.error('Failed to load STAC flight items:', err);
  }
}

function updateGeodeticTag() {
  const meta = getActiveFlightMeta();
  const crs = meta.crs || 'EPSG:32612';
  const datum = meta.verticalDatum || 'NAVD88';
  el.odmGeodeticTag.textContent = `GCP · ${crs} / ${datum}`;
}

function updateBandUi() {
  const meta = BAND_META[state.product] || BAND_META.ndre;
  el.odmBandCaption.textContent = meta.caption;

  for (const btn of el.odmBandGroup.querySelectorAll('.seg-btn')) {
    const active = btn.dataset.band === state.product;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  if (meta.ticks) {
    el.odmLegend.classList.remove('is-hidden');
    el.odmLegendBar.className = `legend-gradient ${meta.legendClass}`;
    el.odmLegendMin.textContent = meta.ticks[0];
    el.odmLegendMid.textContent = meta.ticks[1];
    el.odmLegendMax.textContent = meta.ticks[2];
  } else {
    el.odmLegend.classList.add('is-hidden');
  }

  el.spectralReadout.textContent = `${meta.code} · click terrain to sample`;
}

function updateYearSliderTrack() {
  const [yStart, yEnd] = state.yearRange;
  const min = 2019;
  const max = 2026;
  const leftPct = ((yStart - min) / (max - min)) * 100;
  const rightPct = ((max - yEnd) / (max - min)) * 100;
  el.yearRangeFill.style.left = `${leftPct}%`;
  el.yearRangeFill.style.right = `${rightPct}%`;
  el.yearRangeLabel.textContent = yStart === yEnd ? String(yStart) : `${yStart}–${yEnd}`;
}

// Initialize MapLibre 3D terrain canvas
let aoiDrawer = null;

const mapController = createRanchMap(
  'map',
  {
    flightId: state.flightId,
    product: state.product,
    odmVisible: state.odmVisible,
    odmOpacity: state.odmOpacity,
    terrainEnabled: state.terrainEnabled,
    h3Metric: state.h3Metric,
  },
  {
    onLoad() {
      state.mapLoaded = true;
      syncMapGeoJson();
      for (const [group, vis] of Object.entries(state.layers)) {
        mapController.setKnowledgeLayerVisibility(group, vis);
      }
    },
    isAoiDrawing() {
      return Boolean(aoiDrawer && aoiDrawer.isActive());
    },
    onCursorMove({ lng, lat, elevationM }) {
      const latDir = lat >= 0 ? 'N' : 'S';
      const lonDir = lng >= 0 ? 'E' : 'W';
      el.cursorCoords.textContent = `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lonDir}`;
      el.cursorElev.textContent = elevationM !== null ? `Elev ${formatInt(elevationM)} m` : 'Elev — m';
    },
    formatHoverHtml(kind, props) {
      const record = resolveFeatureRecord(kind, props);
      return formatHoverTooltip(kind, record, state.weatherMetric);
    },
    onFeatureClick({ kind, properties, lngLat }) {
      const record = resolveFeatureRecord(kind, properties);
      openFeatureInspector(kind, record, lngLat);
    },
    onGroundClick({ lng, lat }) {
      sampleOdmAtPoint(lng, lat);
    },
  }
);

aoiDrawer = createAoiDrawer(mapController.map, {
  onStateChange(active) {
    el.aoiDrawBanner.classList.toggle('is-hidden', !active);
    el.btnDrawAoi.classList.toggle('is-active', active);
    el.btnDrawAoiLabel.textContent = active ? 'Cancel Drawing' : 'Draw Query Area';
  },
  onComplete(bbox) {
    executeAoiQuery(bbox);
  },
});

// Wire UI Controls
el.toggleRail.addEventListener('click', () => {
  state.railCollapsed = !state.railCollapsed;
  el.knowledgeRail.classList.toggle('is-collapsed', state.railCollapsed);
  el.toggleRail.setAttribute('aria-expanded', String(!state.railCollapsed));
});

el.cameraPresets.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-camera]');
  if (!btn) return;
  for (const b of el.cameraPresets.querySelectorAll('.pill-btn')) {
    b.classList.toggle('is-active', b === btn);
  }
  mapController.flyToPreset(btn.dataset.camera);
});

el.toggleTerrain.addEventListener('click', () => {
  state.terrainEnabled = !state.terrainEnabled;
  el.toggleTerrain.classList.toggle('is-active', state.terrainEnabled);
  el.toggleTerrain.setAttribute('aria-pressed', String(state.terrainEnabled));
  mapController.setTerrainEnabled(state.terrainEnabled);
});

const mapFly = createMapFly(mapController.map, mapController.map.getCanvas());

function setFlyEnabled(enabled) {
  const on = mapFly.setEnabled(enabled);
  el.btnFly.classList.toggle('is-active', on);
  el.btnFly.setAttribute('aria-pressed', String(on));
}

el.btnFly.addEventListener('click', () => {
  setFlyEnabled(!mapFly.isEnabled());
});

el.flySpeed.addEventListener('input', () => {
  mapFly.setSpeed(el.flySpeed.value);
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && mapFly.isEnabled()) {
    setFlyEnabled(false);
    return;
  }
  if (event.code === 'KeyF' && !event.repeat) {
    setFlyEnabled(!mapFly.isEnabled());
  }
});

window.__MIRROR_WORLD_MAP__ = {
  map: mapController.map,
  fly: mapFly,
  trees: mapController.treeLayer,
};

// ODM Controls
el.toggleOdm.addEventListener('change', () => {
  state.odmVisible = el.toggleOdm.checked;
  el.odmControls.classList.toggle('is-dimmed', !state.odmVisible);
  mapController.updateOdmOverlay({ visible: state.odmVisible });
});

el.odmBandGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-band]');
  if (!btn || btn.dataset.band === state.product) return;
  state.product = btn.dataset.band;
  updateBandUi();
  mapController.updateOdmOverlay({ product: state.product });
});

el.odmFlightSelect.addEventListener('change', () => {
  state.flightId = el.odmFlightSelect.value;
  updateGeodeticTag();
  mapController.updateOdmOverlay({ flightId: state.flightId });
  if (state.activeSelection?.kind === 'aoi' && state.aoiBbox) {
    executeAoiQuery(state.aoiBbox);
  }
});

el.odmOpacitySlider.addEventListener('input', () => {
  const pct = Number(el.odmOpacitySlider.value);
  state.odmOpacity = pct / 100;
  el.odmOpacityValue.textContent = `${pct}%`;
  mapController.updateOdmOverlay({ opacity: state.odmOpacity });
});

// Knowledge Layer Toggles
function bindLayerSwitch(inputEl, groupKey, subGroupEl = null) {
  inputEl.addEventListener('change', () => {
    const visible = inputEl.checked;
    state.layers[groupKey] = visible;
    mapController.setKnowledgeLayerVisibility(groupKey, visible);
    if (subGroupEl) {
      subGroupEl.classList.toggle('is-dimmed', !visible);
    }
    if (groupKey === 'trail-cams') {
      el.timeWindow.classList.toggle('is-hidden', !visible);
    }
  });
}

bindLayerSwitch(el.toggleTrailCams, 'trail-cams', el.speciesFilterGroup);
bindLayerSwitch(el.toggleWeather, 'weather', el.weatherMetricGroup);
bindLayerSwitch(el.togglePlots, 'plots', el.treatmentFilterGroup);
bindLayerSwitch(el.toggleGcps, 'gcps');
bindLayerSwitch(el.toggleH3, 'h3', el.h3MetricGroup);

// Inline Filter Pills
el.speciesFilterGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-species]');
  if (!btn) return;
  state.speciesFilter = btn.dataset.species;
  for (const b of el.speciesFilterGroup.querySelectorAll('.filter-pill')) {
    b.classList.toggle('is-active', b === btn);
  }
  syncMapGeoJson();
});

el.weatherMetricGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-metric]');
  if (!btn) return;
  state.weatherMetric = btn.dataset.metric;
  for (const b of el.weatherMetricGroup.querySelectorAll('.filter-pill')) {
    b.classList.toggle('is-active', b === btn);
  }
  el.soilProbeNote.classList.toggle('is-subtle', state.weatherMetric !== 'soilVwc');
  mapController.setWeatherMetric(state.weatherMetric);
});

el.treatmentFilterGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-treatment]');
  if (!btn) return;
  state.treatmentFilter = btn.dataset.treatment;
  for (const b of el.treatmentFilterGroup.querySelectorAll('.filter-pill')) {
    b.classList.toggle('is-active', b === btn);
  }
  syncMapGeoJson();
});

el.h3MetricGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-h3metric]');
  if (!btn) return;
  state.h3Metric = btn.dataset.h3metric;
  for (const b of el.h3MetricGroup.querySelectorAll('.filter-pill')) {
    b.classList.toggle('is-active', b === btn);
  }
  mapController.setH3Metric(state.h3Metric);
});

// AOI Workbench Controls
el.btnDrawAoi.addEventListener('click', () => {
  aoiDrawer.toggle();
});

el.btnCancelAoi.addEventListener('click', () => {
  aoiDrawer.cancel();
});

el.btnClearAoi.addEventListener('click', () => {
  state.aoiBbox = null;
  state.aoiResult = null;
  mapController.setAoiBbox(null);
  el.btnClearAoi.classList.add('is-hidden');
  if (state.activeSelection?.kind === 'aoi') {
    hideInspector();
  }
});

el.btnCloseInspector.addEventListener('click', hideInspector);

// Dual-Handle Multi-Year Slider (2019–2026)
let yearDebounceTimer = null;

function handleYearChange(changed) {
  let start = Number(el.yearStartSlider.value);
  let end = Number(el.yearEndSlider.value);
  if (start > end) {
    if (changed === 'start') {
      end = start;
      el.yearEndSlider.value = String(end);
    } else {
      start = end;
      el.yearStartSlider.value = String(start);
    }
  }
  state.yearRange = [start, end];
  updateYearSliderTrack();

  clearTimeout(yearDebounceTimer);
  yearDebounceTimer = setTimeout(() => {
    fetchSnapshot();
  }, 110);
}

el.yearStartSlider.addEventListener('input', () => handleYearChange('start'));
el.yearEndSlider.addEventListener('input', () => handleYearChange('end'));

// Initial boot
updateBandUi();
updateYearSliderTrack();
fetchStacFlights();
fetchSnapshot();
