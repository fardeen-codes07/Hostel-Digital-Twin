# Hostel Twin

A local, browser based explorer for the seven provided photogrammetry reconstructions. The viewer is built with React, TypeScript, Vite, Three.js, React Three Fiber, Drei and Zustand. It does not call a backend or third party data service.

## Run

```powershell
cd web_viewer
npm.cmd install
npm.cmd run dev
```

Create a production build with `npm.cmd run build`; serve `dist/` from a static host (the app has no client-side routes). The seven selected Meshopt GLBs total 430,871,480 bytes; individual files are below GitHub's 100 MB limit, but the full set still has significant hosting and bandwidth cost. Enable long-lived caching for versioned asset releases and confirm host limits before deployment. No deployment or upload has been performed.

## Spaces and source assets

`src/config/spaces.ts` contains floor assignments, source metadata, bounds, geometry counts and optimized model paths. `public/models/meshopt/` contains the seven supplied textured surfaces. `public/models/rgb-surface/` contains seven same-geometry meshes colored from the nearest original COLMAP dense-point RGB sample. `public/models/point-clouds/` contains the original colored points. The toolbar cycles through all three views. RGB surface color is approximate where the source points are distant; point clouds have gaps but remain explorable in Walk and Free-fly modes. Neither mode invents or paints colors. The unoptimized comparison copies are kept under ignored `test-artifacts/` and are not included in production output. Authoritative reconstruction files remain unchanged. Model assets are excluded from Git by `.gitignore`.

## Navigation and calibration

The brief establishes that the lift, floor 8 corridor and room are related and gives examples for floors 6 and 15, but the repository has no measured doorway coordinates or confirmed graph edges. The default navigation graph is therefore empty and route requests explain why. Do not add a physical edge until a user confirms the connection. Space transforms can be edited in Calibration mode and are saved in this browser's local storage. Use Export to save a JSON copy; Import accepts JSON with per-space position, rotation and scale. These values are estimates until physically checked. Walk and Free-fly movement are intentionally unrestricted and can leave the captured geometry. Entry position and inward camera aim are estimated from each model's Y-up bounds; the partial scans do not define a measured interior or floor plane.

## Features and limitations

- Seven selectable reconstructions, supplied textured surface, nearest-source-RGB mesh and original COLMAP RGB point-cloud views, orbit, top-down view, unrestricted Walk and Free-fly keyboard movement, pointer-lock or drag mouse-look and touch controls. Entry into exploration eases toward the estimated start; manual input can interrupt the transition. The supplied atlases and some RGB transfers remain incomplete; see `TEST_REPORT.md` for per-space distance and visual findings.
- Debug axes/grid/bounds and source geometry metrics.
- Per-space transform calibration with local persistence and JSON import/export.
- Space directory, location details and a model-local minimap with walk position, POI markers, route lines, zoom, pan and recenter. The position is labeled uncalibrated.
- Space-level A* routing over user-confirmed measured links and within-space least-cost routing over calibrated POIs and measured walking links. Both graphs start empty.
- Editable local POIs, including category, description, visibility, position and calibration status.
- Viewer settings for render pixel ratio, scene lighting, walking speed, mouse look sensitivity, pointer lock, debug metrics and minimap visibility; preferences persist in local storage. The debug view reports measured FPS, draw calls, rendered triangles, geometry count and texture count, plus loader elapsed time when a fresh transfer is measured.
- Lift inspection with a clearly labeled floor preview; the actual lift exits remain uncalibrated. The Lift's source texture is very dark; the viewer applies a mild display-only correction, which improves average brightness but does not remove the source limitation.
- Dollhouse/overview lists captured spaces in floor-separated tiers with zoom, fit and space selection. It is a relationship view, not a physical scale model, and does not align independent source coordinate frames.
- No surveyed walkable mesh, physical inter-space geometry, exact scale/floor elevation, or physically calibrated lift transition is available. Camera entry is an estimated view into partial scans, not proof that complete room interiors or four walls were reconstructed.

## Asset preparation

Keep source models unchanged. Meshopt was applied to seven surface, seven point-cloud and seven nearest-source-RGB surface copies. The RGB surface pipeline transfers nearest source point colors onto the existing textured PLY geometry without painting, and reports per-vertex distance percentiles. The Blender-exported Room 626 GLB had no UV attribute, so its app copy was rebuilt from the textured PLY and original atlas. Playwright captures all representations. Blender and OpenMVS tools are not installed here; the source atlases/surface appearance still need a proper texturing rebuild and Blender Material Preview. See `docs/ASSETS.md` and `TEST_REPORT.md` for evidence and limitations.

## Test and troubleshooting

`npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run test:e2e` and `npm.cmd run test:production` are the local checks. The end-to-end command builds the app and launches the browser suite against a local production preview; the production smoke switches through all seven optimized GLBs and tests first-person movement. Use `npm.cmd run dev` for development. If a model is blank, inspect its network request and verify the asset path. A local server is required; opening `index.html` as a `file:` URL will fail asset loading. See `docs/DEPLOYMENT.md`, `TEST_REPORT.md` and `PROGRESS.md` for verified status.

See `docs/DEPENDENCY_LICENSES.md` for generated installed-package license metadata. Check package terms before redistribution; the inventory is not legal review.

## Demo outline

1. Introduce the seven spaces as the user's own photogrammetry results.
2. Compare Room 626's supplied texture, transferred source RGB surface and raw RGB points; show source color and the capture gaps.
3. Switch to corridor and floor 8/15 spaces; show estimated alignment labels.
4. Use top-down and first-person controls, explaining the current bounds are provisional.
5. Open the map and profile, then request a route to show the calibration gate.
6. Demonstrate transform calibration and JSON export.
7. Close by describing the measurements needed to confirm routes and lift stops.

Narration is an outline only; record it in the owner's voice.
