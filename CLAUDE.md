# CLAUDE.md

Instructions for Claude Code in ChessOS. Keep this file short: rules that matter every session, not documentation.

## What this is

A single-user chess improvement system for Griff.

## Commands

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm verify
```

## Working rules

- `pnpm verify` must pass before anything is called done.
- Work on a feature branch and open a pull request. Never push to main.
- Owner decisions (production, money, secrets, external messages) are batched and asked once.
- Agent-OS profile: light. Run `node scripts/capabilities.mjs status --target .` from Agent-OS to check the install.
