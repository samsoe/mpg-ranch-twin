# MPG Ranch Mirror World (`mpg-mirror-world`)

A lean, purpose-built **4D Mirror World & Knowledge Web** for **MPG Ranch** (Western Montana, climbing ~885 m from the Bitterroot River to Mount Baldy).

Built from first principles with **~15 clean files and 2 runtime dependencies** (`maplibre-gl` + `h3-js`) — zero global OSINT clutter, zero API keys required to start.

## Quick Start (Runs in 10 Seconds)

```bash
git clone https://github.com/samsoe/mpg-mirror-world.git
cd mpg-mirror-world
npm install
npm run dev
```

Open the local URL printed in your terminal (default `http://127.0.0.1:5173`).

## What's Inside

- **True 3D Terrain Over MPG Ranch:** MapLibre GL JS with 3D elevation relief, 1-click camera presets (*Ranch Overview*, *Bitterroot Floodplain*, *South Draw Restoration*, *Upper Baldy Ridge*, *Upland GCP Grid*), and terrain exaggeration control.
- **Mavic 3M ODM Spectral & Canopy Overlays (`/api/titiler/*`):** Draped XYZ tiles with live switching across `RGB Ortho`, `NDVI`, `NDRE (Red Edge)`, and `CHM (DSM − DTM)` across multi-season, annually-GCP-verified flights (`EPSG:32612 / NAVD88`) plus opacity control.
- **Unified Ranch Knowledge Web (`/api/ranch/*`):**
  - **Trail Camera Network (2019–2026):** Multi-year wildlife detections by species group (`Elk`, `Mule/Whitetail Deer`, `Black Bear`, `Predators`) with interactive year-range filtering.
  - **Zentra ZL6 Weather & Sparse Soil Probes:** Mirrors `samsoe/zentra-bigquery-etl` (`device_sn`, `device_name`, `measurement_type`, `value`, `units`) and explicitly distinguishes physical buried soil moisture probes from weather-only stations where moisture is estimated from slope, aspect, precipitation, and `NDRE`.
  - **GridVeg Botanical & Restoration Plots:** Mirrors `samsoe/mpg_data_warehouse` (`survey_sequence`, native vs. invasive cover, treatment class: `restored`, `control`, `invasive-watch`, `exclosure`).
  - **Emlid Reach RS2 Annual GCPs:** Real upland GCP coordinates from `samsoe/mpg_aerial_survey` (`upland_gcps_100m.csv`) verifying geodetic lock across seasons.
  - **H3 Resolution-9 Unified Grid:** Nested hexagons linking all ranch layers by a single cell ID.
- **Draw-to-Query Research Workbench (`/api/ranch/query`):** Draw a box over *any* slope or draw on the ranch to pull a unified cross-dataset summary (trail-cam counts, Zentra weather/soil stats, GridVeg cover, GCPs, and spectral estimates) and export **CSV** or **JSON** for research papers and land-management plans.

## Connecting Live BigQuery & TiTiler

Copy `.env.example` to `.env` and set your server-side `MPG_BIGQUERY_*` and `MPG_TITILER_*` variables. All credentials stay strictly server-side inside `server/`.

## Plans

- [Explore view plan](docs/plans/explore-view.md)

## Scripts

- `npm run dev` — start local 3D app + private API proxy
- `npm test` — run server & spatial query tests (`node --test`)
- `npm run build` — production Vite bundle

## Naming
- **Mirror World** is this project: the explorable 3D copy of the whole ranch where data layers come together. Use "Mirror World" in docs and UI, and `mirror-world` or `mirror_world` in code and file names.
- A **digital twin** is only a specific working model of one real thing, kept current with that thing's data. Use "twin" only for that.
