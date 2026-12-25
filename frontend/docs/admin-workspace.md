# Admin workspace

The admin uses the light theme by default. Administrators can switch themes in Settings or the account menu. The preference is stored on the current device.

Product images uploaded from the editor are stored under `.data/product-media` by default. Set `FABRIELLE_MEDIA_DIR` to an absolute path on a persistent, writable volume in production. All app instances must share that volume. Back it up alongside the database.

Set `FABRIELLE_PUBLIC_ORIGIN` to the externally reachable application origin when requests pass through a proxy. Uploaded image URLs are saved with that origin. Keep it stable for existing images.

The production build uses Webpack to support the existing TypeScript `.mts` modules through `tools/typescript-mts-loader.cjs`. Run `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build` from the frontend directory.
