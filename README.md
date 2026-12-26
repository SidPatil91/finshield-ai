# FinShield AI
Adaptive financial-crime intelligence prototype (WCE Hackathon 2027, PS1).
Run: `npm install` then `npm run dev`. Build a single-file app: `npm run build` (output: dist/index.html).
Data: put the PaySim CSV in data/raw/ (not committed). Notebook outputs go to public/data/.
Current data is seeded synthetic demo data until the notebook outputs are wired in.

## Deploy to GitHub Pages
`vite.config.ts` uses the relative base `"./"`
so the single-file `dist/index.html` loads its assets and runtime data from `./data/*.json` at any repository subpath.
1. Run `npm run build`.
2. Copy `public/data/*.json` next to the built `dist/index.html` as `dist/data/*.json` (the page fetches `./data/alerts.json`, `graph.json`, `drift.json`, `metrics.json` and `model_card.json` at runtime).
3. Publish both together: push `dist/index.html` and `dist/data/` to the `gh-pages` branch, or copy them into `docs/` and set the Pages source to `docs/` on the `main` branch.
4. Open `https://<user>.github.io/<repo>/`; every request is relative, so no `base` path change is needed per repo.
