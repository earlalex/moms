# Mother's Organic Mission (M.O.M.)

Static marketing website for **Mother's Organic Mission** — eco-friendly residential cleaning, commercial janitorial, and deep cleaning services serving the Greater Phoenix Area.

## Architecture

Zero-build, zero-dependency static ES2024 architecture powered by **ProtectJS v3.1.0**:

- [`index.html`](./index.html) — Semantic HTML5 landmarks, skip navigation link, accessible form labels and ARIA live regions, SEO & Open Graph metadata, and native video controls (`preload="metadata"`, `playsinline`).
- [`src/protect.esm.js`](./src/protect.esm.js) — Vendored ProtectJS v3.1.0 ES module bundle.
- [`src/app.js`](./src/app.js) — `SiteController` protected with `__Protect__` (`mode: 'fast'`), `createReactiveStore` + `createSignal` + `createComputed` for UI/navigation/video state, and `defineContract` + `createBoundary` for estimate form validation.
- [`src/styles.css`](./src/styles.css) — Modular CSS with `@layer`, design tokens, responsive navigation drawer, accessible focus styles, and `prefers-reduced-motion` support.
- [`tests/verify.test.mjs`](./tests/verify.test.mjs) — Node built-in test runner suite verifying ProtectJS contracts, state transitions, and asset integrity.

## Local Verification

```bash
node --check src/app.js
node --test tests/verify.test.mjs
```
