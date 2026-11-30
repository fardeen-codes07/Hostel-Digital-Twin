# Asset inventory

All files are user supplied reconstructions. Sizes below are exact byte counts observed before copying. Bboxes and geometry values come from glTF JSON metadata accessors. Bounds use source model units. Triangle values are summed primitive index counts divided by three (and can be an approximation for non-triangle modes).

| Space | Source GLB | Bytes | Dimensions (source units) | Vertices | Triangles | Materials | Textures |
|---|---|---:|---|---:|---:|---:|---:|
| Floor 6 Room 626 | `floor_6_room_626.glb` | 128,825,860 | 16.988 × 31.935 × 14.985 | 2,305,404 | 768,836 | 1 | 1 embedded |
| Floor 6 Corridor 626 | `floor_6_corridor_626.glb` | 21,189,160 | 7.924 × 1.899 × 9.920 | 602,501 | 695,812 | 2 | 2 external PNGs |
| Floor 8 Room 822 | `floor_8_room_822.glb` | 33,831,604 | 25.052 × 15.566 × 27.567 | 951,625 | 1,100,275 | 2 | 2 external PNGs |
| Floor 8 Corridor 822 | `floor_8_corridor_822.glb` | 20,112,068 | 12.188 × 2.915 × 9.291 | 597,351 | 660,435 | 2 | 2 external PNGs |
| Floor 15 Yoga Hall | `floor_15_yoga_hall.glb` | 19,087,332 | 20.953 × 14.678 × 25.191 | 531,160 | 705,219 | 1 | 1 external PNG |
| Floor 15 Yoga Hall Corridor | `floor_15_yoga_hall_corridor.glb` | 17,827,816 | 8.532 × 1.953 × 11.157 | 534,421 | 594,823 | 1 | 1 external PNG |
| Common Lift | `lift.glb` | 11,149,916 | 3.043 × 3.072 × 3.367 | 298,297 | 431,875 | 1 | 1 external PNG |

The app selects optimized Meshopt GLBs from `public/models/meshopt/`. Unoptimized comparison copies are stored under ignored `test-artifacts/source-models/`, outside the production public directory. The authoritative source GLBs and geometry-only exports remain untouched. Room 626's original Blender-exported GLB is 128,825,860 bytes. External images referenced by source GLBs were copied with their expected relative names. The Floor 6 corridor PNGs were found in `reconstruction_batch_clean/floor_6_corridor_626/`, not beside the authoritative GLB.

## Texture and export audit (2026-11-29)

The seven GLBs all declare `baseColorTexture`. Six have `TEXCOORD_0` values within `[0,1]` and resolve their texture images. The Floor 6 Room GLB is the exception: its generator is `Khronos glTF Blender I/O v5.2.41`; it embeds `room626_virtual_test0.png`, but its material says `texCoord: -1` and the primitive has no UV attribute. Its photographic atlas therefore cannot map onto the mesh. This is a broken Blender export, not evidence that the atlas is missing. The room's source `room626_virtual_test.ply` has per-face UVs for all 768,836 triangles and a `TextureFile` reference to the embedded PNG.

`scripts/repair-room626-textures.mjs` rebuilds a separate test GLB from that textured PLY and the original atlas. The test copy has 768,836 textured triangles, UVs spanning the atlas, and geometry bounds identical to the original Blender GLB. SHA-256 of the 64,268,793 atlas bytes is `8ca21c21358d46ade080ad77d2780e30bd1ffdeda70ffbbd54188be478521ae0` in the source PNG, the original Blender GLB, and both re-exported copies. A Meshopt test export is visually verified in Edge: photographed wall and room surfaces now show their source colors. `test-artifacts/source-room-626.png` is the uncorrected viewer capture; `test-artifacts/room626-texture-before-after.jpg` is the matched before/after comparison; `test-artifacts/room626-repaired-app.png` verifies the installed application asset. The verified Meshopt output now replaces only the derived app copy at `public/models/meshopt/floor_6_room_626.glb`; neither the Blender GLB nor its source PLY/PNG was modified. Blender is not installed in this environment, so the repaired GLB was validated in the production viewer, not by opening Blender itself. In Blender, use Material Preview or Rendered shading to see glTF base-color textures; Solid shading shows simplified geometry without shader-node materials.

Texture files physically present in `exports_textured/` are `floor_15_yoga_hall_0.png`, `floor_15_yoga_hall_corridor_0.png`, `floor_8_corridor_822_0.png`, `floor_8_corridor_822_1.png`, `floor_8_room_822_0.png`, `floor_8_room_822_1.png`, and `lift_0.png`. The Floor 6 Room atlas is embedded in its GLB. The Floor 6 Corridor GLB references `corridor626_textured_0.png` and `corridor626_textured_1.png`, but those external PNGs are not alongside it in `exports_textured/`; the originals are under `reconstruction_batch_clean/floor_6_corridor_626/`. The web copies embed those two PNGs, so the app can load them independently.

The generated installed-package license inventory is in `docs/DEPENDENCY_LICENSES.md` (319 packages); licenses were taken from package metadata, with conventional LICENSE-file fallback where package metadata omitted the declaration. This is an inventory aid, not legal review. The project and build tools also have their own licenses; see each package's declared terms before redistribution.


## Meshopt web copies (2026-11-29)

Processed with `gltf-transform meshopt --level medium --quantize-position 16 --quantize-normal 12 --quantize-texcoord 16`. Texture dimensions and quality were preserved; glTF Transform embedded referenced PNGs into the output GLBs. Authoritative originals remain untouched. Original and optimized renders were loaded in Edge and captured in `test-artifacts/meshopt-comparison.jpg`; no noticeable geometry or texture degradation was observed at the captured viewport scale. The Lift looks similarly dark in both renders because its source GLB uses an unlit material and a predominantly dark atlas. A viewer-only display curve (gamma 0.45 plus a 0.30 lift) makes its outlines more legible, but the Lift remains substantially darker than the other spaces and the source texture is unchanged.

| Asset | Before bytes | Meshopt bytes | Change |
|---|---:|---:|---:|
| Room 626 (original broken Blender export) | 128,825,860 | 84,809,040 (repaired PLY re-export) | -34.2% |
| Corridor 626 (GLB + PNGs) | 85,797,030 | 69,359,912 | -19.2% |
| Room 822 (GLB + PNGs) | 112,740,505 | 86,463,160 | -23.3% |
| Corridor 822 (GLB + PNGs) | 83,106,632 | 67,625,476 | -18.6% |
| Yoga Hall (GLB + PNG) | 57,812,841 | 43,066,016 | -25.5% |
| Yoga Hall Corridor (GLB + PNG) | 59,914,450 | 46,209,460 | -22.9% |
| Lift (GLB + PNG) | 42,013,488 | 33,338,416 | -20.7% |

The transformed GLBs are in `public/models/meshopt/` and are selected by `src/config/spaces.ts`. Combined source model-plus-texture footprint is 570,210,806 bytes; the current optimized app GLBs total 430,871,480 bytes (24.4% smaller). Meshopt compression extensions were verified in each output GLB metadata. The Room 626 row now uses the verified UV-corrected export described above; the other six Meshopt files are unchanged.

## Original RGB point-cloud inspection copies (2026-11-29)

All seven dense source PLYs contain per-vertex red, green and blue channels. `scripts/build-color-pointclouds.mjs` reads those source files without modifying them, maps their coordinates into the viewer's glTF basis, converts COLMAP sRGB bytes to linear values for glTF `COLOR_0`, and emits independent test GLBs under ignored `test-artifacts/color-clouds-linear-test/`. Meshopt copies are installed separately in `public/models/point-clouds/` (33,653,564 bytes combined). The viewer's RGB/Mesh control switches between the point cloud and textured surface. Walk and Free-fly are unrestricted and do not run collision checks or clamp to model bounds.

Production Edge browser checks opened all seven point clouds and returned to each surface with no page or console errors. Screenshots are `test-artifacts/rgb-cloud-room-626.png`, `rgb-cloud-corridor-626.png`, `rgb-cloud-room-822.png`, `rgb-cloud-corridor-822.png`, `rgb-cloud-yoga-hall.png`, `rgb-cloud-yoga-hall-corridor.png`, and `rgb-cloud-lift.png`. These views expose authentic scan color but are sparse/pointillist; they do not create fully textured surfaces. The existing atlases and meshes are visibly fragmented/low-color in several spaces. Blender and OpenMVS texturing programs are not installed, so full atlas regeneration and Blender Material Preview remain unverified.

## Nearest-source RGB surface copies (2026-11-29)

The optional `public/models/rgb-surface/` assets keep the existing textured PLY geometry and triangles, and sample the nearest RGB vertex from the matching dense COLMAP/OpenMVS PLY for each mesh vertex. The exporter converts source sRGB to linear glTF `COLOR_0`; each vertex color is an original nearest sample, then the renderer interpolates those vertex colors across triangles. No colors are painted or synthesized. Meshopt was run without mesh simplification. The seven browser-ready GLBs total 20,438,704 bytes.

Nearest-sample distance statistics, measured in the reconstruction's source coordinate units (not surveyed physical units):

| Space | Mean | P50 | P95 | P99 | Samples > 0.10 units |
|---|---:|---:|---:|---:|---:|
| Room 626 | 0.099 | 0.037 | 0.436 | 0.774 | 25.9% |
| Corridor 626 | 0.015 | 0.007 | 0.061 | 0.119 | 1.7% |
| Room 822 | 0.069 | 0.025 | 0.310 | 0.538 | 19.0% |
| Corridor 822 | 0.017 | 0.006 | 0.082 | 0.168 | 3.7% |
| Yoga Hall | 0.096 | 0.043 | 0.397 | 0.810 | 24.2% |
| Yoga Hall Corridor | 0.017 | 0.006 | 0.079 | 0.181 | 3.4% |
| Lift | 0.015 | 0.006 | 0.061 | 0.122 | 1.9% |

The RGB surface screenshots are `test-artifacts/rgb-surface-room-626.png`, `rgb-surface-corridor-626.png`, `rgb-surface-room-822.png`, `rgb-surface-corridor-822.png`, `rgb-surface-yoga-hall.png`, `rgb-surface-yoga-hall-corridor.png`, and `rgb-surface-lift.png`. Room 822 shows captured curtain/furniture colors most clearly. Corridors and Lift have close local samples; Room 626, Room 822 and Yoga Hall have significant long-distance tails and visible incomplete surfaces. These assets are an approximate source-color view and are not replacements for high-quality photographic atlases.
