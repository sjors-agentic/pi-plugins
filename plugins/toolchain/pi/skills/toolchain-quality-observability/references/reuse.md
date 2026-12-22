# REUSE tool: install and run

`reuse lint` checks per-file licence and copyright data against the REUSE specification. Setup, headers and `REUSE.toml` are in `license-picker`'s `references/reuse.md`.

`reuse` refuses to start without an encoding detector, so install the `charset-normalizer` extra. With mise (`latest`, since mise cannot express a minimum):

```toml
[tools]
"pipx:reuse" = { version = "latest", extras = ["charset-normalizer"] }
```

Without an install: `uvx --with charset-normalizer reuse lint`.

Run it three ways:

- Local: `reuse lint` from `task check`.
- CI: `fsfe/reuse-action` pinned by commit SHA, in a job that `ci-gate` requires.
- Hook (the project's own; it installs both detectors; prek reads the same file; use `reuse-lint-file` for changed files only):

```yaml
- repo: https://github.com/fsfe/reuse-tool
  rev: v6.3.0  # hooks pin a rev by design
  hooks:
    - id: reuse
```
