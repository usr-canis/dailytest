# NEET PG Daily Mock-Test System (`dailytest`)

Automated daily 15-question NEET PG mock examination platform with an F1/telemetry-inspired dark UI, strict exam rules, visual analytics, trap analysis, and GitHub Pages deployment.

## Architecture

- `bank/index.json` — Master question bank (19 NEET PG subjects).
- `state/used.json` — Tracks used question IDs, 2-day subject rotation state, and build history.
- `template/index.html` — Single-file self-contained exam UI template with injected daily payload and archive manifest.
- `scripts/validate.mjs` — Strict schema, uniqueness, image-reference, and metadata validator.
- `scripts/build.mjs` — Daily 15-question selector, HTML generator (`docs/index.html`, `docs/archive/YYYY-MM-DD.html`), and state updater.
- `.github/workflows/daily.yml` — Daily automation at 00:30 UTC (06:00 IST) + manual `workflow_dispatch`, validating, building, committing, and deploying to GitHub Pages.

## Question Schema (`bank/index.json`)

Each entry in `questions` must satisfy:

- `id` (string, unique)
- `subject` (string, one of the 19 NEET PG subjects)
- `topic` (string, non-empty)
- `difficulty` (`"Moderate"` | `"Hard"` | `"Very hard"`)
- `stem` (string, clinical vignette)
- `options` (array of exactly 4 non-empty strings)
- `answer` (integer `0..3`)
- `trap` (integer `0..3`, must differ from `answer`)
- `trapReason` (string, why the trap is tempting)
- `explanations` (array of 4 items; `explanations[answer]` must be `null`, the other 3 must be non-empty strings)
- `correctExplanation` (string)
- `keyPoint` (string)
- `pearl` (string)
- `image` (optional `null` or `{ "src": "assets/...", "alt": "...", "generator": "scripts/..." }` or string path)
- `metadata` (object with `source`, `createdAt`, etc.)

## Commands

```bash
npm run validate   # Validate bank/index.json
npm run build      # Generate docs/index.html & docs/archive/YYYY-MM-DD.html
npm test           # Run automated unit & integration tests
```
