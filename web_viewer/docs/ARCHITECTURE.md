# Architecture and calibration notes

The app separates spatial source metadata (`src/config/spaces.ts`), cross-space links (`src/config/navigation.ts`), calibrated local POI links (`src/config/localRoutes.ts`), viewer state (`src/lib/store.ts`), the React shell (`src/App.tsx`) and the R3F scene (`src/components/ModelViewport.tsx`). GLBs are loaded on space selection with `useLoader` caching and Three.js's Meshopt decoder. The binary reconstructions remain untouched.

## Geometry and rendering

Each source GLB JSON chunk was read to obtain accessor position bounds and counts, primitive index counts, materials, texture count and image references. No image or mesh payload was decoded for this inventory. The scene uses ambient, hemisphere and directional light. Bounding metadata is advisory; the viewport fits the loaded scene at runtime. Source extents are in source model units, not known metres.

## Space placement

Independent reconstructions do not share a known coordinate frame. Per-space local transforms can be changed in Calibration mode and saved to local storage or exported as JSON. The pose controls do not imply measured floor elevation. The overview lists captured spaces by stated floor while explicitly omitting physical cross-space alignment.

## Navigation

Cross-space navigation is an A* search over user-entered links; the graph starts empty because the brief supplies no measured link geometry. The editor labels links estimated by default and only includes links explicitly marked measured in route search. Within a captured space, least-cost routing uses user-created POIs as vertices and only measured links between calibrated POIs as edges. The resulting route polyline is shown in the 3D viewport and minimap. It is a confirmed waypoint network, not an automatic obstacle-avoiding walkability grid. Manual Walk and Free-fly movement ignores reconstruction surfaces, so routes remain planning overlays and do not enforce safe passage.

The minimap plots camera coordinates in the active model's source coordinate frame during Walk and Free-fly modes, and labels them uncalibrated. It also displays POIs and within-space route polylines and supports zoom, pan, recenter and resizing. No physical position is inferred for orbit mode.

Walk and Free-fly share continuous keyboard movement with normalized diagonal speed, adjustable walk speed, Shift boost, mouse/touch look, and Space/Ctrl vertical flight. They do not build collision BVHs, stop at reconstructed surfaces, or clamp to model bounds; users can pass through scan surfaces and leave the captured region. Entry eye height and inward aim are estimated from model bounds only because the reconstructions are partial and no surveyed room interior or floor plane is supplied.

When an exploration mode is entered or a different model finishes loading, the camera eases for 420 ms toward the estimated start and aim. A movement or look input cancels that ease immediately. The transition is within the active view only; it does not imply physical alignment between spaces.

The lift model is independently viewable. The floor preview changes the selected reconstructed space and warns that lift exits are uncalibrated; it does not assert that a physical lift transition has been measured.

## Calibration file validation

Imported pose JSON is checked for three finite position and rotation values and scale in the range 0.1–10. Navigation links are restricted to known node IDs and finite nonnegative cost. Data is stored in browser local storage; clear it or use the reset controls to discard local edits.

## Performance and hosting

One selected space is requested at a time. Loader caching avoids duplicate requests when a space is revisited. Meshopt is applied to all seven web copies with full texture dimensions retained. Room 626's Blender-generated source GLB omitted UV coordinates; its web copy is reconstructed from the original textured PLY and atlas, then Meshopt-compressed. The combined source GLB-plus-texture footprint is 570,210,806 bytes; current web copies total 430,871,480 bytes (24.4% smaller). The selected optimized GLBs still decode large textures to substantial GPU allocations, so memory use and mobile performance need device profiling. The deployment guide documents current static-host limits, cache headers and an optional external model base URL; no deployment has been configured.

## Interactive controls and performance

Top-down mode supports wheel zoom, pan and reset without rotating away from the plan view. The floor-separated overview exposes zoom and fit controls, and the containing panel can be scrolled to pan through configured tiers. These views do not project independent scans into a fabricated common coordinate frame. In first-person mode, desktop mouse-look and touch pointer-look use the same yaw/pitch camera; touch layouts also expose directional movement buttons. The optional debug overlay samples rendered frames and reads Three.js renderer counters for FPS, draw calls, triangles, geometries and textures. It reports loader elapsed time for fresh loads and counts, not GPU memory bytes; a cached model has no new transfer duration to report.

