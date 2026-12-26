# FinShield AI
React + TypeScript + Tailwind + Recharts (Vite, single-file build). Data only from /public/data/*.json via src/api.ts. The notebook fraud_pipeline.ipynb produces those files.
Always load the `finshield-ai` skill before changing data, screens, charts, statuses, ledger, Trust Gate or deck numbers.
- No invented numbers. Label simulated or synthetic items on screen.
- One feature per task. Run `npm run build` before finishing.
- Never edit /public/data by hand; re-run the notebook.
- Do not add dependencies without saying why.
- If unsure about the dataset or a metric, say so.
