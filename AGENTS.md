# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **Keep `.bark/db.sqlite` and `.bark/debug.log` out of the native backup, and keep the `log-cap` daemon** — a stale wallet database loses funds, and nothing upstream bounds the log.
- **Gate restore and backup on `wallet_state`, not on `PRAGMA integrity_check` or a non-empty file** — a copy cut to its 32-byte crypt header decrypts to zero bytes that pass integrity_check, and barkd's failed open leaves a non-empty schema with no wallet in it.
- **Hold restore on unknown target availability during both marker and wallet snapshot downloads** — only exit 3/4 proves absence; crypt-payload errors may skip a legacy-root marker or a damaged wallet snapshot. A successful marker read never authorizes fallback after a snapshot transfer fails.
- **Keep the agent single-writer** — don't add guards for a second server running the same wallet or a rolled-back target (refusing to overwrite a newer copy, lineage stamps, witnesses). README documents that case as unsupported, and each such guard tried here opened new paths to a stale restore.
- **Change the `lastHash` prefix in `do_backup` whenever the snapshot format changes** — an idle wallet otherwise never reships, and its targets keep copies in the old format.
- **`backup-agent.sh` hardcodes the absolute paths `utils.ts` declares, and editing it doesn't trigger a local rebuild** — change both together, and `touch bark.Dockerfile` before `make` to pick up the script.
- **Mount a shared-volume backup by volume id under `/mnt/shared-volumes`, never under `/data`, and refuse to copy unless that path is a mountpoint** — a missing mount would otherwise look like a successful local write that never reached the volume.
- **A shared volume on the server's data drive is not an external backup target** — only an attached drive or a network share satisfies the Continuous Backup check.
