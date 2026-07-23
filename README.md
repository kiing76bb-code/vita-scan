# Vita Scan

Grocery scanning app that checks whether a product is safe for your dietary needs.

**Repo:** https://github.com/kiing76bb-code/vita-scan  
**Preview:** https://kiing76bb-code.github.io/vita-scan/ (after Pages deploy finishes)

This repo is a **design refresh** of the current `vita-scan.pages.dev` UI:

- Replaced emoji camera / barcode / pencil with custom SVG icons
- Swapped system sans for **Fraunces** (brand) + **Plus Jakarta Sans** (UI)
- Softened the clinical “lab tool” look into a produce / dietary-safety vibe

## Run locally

```bash
npm install
npm run dev
```

## Handoff for Robert

UI shell only — Camera / Barcode / Text modes match the live app structure.
Port `src/icons.tsx`, fonts from `index.html`, and tokens from `src/index.css` into the production app when ready.

Original screenshots live in `reference/`.
