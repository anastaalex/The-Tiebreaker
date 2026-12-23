<div align="center">

# ⚖️ The Tiebreaker

### Better decisions start with a clearer perspective.

A responsive web app that helps people compare alternatives through **pros & cons**, **side-by-side comparisons**, and **SWOT analysis**, without making their final decision for them.

**React · TypeScript · Vite · Express · OpenAI API (optional)**

</div>

![The Tiebreaker interface: decision form and side-by-side comparison](screenshots/early-ui-preview.png)

*Early interface preview. Exact appearance may differ from the current build.*

## Why I built it

Decisions often involve incomplete information, conflicting priorities, and trade-offs that are difficult to compare. The Tiebreaker turns a user's question into a structured, readable analysis that supports their judgment instead of replacing it.

## Features

- **2–6 options** per decision, with validation for empty or duplicate names.
- Optional **constraints, known facts, and budget**, plus selectable priorities.
- Three interchangeable views from one structured analysis: **pros & cons**, **comparison table**, and **SWOT**.
- Explicit **risks, assumptions, trade-offs**, a tentative option to explore, and follow-up questions.
- **Revise and re-analyze**, load a sample decision, or start over.
- Browser-local **draft persistence** using `localStorage`.
- Export a completed analysis as **TXT or Markdown**.
- Responsive UI, keyboard support, error/loading feedback, and a labelled **demo fallback**.

## How AI works

The Express backend exposes `POST /api/decisions/analyze`. When `OPENAI_API_KEY` is configured, it sends the supplied decision/context to the OpenAI API, requests structured JSON, and validates the result. The application marks that source as **AI analysis**.

With **no API key**, the backend returns a **rule-based illustrative demo**. If the API request fails, the frontend also uses a clearly labelled local demo. Demo outputs are generic examples, **not AI reasoning or verified recommendations**. No external research is performed by either mode.

**Important:** The app highlights a direction worth investigating, not an objective winner. AI output can contain mistakes and should not substitute for checking facts or consulting qualified professionals on high-stakes decisions.

## Project structure

```text
.
├── artifacts/
│   ├── the-tiebreaker/       # React / TypeScript UI (Vite)
│   │   └── src/App.tsx
│   └── api-server/           # Express API and optional OpenAI integration
│       └── src/routes/decision-analysis.ts
├── lib/
│   ├── api-spec/             # OpenAPI specification
│   ├── api-zod/              # API validation schemas
│   ├── api-client-react/     # Typed API client and hooks
│   └── db/                   # Unused database scaffolding
├── docs/                    # Setup, architecture, and security notes
├── screenshots/
├── package.json
└── pnpm-workspace.yaml
```

The database folder is inherited scaffolding; **decision analysis does not currently store user decisions in a database**.

## Run locally (Windows)

This is the actual **multi-package Replit source project**, cleaned for GitHub — not a standalone HTML file. The project requires two local processes.

**Prerequisites:** Node.js 24 and pnpm, plus an optional OpenAI API key for model-backed analysis. Install pnpm following [pnpm's official instructions](https://pnpm.io/installation).

1. Download/clone this repository. Open a terminal in its root directory, then run:

   ```powershell
   pnpm install
   pnpm run typecheck
   ```

2. In **terminal 1**, start the API server:

   ```powershell
   pnpm --filter @workspace/api-server build
   pnpm --filter @workspace/api-server start
   ```

   The backend defaults to `http://localhost:5000`. Without an API key, it provides the illustrative demo.

3. In **terminal 2**, start the frontend:

   ```powershell
   pnpm --filter @workspace/the-tiebreaker dev
   ```

4. Open **http://localhost:5173**. The Vite development server proxies `/api` requests to `http://localhost:5000`.

### Enable AI analysis (optional)

Before starting terminal 1, set your key **in that terminal**, not in source code:

```powershell
$env:OPENAI_API_KEY = 'YOUR_OWN_API_KEY'
$env:OPENAI_MODEL = 'gpt-4o-mini'
pnpm --filter @workspace/api-server start
```

Replace `YOUR_OWN_API_KEY` with your own credential and confirm the model is available for your API account. API usage may incur fees. Remove the key from your shell session after use. An `.env.example` file documents the variable names but **is not loaded automatically**.

For bash/zsh, use `export OPENAI_API_KEY=...` and `export OPENAI_MODEL=...` before starting the API.

### Development notes

- The original Replit environment sets its own `PORT` and `BASE_PATH`. The cleaned copy adds local defaults (`5173` frontend, `5000` backend) and a development-only API proxy.
- The backend's `dev` script performs a build and start; it is **not** a hot-reload watcher.
- `pnpm run build` is available for project builds, but production hosting requires an appropriate server/static-file setup. This repository is not preconfigured for one-click GitHub Pages deployment.
- The local commands above have **not** been executed end-to-end in this environment. See [the testing checklist](docs/TESTING.md).

## Security and privacy

- The OpenAI key is only referenced on the **server**, through `process.env.OPENAI_API_KEY`.
- Source archives, `node_modules`, build outputs, `.git` internals, private settings and potential secret files have been excluded from this GitHub-ready package.
- Draft text is saved to the user's browser local storage. **When AI analysis is enabled, submitted decision information is sent to OpenAI**.
- There is **no authentication, rate limiting, quota protection or production hardening** included. Do not deploy a public API endpoint with a billable key until these protections are added.
- No real API key is supplied in this repository. Review [security notes](docs/SECURITY.md) before publishing.

## Status and roadmap

**Status:** source-code portfolio project; a public deployment has not been verified.

Ideas for continued development: guided weighting of priorities (without fake precision), better source citations, optional local decision history, stronger API protections, automated tests, and a live demo.

**Development project:** [Replit — The Tiebreaker](https://replit.com/@lionalex748/The-Tiebreaker) (Replit editor; not necessarily a public demo).

## Author and contribution

Created as an AI-assisted software development and learning project by **[anastaalex](https://github.com/anastaalex)**. AI was used in the initial application-building workflow; source review, testing, and future improvements are part of the development process.

For the design and technical implementation, see [architecture notes](docs/ARCHITECTURE.md).
