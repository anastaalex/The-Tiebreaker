# Manual verification checklist

Run this checklist before claiming a public demo is ready. This environment did **not** run the full app with installed dependencies or use an OpenAI API key.

- [ ] `pnpm install` and `pnpm run typecheck` succeed on Node 24.
- [ ] Start the API server on port 5000; `/api/healthz` returns a response.
- [ ] Start Vite on port 5173; app opens in the browser without console errors.
- [ ] A new decision can be entered with 2, 3, and 6 options.
- [ ] Empty and duplicate option names show readable validation.
- [ ] Add/remove options, fill context, and toggle priorities.
- [ ] Analyze with no API key: response visibly says **Local demo**.
- [ ] Pros & Cons, Comparison, and SWOT views show the same analysis.
- [ ] Revise and re-analyze updates the results.
- [ ] Refresh restores the local draft; New decision resets it.
- [ ] Export as TXT and Markdown.
- [ ] Test mobile layout and keyboard navigation.
- [ ] With an authorized AI API key, check **AI analysis** appears and compare it with demo mode.
- [ ] Confirm network/API failures show demo without falsely describing it as AI.
- [ ] Before public deployment, add API rate limiting and quotas.
