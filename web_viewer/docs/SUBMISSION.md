# Submission support

## Abstract draft

Hostel Twin is a browser based spatial explorer built around seven textured 3D reconstructions captured and processed by the project author. It organizes the available spaces by floor, renders each selected reconstruction, and provides inspection and calibration controls. Since the individual photogrammetry scenes do not share measured coordinates, the interface marks their alignment as estimated and withholds route guidance until a physical connection is confirmed.

## Stack

React, TypeScript, Vite, Three.js, React Three Fiber, Drei, Zustand and Vitest. No backend or paid API is configured.

## Demo capture sequence

Use the seven-step narration outline in `README.md`. Record narration in the author's voice. Do not describe estimated positions as surveyed or routes as safe until calibrated.

## Current limitations

The application has unrestricted Walk and Free-fly controls and no collision or model-bound movement barriers. Movement can pass through surfaces or outside a scan. Routes only follow explicitly measured links entered in the local editor. The seven independent models have no shared measured alignment or calibrated lift landing. The Lift remains visibly dark after a viewer-only brightness correction; its source texture and GLB are unchanged. The before/after captures are in `test-artifacts/lift-before-correction.png` and `test-artifacts/lift-after-correction.png`. Desktop, tablet and mobile layouts, keyboard labels/focus and live renderer counters were browser-checked. Physical-device behavior, a full accessibility audit and sustained GPU/memory profiling remain unverified. Meshopt optimization, the license metadata inventory, production build and browser checks are implemented and verified locally; no deployment has been configured. The optimized static bundle is about 430 MB, so confirm host quotas and transfer cost before upload. Deployment is not authorized or performed.

## Local production verification

From `web_viewer/`, run `npm.cmd run build` followed by `npm.cmd run test:production`. The latter launches a local Vite preview on port 4175, opens Edge, switches through all seven production GLBs, checks their HTTP responses and browser errors, then shuts down its own preview process. Use `docs/DEPENDENCY_LICENSES.md` as the generated third-party license metadata inventory; verify terms before submission or redistribution.
