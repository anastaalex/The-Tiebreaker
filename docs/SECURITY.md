# Security and privacy notes

This portfolio prototype is **not production-hardened**.

- **No credential in Git:** `OPENAI_API_KEY` is read by the Express process. Use a host's secret manager or your terminal environment. Never commit `.env` or private credentials.
- **User information:** draft decisions are saved to browser `localStorage`. With AI mode enabled, the submitted content is sent to OpenAI. Avoid real sensitive personal details when testing.
- **Public API warning:** `POST /api/decisions/analyze` currently lacks authentication, rate limits, origin allowlisting and budget limits. Before public deployment with a billable AI key, add rate limiting, request-size limits, usage monitoring and quota enforcement. Open CORS is present in the original server scaffold.
- **No independent factual verification:** the backend prompts the AI not to fabricate facts, but output can still be wrong. The local demo is generic.
- **Review dependencies:** audit third-party packages and licenses before any production deployment.
- **Secret-scan scope:** the package was checked for obvious key/token patterns and secret-like filenames; this is not an exhaustive audit. Never include your original `.git` history or `.config` directory in an upload.
- **Credential incident:** If a key has ever been committed publicly, revoke/rotate it rather than only deleting the file.
