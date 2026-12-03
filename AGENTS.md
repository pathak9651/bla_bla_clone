# Instructions for coding agents

Before changing code, read [the coding standards](docs/CODING_STANDARDS.md) and
the relevant architecture, API, database, or workflow documentation in `docs/`.
Follow existing patterns in the affected area; do not introduce a new framework,
formatter, or architectural layer for a small change.

Keep changes focused, preserve existing behavior, and update directly related
documentation. Never put real credentials, tokens, or private user data in source
code, logs, examples, or committed environment files.

Run the smallest applicable validation command listed in
[the coding standards](docs/CODING_STANDARDS.md). Report any checks that could
not be run.
