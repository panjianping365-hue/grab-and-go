# Tech steering
- Node 20+, zero npm dependencies, ES modules. Tests use `node --test`.
- Vision is behind `src/recognize.js`. Without `ANTHROPIC_API_KEY` it returns a demo result.
- Server binds 127.0.0.1 unless a deploy sets otherwise. Validate all request input.
