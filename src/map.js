import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { createTreeLayer, DEFAULT_TREE_COUNT } from './mapTrees.js';

export const RANCH_BOUNDS = [-114.065, 46.674, -113.984, 46.736];
export const TERRARIUM_TILE_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export const CAMERA_PRESETS = {
  'ranch-overview': {
    label: 'Ranch Overview',
    center: [-114.022, 46.705],
    zoom: 12.6,
    pitch: 56,
    bearing: 58,
  },
  'river-floodplain': {
    label: 'River Floodplain',
    center: [-114.053, 46.704],
    zoom: 14.2,
    pitch: 46,
    bearing: 42,
  },
  'south-draw': {
    label: 'South Draw',
    center: [-114.026, 46.691],
    zoom: 14.3,
    pitch: 54,
    bearing: 66,
  },
  'upper-ridge': {
    label: 'Upper Ridge',
    center: [-113.998, 46.716],
    zoom: 14.0,
    pitch: 60,
    bearing: 36,
  },
  'upland-gcps': {
    label: 'Upland GCPs',
    center: [-114.017, 46.711],
    zoom: 13.7,
    pitch: 44,
    bearing: 20,
  },
};

const EMPTY_FC = { type: 'FeatureCollection', features: [] };

const INTERACTIVE_LAYERS = [
  'trail-cams-circle',
  'weather-probe-solid',
  'weather-proxy-ring',
  'gcps-outer',
  'plots-fill',
  'h3-fill',
];

function buildOdmTileUrl(flightId, product) {
  return `/api/titiler/tiles/${encodeURIComponent(flightId)}/${encodeURIComponent(product)}/{z}/{x}/{y}.png`;
}

function getH3FillColorExpression(metric) {
  if (metric === 'ndre') {
    return [
      'interpolate',
      ['linear'],
      ['coalesce', ['get', 'meanNdre'], 0.25],
      0.08, '#cf6a52',
      0.24, '#d99b43',
      0.40, '#6db584',
      0.58, '#2b8a64',
    ];
  }
  if (metric === 'soil') {
    return [
      'interpolate',
      ['linear'],
      ['coalesce', ['get', 'soilVwc'], 14],
      8, '#8d7352',
      16, '#5c9aa6',
      24, '#3fa9c4',
      34, '#247ba0',
    ];
  }
  // Default: Trail camera detections
  return [
    'interpolate',
    ['linear'],
    ['coalesce', ['get', 'detections'], 0],
    0, 'rgba(30, 42, 39, 0.25)',
    15, '#6d8a78',
    60, '#c89b4b',
    180, '#d99b43',
    350, '#cf6a52',
  ];
}

export function createRanchMap(containerId, initialOptions, callbacks = {}) {
  const {
    flightId = 'mpg-2025-05-snowmelt',
    product = 'ndre',
    odmVisible = true,
    odmOpacity = 0.74,
    terrainEnabled = true,
    h3Metric = 'detections',
  } = initialOptions || {};

  const initialCamera = CAMERA_PRESETS['ranch-overview'];

  const style = {
    version: 8,
    sources: {
      'esri-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Esri, Maxar, Earthstar Geographics',
      },
      'terrain-dem': {
        type: 'raster-dem',
        tiles: [TERRARIUM_TILE_URL],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
        attribution: 'AWS Open Data Terrain',
      },
      'odm-raster': {
        type: 'raster',
        tiles: [buildOdmTileUrl(flightId, product)],
        tileSize: 256,
        bounds: RANCH_BOUNDS,
        minzoom: 10,
        maxzoom: 19,
      },
      'h3-cells': { type: 'geojson', data: EMPTY_FC },
      'botanical-plots': { type: 'geojson', data: EMPTY_FC },
      gcps: { type: 'geojson', data: EMPTY_FC },
      'weather-stations': { type: 'geojson', data: EMPTY_FC },
      'trail-cameras': { type: 'geojson', data: EMPTY_FC },
      'aoi-box': { type: 'geojson', data: EMPTY_FC },
      'selection-marker': { type: 'geojson', data: EMPTY_FC },
    },
    terrain: terrainEnabled ? { source: 'terrain-dem', exaggeration: 1.35 } : undefined,
    layers: [
      {
        id: 'esri-imagery-layer',
        type: 'raster',
        source: 'esri-imagery',
        paint: {
          'raster-saturation': -0.08,
          'raster-contrast': 0.05,
        },
      },
      {
        id: 'terrain-hillshade',
        type: 'hillshade',
        source: 'terrain-dem',
        paint: {
          'hillshade-exaggeration': 0.34,
          'hillshade-shadow-color': '#0b100e',
          'hillshade-highlight-color': '#ece8dc',
          'hillshade-accent-color': '#2b3a34',
        },
      },
      {
        id: 'odm-raster-layer',
        type: 'raster',
        source: 'odm-raster',
        layout: {
          visibility: odmVisible ? 'visible' : 'none',
        },
        paint: {
          'raster-opacity': odmOpacity,
          'raster-fade-duration': 180,
        },
      },
      // H3 Knowledge Grid (Res 9)
      {
        id: 'h3-fill',
        type: 'fill',
        source: 'h3-cells',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': getH3FillColorExpression(h3Metric),
          'fill-opacity': 0.36,
        },
      },
      {
        id: 'h3-outline',
        type: 'line',
        source: 'h3-cells',
        layout: { visibility: 'none' },
        paint: {
          'line-color': 'rgba(237, 241, 235, 0.32)',
          'line-width': 0.9,
        },
      },
      // GridVeg Botanical & Restoration Plots
      {
        id: 'plots-fill',
        type: 'fill',
        source: 'botanical-plots',
        paint: {
          'fill-color': [
            'match',
            ['get', 'treatmentNorm'],
            'restored', '#4fb286',
            'control', '#9aa8a0',
            'invasive', '#cf6a52',
            'exclosure', '#d99b43',
            '#4fb286',
          ],
          'fill-opacity': 0.28,
        },
      },
      {
        id: 'plots-outline',
        type: 'line',
        source: 'botanical-plots',
        paint: {
          'line-color': [
            'match',
            ['get', 'treatmentNorm'],
            'restored', '#66cfa0',
            'control', '#c2cec7',
            'invasive', '#e38068',
            'exclosure', '#eab05c',
            '#66cfa0',
          ],
          'line-width': 1.8,
        },
      },
      // AOI Research Query Box
      {
        id: 'aoi-fill',
        type: 'fill',
        source: 'aoi-box',
        paint: {
          'fill-color': '#3fa9c4',
          'fill-opacity': 0.14,
        },
      },
      {
        id: 'aoi-outline',
        type: 'line',
        source: 'aoi-box',
        paint: {
          'line-color': '#5ec3dc',
          'line-width': 2.2,
          'line-dasharray': [4, 2.5],
        },
      },
      // Emlid Annual GCPs (crisp reticle ring + pinpoint center)
      {
        id: 'gcps-outer',
        type: 'circle',
        source: 'gcps',
        paint: {
          'circle-radius': 6,
          'circle-color': 'rgba(14, 19, 18, 0.58)',
          'circle-stroke-color': '#eef2ec',
          'circle-stroke-width': 1.5,
        },
      },
      {
        id: 'gcps-core',
        type: 'circle',
        source: 'gcps',
        paint: {
          'circle-radius': 2,
          'circle-color': '#eef2ec',
        },
      },
      // Zentra Weather & Soil Stations (Direct Soil Probe = solid glowing cyan; Weather-Only Proxy = hollow ring)
      {
        id: 'weather-probe-halo',
        type: 'circle',
        source: 'weather-stations',
        filter: ['==', ['get', 'hasSoilProbe'], true],
        paint: {
          'circle-radius': 13,
          'circle-color': '#3fa9c4',
          'circle-opacity': 0.24,
          'circle-blur': 0.4,
        },
      },
      {
        id: 'weather-probe-solid',
        type: 'circle',
        source: 'weather-stations',
        filter: ['==', ['get', 'hasSoilProbe'], true],
        paint: {
          'circle-radius': 7.5,
          'circle-color': '#3fa9c4',
          'circle-stroke-color': '#0e1312',
          'circle-stroke-width': 2,
        },
      },
      {
        id: 'weather-proxy-ring',
        type: 'circle',
        source: 'weather-stations',
        filter: ['!=', ['get', 'hasSoilProbe'], true],
        paint: {
          'circle-radius': 6.5,
          'circle-color': 'rgba(14, 19, 18, 0.72)',
          'circle-stroke-color': '#95c4d1',
          'circle-stroke-width': 2,
        },
      },
      // Trail Cameras (species-colored markers scaled gently by filteredDetections)
      {
        id: 'trail-cams-circle',
        type: 'circle',
        source: 'trail-cameras',
        layout: {
          visibility: 'none',
        },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'filteredDetections'], 0],
            0, 5.5,
            25, 7.5,
            100, 10,
            280, 13,
          ],
          'circle-color': [
            'match',
            ['get', 'dominantGroup'],
            'elk', '#d99b43',
            'deer', '#c7b869',
            'bear', '#cf6a52',
            'predator', '#8cb9a4',
            '#d99b43',
          ],
          'circle-opacity': [
            'case',
            ['>', ['coalesce', ['get', 'filteredDetections'], 0], 0],
            0.94,
            0.35,
          ],
          'circle-stroke-color': '#0e1312',
          'circle-stroke-width': 1.8,
        },
      },
      // Active Selection Highlight Ring
      {
        id: 'selection-ring',
        type: 'circle',
        source: 'selection-marker',
        paint: {
          'circle-radius': 15,
          'circle-color': 'rgba(237, 241, 235, 0.08)',
          'circle-stroke-color': '#edf1eb',
          'circle-stroke-width': 1.8,
        },
      },
    ],
  };

  const map = new maplibregl.Map({
    container: containerId,
    style,
    center: initialCamera.center,
    zoom: initialCamera.zoom,
    pitch: initialCamera.pitch,
    bearing: initialCamera.bearing,
    maxPitch: 85,
    minZoom: 10.5,
    maxZoom: 22,
    antialias: true,
    attributionControl: false,
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

  const hoverPopup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 12,
    maxWidth: '240px',
  });

  let isStyleReady = false;
  let currentFlightId = flightId;
  let currentProduct = product;
  let currentOdmOpacity = odmOpacity;
  let currentOdmVisible = odmVisible;

  function queryFirstInteractiveFeature(point) {
    const visibleLayers = INTERACTIVE_LAYERS.filter((layerId) => {
      if (!map.getLayer(layerId)) return false;
      const vis = map.getLayoutProperty(layerId, 'visibility');
      return vis !== 'none';
    });
    if (visibleLayers.length === 0) return null;
    const features = map.queryRenderedFeatures(point, { layers: visibleLayers });
    return features && features.length > 0 ? features[0] : null;
  }

  function layerToKind(layerId) {
    if (layerId === 'trail-cams-circle') return 'trail-camera';
    if (layerId === 'weather-probe-solid' || layerId === 'weather-proxy-ring') return 'weather-station';
    if (layerId === 'plots-fill') return 'plot';
    if (layerId === 'gcps-outer') return 'gcp';
    if (layerId === 'h3-fill') return 'h3';
    return null;
  }

  const treeLayer = createTreeLayer(map, {
    count: Number(initialOptions?.treeCount) || DEFAULT_TREE_COUNT,
  });

  map.on('load', () => {
    isStyleReady = true;
    if (!map.getLayer('ranch-trees')) {
      map.addLayer(treeLayer);
    }
    const placeTreesWhenReady = () => {
      const placed = treeLayer.place();
      if (!placed) {
        map.once('idle', placeTreesWhenReady);
      }
    };
    placeTreesWhenReady();
    const refineTrees = () => {
      if (map.getZoom() >= 15 && treeLayer.placedZoom < 15) {
        treeLayer.place(true);
      }
    };
    map.on('zoomend', refineTrees);
    map.on('idle', refineTrees);
    if (typeof callbacks.onLoad === 'function') {
      callbacks.onLoad();
    }
  });

  map.on('mousemove', (event) => {
    if (typeof callbacks.onCursorMove === 'function') {
      const elev = map.queryTerrainElevation ? map.queryTerrainElevation(event.lngLat) : null;
      callbacks.onCursorMove({
        lng: event.lngLat.lng,
        lat: event.lngLat.lat,
        elevationM: Number.isFinite(elev) ? Math.round(elev) : null,
      });
    }

    if (typeof callbacks.isAoiDrawing === 'function' && callbacks.isAoiDrawing()) {
      hoverPopup.remove();
      return;
    }

    const hit = queryFirstInteractiveFeature(event.point);
    if (!hit) {
      map.getCanvas().style.cursor = '';
      hoverPopup.remove();
      return;
    }

    map.getCanvas().style.cursor = 'pointer';
    const kind = layerToKind(hit.layer.id);
    if (typeof callbacks.formatHoverHtml === 'function') {
      const html = callbacks.formatHoverHtml(kind, hit.properties);
      if (html) {
        hoverPopup.setLngLat(event.lngLat).setHTML(html).addTo(map);
      } else {
        hoverPopup.remove();
      }
    }
  });

  map.on('mouseleave', () => {
    hoverPopup.remove();
  });

  map.on('click', (event) => {
    if (typeof callbacks.isAoiDrawing === 'function' && callbacks.isAoiDrawing()) {
      return;
    }
    const hit = queryFirstInteractiveFeature(event.point);
    if (hit) {
      const kind = layerToKind(hit.layer.id);
      if (typeof callbacks.onFeatureClick === 'function') {
        callbacks.onFeatureClick({
          kind,
          properties: hit.properties,
          lngLat: event.lngLat,
          geometry: hit.geometry,
        });
      }
      return;
    }

    if (typeof callbacks.onGroundClick === 'function') {
      callbacks.onGroundClick({
        lng: event.lngLat.lng,
        lat: event.lngLat.lat,
      });
    }
  });

  function setLayerVisibility(layerIds, visible) {
    if (!isStyleReady) return;
    const val = visible ? 'visible' : 'none';
    for (const id of layerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', val);
      }
    }
  }

  return {
    map,
    treeLayer,

    flyToPreset(presetKey) {
      const preset = CAMERA_PRESETS[presetKey];
      if (!preset) return;
      map.flyTo({
        center: preset.center,
        zoom: preset.zoom,
        pitch: preset.pitch,
        bearing: preset.bearing,
        duration: 1200,
        essential: true,
      });
    },

    setTerrainEnabled(enabled) {
      if (!isStyleReady) return;
      if (enabled) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.35 });
        map.easeTo({ pitch: Math.max(map.getPitch(), 48), duration: 600 });
      } else {
        map.setTerrain(null);
        map.easeTo({ pitch: 0, duration: 600 });
      }
    },

    updateOdmOverlay({ flightId: nextFlight, product: nextProduct, visible, opacity }) {
      const tilesChanged =
        (nextFlight && nextFlight !== currentFlightId) ||
        (nextProduct && nextProduct !== currentProduct);

      if (nextFlight) currentFlightId = nextFlight;
      if (nextProduct) currentProduct = nextProduct;
      if (typeof visible === 'boolean') currentOdmVisible = visible;
      if (typeof opacity === 'number') currentOdmOpacity = opacity;

      if (!isStyleReady) return;

      if (tilesChanged) {
        if (map.getLayer('odm-raster-layer')) {
          map.removeLayer('odm-raster-layer');
        }
        if (map.getSource('odm-raster')) {
          map.removeSource('odm-raster');
        }
        map.addSource('odm-raster', {
          type: 'raster',
          tiles: [buildOdmTileUrl(currentFlightId, currentProduct)],
          tileSize: 256,
          bounds: RANCH_BOUNDS,
          minzoom: 10,
          maxzoom: 19,
        });
        map.addLayer(
          {
            id: 'odm-raster-layer',
            type: 'raster',
            source: 'odm-raster',
            layout: {
              visibility: currentOdmVisible ? 'visible' : 'none',
            },
            paint: {
              'raster-opacity': currentOdmOpacity,
              'raster-fade-duration': 160,
            },
          },
          'h3-fill'
        );
      } else if (map.getLayer('odm-raster-layer')) {
        map.setLayoutProperty('odm-raster-layer', 'visibility', currentOdmVisible ? 'visible' : 'none');
        map.setPaintProperty('odm-raster-layer', 'raster-opacity', currentOdmOpacity);
      }
    },

    setSourceData(sourceId, geojson) {
      const src = map.getSource(sourceId);
      if (src && typeof src.setData === 'function') {
        src.setData(geojson || EMPTY_FC);
      }
    },

    setKnowledgeLayerVisibility(group, visible) {
      const mapGroups = {
        'trail-cams': ['trail-cams-circle'],
        weather: ['weather-probe-halo', 'weather-probe-solid', 'weather-proxy-ring'],
        plots: ['plots-fill', 'plots-outline'],
        gcps: ['gcps-outer', 'gcps-core'],
        h3: ['h3-fill', 'h3-outline'],
      };
      setLayerVisibility(mapGroups[group] || [], visible);
    },

    setH3Metric(metric) {
      if (!isStyleReady || !map.getLayer('h3-fill')) return;
      map.setPaintProperty('h3-fill', 'fill-color', getH3FillColorExpression(metric));
    },

    setWeatherMetric(metric) {
      if (!isStyleReady) return;
      const hasSolid = map.getLayer('weather-probe-solid');
      const hasRing = map.getLayer('weather-proxy-ring');
      const hasHalo = map.getLayer('weather-probe-halo');
      if (!hasSolid || !hasRing) return;

      if (metric === 'temp') {
        const tempColor = [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'tempC'], 12],
          7, '#58a6c4',
          11, '#85bfa6',
          14.5, '#d99b43',
        ];
        map.setPaintProperty('weather-probe-solid', 'circle-color', tempColor);
        map.setPaintProperty('weather-proxy-ring', 'circle-stroke-color', tempColor);
        map.setPaintProperty('weather-probe-solid', 'circle-radius', 7.5);
        map.setPaintProperty('weather-proxy-ring', 'circle-radius', 6.5);
        if (hasHalo) map.setPaintProperty('weather-probe-halo', 'circle-opacity', 0.14);
      } else if (metric === 'wind') {
        const windRadius = [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'windMps'], 2.5],
          2, 6,
          5, 9,
          8, 12,
        ];
        map.setPaintProperty('weather-probe-solid', 'circle-color', '#7bc4d6');
        map.setPaintProperty('weather-proxy-ring', 'circle-stroke-color', '#a7d6e2');
        map.setPaintProperty('weather-probe-solid', 'circle-radius', windRadius);
        map.setPaintProperty('weather-proxy-ring', 'circle-radius', windRadius);
        if (hasHalo) map.setPaintProperty('weather-probe-halo', 'circle-opacity', 0.12);
      } else if (metric === 'precip') {
        const precipColor = [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'precipMm24h'], 3],
          2.5, '#6ea5b8',
          4.2, '#3fa9c4',
          6.2, '#247ba0',
        ];
        map.setPaintProperty('weather-probe-solid', 'circle-color', precipColor);
        map.setPaintProperty('weather-proxy-ring', 'circle-stroke-color', precipColor);
        map.setPaintProperty('weather-probe-solid', 'circle-radius', 7.5);
        map.setPaintProperty('weather-proxy-ring', 'circle-radius', 6.5);
        if (hasHalo) map.setPaintProperty('weather-probe-halo', 'circle-opacity', 0.16);
      } else {
        // Default: Soil VWC (unmistakable solid glowing cyan for physical probes vs hollow ring for proxies)
        map.setPaintProperty('weather-probe-solid', 'circle-color', '#3fa9c4');
        map.setPaintProperty('weather-proxy-ring', 'circle-stroke-color', '#95c4d1');
        map.setPaintProperty('weather-probe-solid', 'circle-radius', 7.5);
        map.setPaintProperty('weather-proxy-ring', 'circle-radius', 6.5);
        if (hasHalo) map.setPaintProperty('weather-probe-halo', 'circle-opacity', 0.24);
      }
    },

    setAoiBbox(bbox) {
      if (!bbox || bbox.length !== 4) {
        this.setSourceData('aoi-box', EMPTY_FC);
        return;
      }
      const [w, s, e, n] = bbox;
      this.setSourceData('aoi-box', {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [w, s],
                  [e, s],
                  [e, n],
                  [w, n],
                  [w, s],
                ],
              ],
            },
          },
        ],
      });
    },

    setSelectionPoint(lng, lat) {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        this.setSourceData('selection-marker', EMPTY_FC);
        return;
      }
      this.setSourceData('selection-marker', {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: [lng, lat] },
          },
        ],
      });
    },

    clearSelectionPoint() {
      this.setSourceData('selection-marker', EMPTY_FC);
    },
  };
}
