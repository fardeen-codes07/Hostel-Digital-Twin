# Hostel Digital Twin — Test Report

Date: 2026-11-29 (Asia/Kolkata)

## Latest results

| Check | Result | Evidence |
|---|---|---|
| TypeScript | PASS | `npm.cmd run typecheck` passed. |
| Unit tests | PASS | `npm.cmd test`: 16 tests passed across 3 files, including camera-pitched Free-fly W/S and normalized diagonal movement. |
| Production build | PASS | Latest `npm.cmd run test:e2e` built successfully. Three.js chunk warning: 785.14 kB minified / 207.48 kB gzip. |
| Full Playwright browser suite | PASS | Latest production-preview Edge run: 16/16 in 2.8 minutes. Covers corrected camera-pitch Free-fly W/S in Room 626, all seven model/representation switches, calibration, navigation, POI CRUD, within-space routing, settings, responsive layouts and accessibility basics. |
| Production smoke | PASS | Seven optimized surface GLBs returned HTTP 200; unrestricted Walk passed the former model bound; Free-fly Space/Ctrl and minimap updates passed; no page or console errors. No collision worker is used. |
| Walk / Free-fly in every space | PASS for controls; hollow interior NOT VERIFIED | Latest `node scripts/exploration-acceptance.mjs`: all seven spaces passed Walk movement, mouse-look heading change, minimap sync, Free-fly W/S while pitched, and Space/Ctrl vertical movement. Fourteen updated captures are in `test-artifacts/exploration-acceptance/`. Camera starts and physical room interiors remain estimates because the scans are partial and uncalibrated. |
| Hollow interior requirement | NOT VERIFIED / source geometry insufficient | Read-only topology analysis found all seven meshes have open boundary edges and are not watertight; Corridor 626 has 6 connected components, Room 822 17, Corridor 822 19, Yoga Hall 4, Yoga Hall Corridor 12, Lift 1 (Room 626 reference: 26). Screenshots show incomplete surfaces, especially all three corridors. No geometry was capped, walls invented, or normals globally reversed. See root `PROGRESS.md` and `test-artifacts/interior-topology-report.json`. A new complete interior reconstruction is required before this can pass. |
| Reconstruction orientation diagnosis | PASS / physical interior NOT VERIFIED | Reviewed all seven GLB transforms/materials and browser Walk views. No global scene rotation or normal inversion is supported by the evidence; models use Y-up and double-sided materials. Camera aims inward from each model footprint. The open partial scans do not contain enough surveyed room boundaries to certify that a camera begins inside a real room. |
| Room 626 colour-completion pilot | FAIL acceptance gate | A derived test-only GLB filled 725,623 detected orange-sentinel-range atlas pixels from original COLMAP RGB under a 0.2-unit nearest-sample threshold. Browser screenshot `test-artifacts/color-completion/room626-before-after-0.2.png` shows only a modest local change; large orange/black regions and fragmented geometry remain. The pilot is not installed in the app; the other six spaces were not processed because Room 626 did not pass the visual gate. Original captures, mesh, GLB and atlas remain untouched. |
| Room 626 derived GLB validation | PASS with validator limitation | Browser-loaded the 167,901,884-byte test copy with no page/console errors. `gltf-transform validate` reports no errors/warnings; it cannot validate `EXT_meshopt_compression` and notes the old atlas view is unused after the image was moved to an appended test-only buffer view. |
| Meshopt visual review | PARTIAL | Source/optimized geometry and texture dimensions were reviewed. The Room 626 UV repair correctly maps the photo atlas; several supplied atlases and surfaces remain fragmented/low-color, so full photographic restoration is not achieved. |
| Texture assignment / UV audit | PASS with one source defect fixed | All seven have a baseColorTexture; six GLBs have valid UVs. The Blender-generated Room 626 GLB embedded the photo atlas but had no TEXCOORD_0 and an invalid texCoord value. The replacement app copy was reconstructed from the source textured PLY, preserves the atlas bytes, and was visually verified in Edge. |
| Room 626 texture browser verification | PASS for UV/material mapping; appearance partial | The repaired Meshopt model loads with the original atlas and no console/page errors. The UV mapping is corrected; the photographed surface remains fragmented in parts. See `test-artifacts/room626-repaired-app.png` and `test-artifacts/source-room-626.png`. |
| Blender viewport verification | NOT VERIFIED | Blender is not installed here, so its UI could not be opened. The repaired GLB is browser-verified. Switch Blender to Material Preview or Rendered to preview textures; Solid mode omits shader-node materials. |
| Lift appearance | PARTIAL | Matched-framing before/after captures show brighter cabin outlines; Lift remains darker than the other six because of its supplied unlit texture. Source assets unchanged. |
| Source-color surface and point-cloud views | PASS for source RGB display; incomplete for photographic texture restoration | All seven nearest-source RGB surface GLBs and all seven raw RGB point-cloud GLBs decoded and rendered in Edge. Screenshots were inspected. Transfer distance tails and source scan gaps remain material limitations; details below. |
| Top-down visual review | PASS | Model loaded, world bounds fit to view, screenshot inspected. |
| Device/profile review | PARTIAL | Desktop and tablet/mobile Edge emulation plus live renderer counters tested. Physical devices, full WCAG audit and sustained GPU/memory profiling unverified. |

## Browser artifacts

## Hollow interior source geometry diagnosis

The source PLY files were inspected read-only. Each listed source has xyz vertex properties and no stored vertex normals. Edge incidence finds no non-manifold edges, but every mesh has open boundary edges and is not watertight. Component counts use shared vertex indices. This establishes incomplete surface topology; it does not alone prove which openings are deliberate doors. Browser captures provide the visual context.

| Space | Connected components | Boundary edges | Watertight | Walk screenshot |
|---|---:|---:|---|---|
| Room 626 (unchanged reference) | 26 | 0.207% | No | `exploration-acceptance/walk-room-626.png` |
| Floor 6 Corridor 626 | 6 | 0.088% | No | `exploration-acceptance/walk-corridor-626.png` |
| Floor 8 Room 822 | 17 | 0.185% | No | `exploration-acceptance/walk-room-822.png` |
| Floor 8 Corridor 822 | 19 | 0.198% | No | `exploration-acceptance/walk-corridor-822.png` |
| Floor 15 Yoga Hall | 4 | 0.087% | No | `exploration-acceptance/walk-yoga-hall.png` |
| Floor 15 Yoga Hall Corridor | 12 | 0.140% | No | `exploration-acceptance/walk-yoga-corridor.png` |
| Common Lift | 1 | 0.153% | No | `exploration-acceptance/walk-lift.png` |

The three corridor screenshots show disconnected/thin partial surfaces rather than an enclosed floor/ceiling/left/right passage. Room and Yoga Hall captures also have missing regions; Lift is one connected but open partial surface. No source normals were globally reversed and no wall, cap or geometry was added. Completing the hollow-space acceptance test requires new full-interior captures/reconstruction output with real openings preserved.

Under `test-artifacts/`: seven optimized model screenshots; refreshed `meshopt-comparison.jpg` and source screenshots; matched Lift captures `lift-before-correction.png` and `lift-after-correction.png`; `room626-repaired-app.png`, `room626-texture-before-after.jpg` and the uncorrected `source-room-626.png`; top-down, first-person, overview, tablet and mobile captures; fourteen all-space Walk/Free-fly captures under `exploration-acceptance/`; and the controlled atlas comparison at `color-completion/room626-before-after-0.2.png`. The matched Lift comparison uses `?liftDisplayCorrection=off` for the before image. Test artifacts are not installed app assets.

All seven transferred-RGB mesh captures are `rgb-surface-{room-626,corridor-626,room-822,corridor-822,yoga-hall,yoga-hall-corridor,lift}.png`; all seven original point captures are `rgb-cloud-{room-626,corridor-626,room-822,corridor-822,yoga-hall,yoga-hall-corridor,lift}.png`. These are browser screenshots of installed app assets, not source-atlas renders.

## Nearest-source RGB transfer audit

For each vertex in the existing textured mesh, the transfer selects its closest original dense COLMAP/OpenMVS RGB sample in source model coordinates. Statistics below are in reconstruction units, not measured metres. The browser interpolates vertex colors over triangles. This is a source-color inspection mode, not a photographic atlas rebuild.

| Space | Mean distance | P50 | P95 | P99 | Mesh vertices > 0.10 units | Visual review |
|---|---:|---:|---:|---:|---:|---|
| Room 626 | 0.099 | 0.037 | 0.436 | 0.774 | 25.9% | Color cues visible; broad scan gaps remain. |
| Corridor 626 | 0.015 | 0.007 | 0.061 | 0.119 | 1.7% | Close correspondence; source colors are pale. |
| Room 822 | 0.069 | 0.025 | 0.310 | 0.538 | 19.0% | Captured curtain/furnishing colors are clearest; long-tail vertices may sample another surface. |
| Corridor 822 | 0.017 | 0.006 | 0.082 | 0.168 | 3.7% | Close correspondence; scan components remain separated/incomplete. |
| Yoga Hall | 0.096 | 0.043 | 0.397 | 0.810 | 24.2% | Wall/window color is visible; large distance tail and pale recorded color remain. |
| Yoga Hall Corridor | 0.017 | 0.006 | 0.079 | 0.181 | 3.4% | Close correspondence; disconnected fragment remains. |
| Lift | 0.015 | 0.006 | 0.061 | 0.122 | 1.9% | Cabin is more legible; this does not recover absent texture detail. |

The report-only nearest-distance scan was rerun for all seven sources during this checkpoint and reproduced the recorded values. The seven installed RGB surface GLBs total 20,438,704 bytes; the seven RGB point-cloud GLBs total 33,653,564 bytes.

## Limits

Physical alignment, doors, floor elevations, surveyed walkable boundaries and lift exits need site measurements; no physical route or lift safety is claimed. The corrected Lift remains darker than the other reconstructions. No deployment or public upload was performed. Production-preview browser checks work; `npm.cmd run dev` was previously blocked by a sandbox Vite/esbuild directory-traversal restriction. Git staging was blocked by Git's dubious-ownership guard (repository owner SID CodexSandboxOffline versus current SID FARDEEN). No global or per-command safe-directory override was used, and no commit was created.

Full photographic surface restoration remains NOT VERIFIED for all seven: source RGB is available and displayed, but nearest-color transfer is approximate in areas with large sample distances, and several source reconstructions are fragmented or pale. Blender and OpenMVS executables are not installed; network access is restricted, so no installation or texture rebuild was attempted. The next technical step is a source-backed OpenMVS/Blender atlas rebuild in an environment with those tools, followed by all-seven visual browser comparison. Do not mark photographic texture acceptance complete based on RGB vertex-color or point-cloud modes.

## Original RGB point-cloud mode and color investigation (2026-11-29)

| Check | Result | Evidence |
|---|---|---|
| Dense point-cloud source RGB | PASS | All seven COLMAP/OpenMVS PLYs have RGB: Room 626 991,941; Corridor 626 480,149; Room 822 1,290,954; Corridor 822 447,954; Yoga Hall 644,713; Yoga Hall Corridor 401,323; Lift 482,718 points. |
| GLB material and UV audit | PASS with Room 626 export defect fixed | All seven have `baseColorTexture`; six OpenMVS exports have UVs. Room 626 Blender GLB lacked `TEXCOORD_0` and had `texCoord:-1`; its separate app copy was rebuilt from the textured PLY. Base-color factors default to white. |
| RGB point-cloud app assets | PASS | Seven Meshopt GLBs in `public/models/point-clouds/`, total 33,653,564 bytes. Captured sRGB is converted to linear glTF vertex colors; originals are untouched. |
| Point-cloud browser check | PASS | Production Edge toggled into the RGB view, visually inspected all seven spaces, returned to the surface mesh and reported no page/console errors. Screenshots: `test-artifacts/rgb-cloud-room-626.png`, `rgb-cloud-corridor-626.png`, `rgb-cloud-room-822.png`, `rgb-cloud-corridor-822.png`, `rgb-cloud-yoga-hall.png`, `rgb-cloud-yoga-hall-corridor.png`, `rgb-cloud-lift.png`. |
| Regression checks | PASS | TypeScript, 14/14 Vitest, production build, 15/15 Playwright, and production smoke all passed. |
| Fully photo-textured surfaces in all seven | NOT VERIFIED / INCOMPLETE | The source atlases and browser surface captures are fragmented or low-color in several spaces. RGB clouds preserve real color but have reconstruction gaps and a pointillist appearance. The source texture/reconstruction quality limits full restoration. |
| Blender Material Preview | NOT VERIFIED | Blender is not installed in this environment. OpenMVS texturing tools are also unavailable, so no texture rebuild could be run here. |

No manual or AI-painted colors were added. The viewer keeps the textured surface as default for walking and exposes actual RGB as a separate inspection mode. Full surface restoration remains unfinished and must not be described as complete.

## Reconstruction repair pilot update (2026-11-30)

OpenMVS 2.4.0, Blender 5.2.3 and COLMAP 4.2.1 were found installed locally. A Room 626-only dense, photo-textured mesh pilot was generated in `derived/repaired/room-626/pilot/` without altering source assets. The 4096- and 8192-atlas candidates both have valid material/UV assignments but failed visual review in Edge due to fragmented, dark photo patches and black/orange regions. The 8192 Meshopt candidate loaded with HTTP 200 and no browser errors; it was not integrated. Point-cloud candidates also failed the visual gate. Other six spaces were not rebuilt. See root `PROGRESS.md`, `TEST_REPORT.md`, and the Room 626 repair log/diagnostic for measured counts and screenshots.

Regression after this pilot: typecheck PASS, unit tests 16/16, production build PASS, Edge/Playwright 16/16, production smoke PASS across all seven spaces.
