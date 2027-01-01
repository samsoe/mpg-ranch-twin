import { RANCH_BOUNDS } from '../map.js';

export function ranchFrame(bounds = RANCH_BOUNDS) {
  const [west, south, east, north] = bounds;
  const originLon = (west + east) / 2;
  const originLat = (south + north) / 2;
  const metersPerDegLon = 111320 * Math.cos((originLat * Math.PI) / 180);
  const metersPerDegLat = 110540;
  const widthM = (east - west) * metersPerDegLon;
  const depthM = (north - south) * metersPerDegLat;
  return {
    west,
    south,
    east,
    north,
    originLon,
    originLat,
    metersPerDegLon,
    metersPerDegLat,
    widthM,
    depthM,
    minX: -widthM / 2,
    maxX: widthM / 2,
    minZ: -depthM / 2,
    maxZ: depthM / 2,
  };
}

export function lonLatToLocal(lon, lat, frame) {
  return {
    x: (lon - frame.originLon) * frame.metersPerDegLon,
    z: -(lat - frame.originLat) * frame.metersPerDegLat,
  };
}

export function localToLonLat(x, z, frame) {
  return {
    lon: frame.originLon + x / frame.metersPerDegLon,
    lat: frame.originLat - z / frame.metersPerDegLat,
  };
}
