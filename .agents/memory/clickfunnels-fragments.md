---
name: ClickFunnels HTML fragments
description: Why BDT sales/upsell HTML pages must ship as fragments, not full documents.
---

ClickFunnels' Custom HTML / Code element parses pasted markup as an HTML
**fragment**, not a standalone document. Pasting a full
`<!DOCTYPE html><html><head>…</head><body>…</body></html>` page makes its
validator fail with: `Line 3, Col 7: Expected closing tag for <head> but none found`.

**Rule:** deliver BDT ClickFunnels pages as a fragment:
- no `<!DOCTYPE>`, `<html>`, `<head>`, `<body>`
- one `<style>` block + one wrapper `<div>`
- scope ALL css under a single wrapper class (e.g. `.bdt-letter`) so it can't
  clobber ClickFunnels' own global styles. Do NOT use a bare global `* {…}` reset.

**Why:** Ben pastes the whole file into a Code element. Transparent background +
white text still works because the wrapper has no background and inherits CF's
own (the user's Big Dipper background). Files: `artifacts/bdt-webinar/public/upgrade.html`,
`artifacts/bdt-webinar/public/vip-all-access.html`.
