# Technical architecture

## Frontend

- `artifacts/the-tiebreaker/`: React / TypeScript / Vite SPA.
- `src/App.tsx`: form state, option validation, priority selection, analysis presentation, demo fallback, new/revise decision, and TXT/Markdown export.
- `localStorage`: retains only the decision draft in the same browser; no login is required for the local app.
- UI component primitives under `src/components/ui/`.

## API

- `artifacts/api-server/`: Express application.
- `POST /api/decisions/analyze` validates the request against the generated Zod schema.
- `/api/healthz`: basic health endpoint.
- Input: decision text, 2–6 distinct options, constraints, known facts, budget and priorities.
- Output: per-option pros, cons, risks, opportunities, threats, trade-off summaries, known facts, assumptions, a tentative recommendation, and follow-up questions.
- With API credentials, the backend sends user context to OpenAI's chat completions endpoint and parses strict JSON. Without credentials, a documented demo builder is used.

## Contracts

- `lib/api-spec/openapi.yaml`: OpenAPI definition.
- `lib/api-zod/`: generated runtime validators.
- `lib/api-client-react/`: typed client and hooks.
- `lib/db/`: database scaffold not used by decision analysis. There is no implemented user account or server-side decision history.

## AI design principles

1. Treat user-supplied known facts as user-provided; do not imply independent fact-checking.
2. Explain assumptions and uncertain conditions.
3. Avoid numeric scores/rankings where there is not reliable data.
4. Provide a *tentative* recommendation, not an instruction to choose.
5. Keep demo content visibly distinct from API-backed results.

## Portability changes in this clean package

Compared with the original Replit ZIP, the local development copies of `vite.config.ts` and `api-server/src/index.ts` provide default ports. Vite also proxies `/api` to the backend in development. No decision-analysis or frontend business logic was changed.
