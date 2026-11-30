# Static deployment preparation

No deployment or upload has been performed. Build locally with `npm.cmd run build`; the tested application is the contents of `dist/`. The app has no client-side routes, so a static host can serve `index.html` as the entry point.

## Asset size and hosting fit

The seven Meshopt GLBs total 430,871,480 bytes. The complete current `dist/` output is 432,795,752 bytes; each optimized GLB is below 100 MB. Vercel's current limits page lists static-file uploads at 100 MB for Hobby and 1 GB for Pro. This output therefore exceeds the listed Hobby upload ceiling and fits under the listed Pro ceiling, subject to checking the account and current limits before a real deployment. [Vercel platform limits](https://vercel.com/docs/limits)

For Hobby or lower-cost transfer, keep the small Vite app on a static host and store `models/meshopt/` in a public object store/CDN. Vercel Blob documents a 5 TB maximum individual file, recommends multipart upload above 100 MB, and caches blobs up to 512 MB. These models are each below 100 MB, but test browser CORS and GLB MIME delivery from the chosen storage URL before switching the app. Public Blob URLs are readable by anyone who has the URL; confirm that the reconstructed spaces may be public before uploading. [Vercel Blob limits and caching](https://vercel.com/docs/vercel-blob/usage-and-pricing), [public Blob delivery](https://vercel.com/docs/vercel-blob/public-storage)

To use external model hosting, copy `.env.example` to `.env.production` and set `VITE_MODEL_BASE_URL` to the base URL that contains the `models/meshopt/` directory. The app then requests the same relative paths from that base. Leaving it blank loads the bundled `/models/meshopt/` assets. Do not place write tokens or other secrets in `VITE_*` variables; Vite embeds them in browser code.

## Cache policy

`vercel.json` caches Vite's content-hashed `/assets/` bundles immutably, gives stable model URLs a one-hour cache plus stale revalidation, and revalidates `index.html`. If model filenames become content-versioned, the model cache can safely become immutable. Local Vite preview defaults to revalidation so an updated build is not hidden by a stale cache.

## Local steps

1. Review `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run test:e2e`, and `npm.cmd run test:production`.
2. Confirm the host's project/file transfer limits and expected monthly egress for a 428.5 MB model set.
3. Choose bundled Pro hosting or external object storage and check whether the scans can be served publicly.
4. If using external storage, upload the optimized copies only, preserve the `models/meshopt/` paths, set `VITE_MODEL_BASE_URL`, build again, and run the production browser check against the selected bucket.
5. Only after the owner authorizes publication should a deploy or public upload happen.
