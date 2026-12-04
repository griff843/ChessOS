# Vendored Agent-OS packages: provenance

These three tarballs are build outputs of Agent-OS. Do not edit them by hand.

## Source

- Repository: `griff843/Agent-OS`
- Commit: `69387988b28fab374c8c45ada342c5b0a60406be` (main, "Doctor environment readiness and portfolio toolchain audit (#41)")
- Packaging command, from a clean checkout of that commit:

```sh
pnpm install --frozen-lockfile
pnpm package:local        # scripts/package-local.mjs: clean dist, tsc -b --force, pnpm pack each package into .out/packages/
```

- Toolchain used for the check: Node 22.23.5 and pnpm 10.28.0.

## Hashes

| File | sha256 | Files | Entrypoints | Peer dependencies |
| --- | --- | --- | --- | --- |
| `agent-os-core-0.1.0.tgz` | `af238d0547ac60d1d8175624e1c8647efe217eaf64f4d0371efa09ac26a1cb38` | 113 | `main: dist/index.js` | none |
| `agent-os-adapters-0.1.0.tgz` | `bb64a42ee72b1e276fa707a1fddbf9332072f6ad4f45716cbc933cd0735a8034` | 5 | `main: dist/index.js` | `@agent-os/core 0.1.0` |
| `agent-os-cli-0.1.0.tgz` | `c4d93c9bdc332045be9681e3a9a3ddedf6f3c99a681587da38ff6f3d6ab0744a` | 13 | `main: dist/index.js`, `bin: agent-os -> dist/bin.js` | `@agent-os/core 0.1.0`, `@agent-os/adapters 0.1.0` |

All three packages are `"type": "module"`, require Node `>=22`, have no runtime `dependencies`, and contain only `package.json` and `dist/` (compiled `.js`, `.d.ts` and source maps).

The sha512 integrity values in `pnpm-lock.yaml` are the same files.

## Reproduce the check

Re-running the packaging command above at the source commit produces byte-identical tarballs (same sha256 as the table). The check was last run on 2026-12-04.

```sh
sha256sum vendor/agent-os/*.tgz
sha256sum <Agent-OS checkout>/.out/packages/*.tgz
```

## Updating

Pack from a newer Agent-OS commit with the same command, copy the three files here, update this file's commit and hashes, then run `pnpm install` and `pnpm verify`.
