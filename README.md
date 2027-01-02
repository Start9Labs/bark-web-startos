<p align="center">
  <img src="icon.png" alt="Bark Wallet Logo" width="21%">
</p>

# Bark Wallet on StartOS

> Everything not listed in this document should behave the same as upstream
> Bark. If a feature, setting, or behavior is not mentioned here, the upstream
> documentation is accurate and fully applicable — see the Documentation
> section of `instructions.md` for links.

[Bark](https://gitlab.com/ark-bitcoin/bark-web) is a self-custodial Ark wallet with a web interface, running on Bitcoin mainnet against Second's hosted Ark server. This package adds the two things a self-hosted Ark wallet cannot do without: a login gate in front of the wallet, and continuous encrypted backup of a database that a periodic snapshot cannot safely capture.

- **Upstream repo:** <https://gitlab.com/ark-bitcoin/bark-web>
- **Wrapper repo:** <https://github.com/Start9Labs/bark-web-startos>

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

One image, built here, running five daemons that StartOS supervises independently.

| Property      | Value                                |
| ------------- | ------------------------------------ |
| Image         | Built from `bark.Dockerfile`         |
| Architectures | x86_64, aarch64                      |
| Command       | One per daemon; no shared entrypoint |

| Subcontainer       | Runs          | Internal Port | Purpose                                               |
| ------------------ | ------------- | ------------- | ----------------------------------------------------- |
| `barkd-sub`        | `barkd`       | 4000          | The wallet daemon itself — HTTP and WebSocket         |
| `api-sub`          | The Node API  | 4001          | The login gate and the proxy that holds barkd's token |
| `nginx-sub`        | nginx         | 8080          | Serves the app and proxies to the API; mounts nothing |
| `backup-agent-sub` | A shell agent | —             | Watches the wallet database and ships snapshots       |
| `restore-pull-sub` | The agent     | —             | Pulls the freshest snapshot before `barkd` starts     |

The `barkd` and `rclone` binaries are fetched from their upstream releases with pinned checksums; the web app and API are built from the upstream tag, and the build fails unless that tag still names the pinned commit. `--no-ui` disables barkd's embedded frontend and its bearer-token startup URL; the password-protected Node API and nginx serve the wallet instead.

**`--expose-mnemonic` is passed to `barkd` and is load-bearing.** Upstream made the mnemonic endpoint opt-in and 404 by default, and the wallet's Settings screen is the only place a user can read their recovery phrase after onboarding: a wallet created before this release was generated for them and never displayed one, the create flow lets them skip the confirmation step, and an imported wallet never shows it at all. Without the flag such a user could never record the seed that both recovers their funds and decrypts their backups. It is safe because the endpoint is reachable only through the API's session-guarded route, on a daemon bound to loopback behind a bearer token.

## Volume and Data Layout

One volume, and where a file sits on it decides whether it is backed up.

| Volume | Mount Point | Purpose                                      |
| ------ | ----------- | -------------------------------------------- |
| `main` | `/data`     | Wallet data, UI-auth files, and backup state |

| Path                       | Written by | Holds                                                      |
| -------------------------- | ---------- | ---------------------------------------------------------- |
| `.bark/db.sqlite`          | `barkd`    | The wallet database — **excluded** from the StartOS backup |
| `.bark/mnemonic`           | `barkd`    | The seed                                                   |
| `.bark/auth_token`         | `barkd`    | The bearer token; never reaches the browser                |
| `.bark/debug.log`          | `barkd`    | Debug log — capped, and excluded from the StartOS backup   |
| `.bark/.backup-state.json` | The agent  | Backup status — excluded from the StartOS backup           |
| `ui_password`              | An action  | The web login password                                     |
| `ui_session_secret`        | The API    | Session signing key — excluded from the StartOS backup     |
| `backup-config.json`       | An action  | Continuous-backup targets and their credentials            |
| `startupFlags.json`        | Restore    | The one-shot pending-restore flag                          |
| `backup-watermark.json`    | The agent  | The newest generation shipped, for rollback detection      |
| `local-backups/`           | The agent  | Encrypted snapshots of the always-on local backup          |

The manifest sets `sharedVolumes: true`. The backup agent and Back Up Now mount the selected volume at `/mnt/shared-volumes/<id>`, outside `/data`, and only while Bark holds a read/write grant. The restore oneshot mounts it only while a restore waits, so a granted volume that changes, goes offline or comes back restarts the agent and leaves the wallet running. `barkd`, the API, and nginx do not mount it. The StartOS backup stores the volume id in `backup-config.json` and does not copy the shared volume's files.

**The UI-auth files sit at the volume root, not in `barkd`'s directory, and that is not tidiness.** `barkd` treats its data directory as wallet-owned and aborts wallet creation if it finds any file it does not recognise there. Keeping `ui_password` and `ui_session_secret` as siblings of `.bark/` leaves that directory clean.

## File Models

Four models, and the interesting thing about them is that the largest file on the volume is deliberately _not_ one.

| File                       | Format | Modelled                  | Written by                              |
| -------------------------- | ------ | ------------------------- | --------------------------------------- |
| `ui_password`              | text   | Yes — `FileHelper.string` | The Set UI Password action              |
| `backup-config.json`       | JSON   | Yes — `FileHelper.json`   | The Configure Continuous Backups action |
| `.bark/.backup-state.json` | JSON   | Yes — `FileHelper.json`   | The backup agent                        |
| `startupFlags.json`        | JSON   | Yes — `FileHelper.json`   | Restore, consumed at next start         |

**`ui_password`** is the canonical login password, read live by the API on every request rather than loaded once. `main` holds a reactive read of it, so rotating the password restarts the API — and because the session signature folds the password in, a rotation invalidates every existing session immediately.

**`backup-config.json`** holds each external target's settings and credentials, with a per-target enabled flag. Credentials are stored **verbatim**, not rclone-obscured: the agent obscures them at the moment it writes rclone's config, so nothing round-trips through an obscure/reveal heuristic. That is not a downgrade — rclone's obscuring uses a fixed public key and protects nothing. What protects them is that the volume is encrypted, and that every snapshot is encrypted with a seed-derived key before it leaves the box.

Toggling a target off keeps its credentials, so re-enabling never means re-typing them.

**`.backup-state.json`** is runtime status, written by the agent and read by the health check. It is excluded from the StartOS backup precisely so a stale status can never travel into a restore and look current.

**`startupFlags.json`** carries one flag, set by the post-restore hook and consumed by the oneshot that pulls the wallet database back before `barkd` opens it.

The wallet database has no model and is never touched by package code. Three values — the Ark server, the chain source, and the network — are compiled in and passed to the API as environment; there is no form for them.

## Dependencies

None. The wallet reaches Second's hosted Ark server and chain source over the internet rather than depending on a local Bitcoin node.

## Network Access and Interfaces

One interface, and the two internal ports behind it are never exposed.

| Interface | Id   | Type | Port | Description             |
| --------- | ---- | ---- | ---- | ----------------------- |
| Web UI    | `ui` | ui   | 8080 | The Bark Wallet web app |

Bound on the `ui-multi` MultiHost over HTTP and not masked. `barkd` and the API bind loopback only; the daemons share the service network namespace.

**Authentication happens inside the container, not at the StartOS edge.** The API serves a native login page and gates every wallet route behind a signed HttpOnly session cookie issued after a constant-time password check. Consequences worth knowing:

- **It fails closed.** With no password file the API returns `503` on every wallet route rather than serving an open wallet, so a fresh install cannot be reached before its password task is done. The auth flag is also baked into the image, so a dropped runtime variable cannot open it either. Upstream's first-run password endpoint, which sets a password when none exists, is inert here: the password task is critical, so the service never starts without the file it needs, and the endpoint answers `409` once one exists.
- **Changing the password signs everyone out**, immediately, because the signing key folds in the password and the API reads it live per request.
- **The cookie's `Secure` flag follows the `X-Forwarded-Proto: https` StartOS adds on its TLS leg**, which nginx passes through, so the cookie is `Secure` over LAN HTTPS and still works over Tor's plain HTTP.
- **CSRF needs both** a strict-same-site cookie and a custom header on state-changing methods, and login carries a global exponential-backoff lockout.
- **The seed is served by one session-guarded route only.** The proxy 404s the underlying endpoint under any path encoding, and nginx 404s any `/api/barkd/` path containing `mnemonic` as a second layer. nginx also refuses framing (`X-Frame-Options: DENY`) and MIME sniffing, and hides its version.
- **The notifications WebSocket needs a single-use ticket** minted through the gated REST surface, which itself requires the bearer token injected server-side.

## Installation and First-Run Flow

A oneshot creates the wallet directory before `barkd` starts, on every launch. On a restore, a second oneshot runs first and pulls the newest external snapshot into place **before** `barkd` opens the database — see [Backups and Restore](#backups-and-restore).

The wallet itself is created by the web app. On first load it offers a choice: create a wallet, which generates a twelve-word phrase in the browser, displays it, and asks the user to confirm it back before posting it to `barkd`; or import one, which takes an existing phrase and a birthday height that stays optional here, because an Esplora chain source ignores it. Either way the seed is generated or entered in the browser and `barkd` persists it. Once a wallet exists both routes redirect to the dashboard, so neither can be used to create a second wallet over the first — deleting the wallet from the app's Settings is what makes them reachable again.

Install raises three tasks, and the two backup ones are raised **once**, on install only — they are not re-created if the user later removes their targets. The ongoing indicator for that is the health check.

**The order that matters:** set a password (nothing is reachable until then), acknowledge the backup risk, then add an external target. After the critical tasks clear, start the service. A user who stops after the first two has a working wallet with a local-only backup, which is the state the health check reports as failing.

## Actions

Four actions. One is authentication, three are backup.

### Set UI Password

Generates a new random password for the web login and shows it once. Run it when its task appears, and any time you want to rotate or recover the credential.

- **What it changes:** `ui_password` on the volume.
- **Cost:** the API restarts, and **every existing session is signed out**.
- **Confirmation:** asked for only when a password already exists, since that one stops working.
- **Repeat safety:** idempotent in effect, but each run produces a new password and invalidates the old one.
- **Outputs:** the password, shown once.

### Backup Safety — Continuous Backups group

A required acknowledgement, not a setting. Run it when its critical task appears.

- **What it changes:** records the acknowledgement in the backup config.
- **Repeat safety:** re-runnable, though there is no reason to.
- **It will refuse to complete unless you accept** — submitting without accepting throws.
- **It is required regardless of your backup configuration.** Adding an external target does not clear it, because the point is that the user has understood the risk, not that they have mitigated it.

### Configure Continuous Backups — Continuous Backups group

A continuous backup is the encrypted wallet snapshot the agent keeps current on every target, as opposed to the point-in-time StartOS backup. This action adds the external targets — Google Drive, Dropbox, Nextcloud, SFTP, or a shared volume — beside the local copy that always runs. Run it during setup, and again to add, change, or disable a target.

- **What it changes:** `backup-config.json`.
- **Cost:** immediate; available at any status.
- **Repeat safety:** idempotent. Entries are saved even for targets left disabled, and disabling one keeps its credentials.
- **Google Drive and Dropbox take two passes** — submit once with app credentials to get a sign-in link, approve it, then paste the returned code back into the form. A fresh code wins over the prefilled refresh token, and a new Client ID or App Key clears the saved token and must come with its own secret.
- **Google ends the sign-in it gives a Google Cloud app still in Testing after 7 days.** When Google's token response carries `refresh_token_expires_in`, the result gives the date. Publishing the app needs a home page, a privacy policy link and an authorized domain on its Branding page; a logo or more than 10 authorized domains would also need Google's verification. The agent records a refused sign-in (`invalid_grant`, or Drive's `authError`) as `<target>: signin`, which the health check and the next submit both explain, the submit with a fresh sign-in link.
- **A Nextcloud on the LAN with a self-signed certificate** needs the trust toggle enabled. With it on, the snapshot stays encrypted, but anyone in between can read the app password and change or delete the backups.
- **An SFTP server's host key is pinned** (`sftp.knownHosts`, in `backup-config.json` and so in the StartOS backup). Saving the target scans the key and shows its fingerprint; a target saved before keys were pinned is pinned by the agent on its first connection. A different key afterwards fails that target as `sftp: hostkey`, at backup and at restore, and nothing is sent to it. Saving the target again re-scans when the host or port changed or that failure is current, which is how a rebuilt server's new key is accepted.
- **An SFTP folder path is resolved against the directory the server starts the login in** — the home directory on a stock OpenSSH server, the top of a share or of the chroot on a NAS or a chrooted account — which rclone reads from the server on connect.
- **A Nextcloud address is completed to `/remote.php/dav/files/USER/`**, where Nextcloud serves a user's files over WebDAV — a bare server address, the `/remote.php/dav/` interface the StartOS Nextcloud package exports, or `/remote.php/webdav` all become that, while an address already naming `/dav/files/` is kept as pasted.
- **A shared-volume target stores the volume id**, not the display name. The form lists only volumes Bark has read/write access to. The agent copies with rclone's local remote and refuses to write unless that id is a writable mountpoint, so a missing mount cannot look like a successful copy onto the container filesystem. CIFS shares cannot set modification times, so its rclone remote sets `no_set_modtime`. A volume whose kind is `local` is accepted, but it stays on this server's data drive and does not satisfy the Continuous Backup check. An attached drive (`disk`) or a network share (`network`) does. If the volume is offline, that target fails and the other targets still run. A restore waits until it has read this wallet's copy from an enabled shared volume.
- **What to do next:** wait for the Continuous Backup health check to report the new backup, then take a StartOS backup — the config is the pointer a restore needs.

### Back Up Now — Continuous Backups group

Forces an immediate snapshot and upload, even when neither the wallet nor the target settings changed since the last one.

- **When to run it:** only while the service is running.
- **Confirmation:** asked for before it runs.
- **What it changes:** ships a snapshot to every enabled target and updates the backup state. If any target fails, the action fails and names each failing target and why. It copies nothing, and says so, while a restore is waiting or before a wallet exists.
- **Repeat safety:** idempotent. It waits for an in-flight automatic backup before taking its snapshot.

## Tasks

Three, and they differ in whether they can come back.

| Task                | Severity    | Raised when                          | Cleared when                      |
| ------------------- | ----------- | ------------------------------------ | --------------------------------- |
| Set UI Password     | `critical`  | Any init that finds no password file | Set UI Password runs              |
| Backup Safety       | `critical`  | At install only                      | The acknowledgement is accepted   |
| Add a backup target | `important` | At install only                      | Configure Continuous Backups runs |

The password task is **reactive** — it is re-raised on any init that finds no password, so deleting the file brings the prompt back rather than leaving an unreachable service.

The two backup tasks are raised on install alone. That is deliberate: they are onboarding, and re-raising them every time a user changed their mind about a target would be nagging. The **Continuous Backup** health check is the ongoing indicator instead.

`critical` blocks the service from starting and suspends the ordinary controls, so a fresh install shows tasks and nothing else.

## Health Checks

Six checks, but only two are shown. The rest pass no display — they exist so a failing daemon restarts the service, not to be read.

| Check           | Displayed as        | Method                                |
| --------------- | ------------------- | ------------------------------------- |
| `nginx`         | "Web Interface"     | Port 8080 is listening                |
| `backup-status` | "Continuous Backup" | The backup configuration and state    |
| `barkd`         | — internal          | Port 4000 is listening                |
| `api`           | — internal          | Port 4001 is listening                |
| `backup-agent`  | — internal          | Always succeeds while the agent runs  |
| `log-cap`       | — internal          | Always succeeds while the capper runs |

**"Continuous Backup" reports failure when no external target is configured**, and that is a deliberate judgement rather than a fault. A local backup always runs, but recovering it depends on a manual StartOS backup, so it is likely stale exactly when it is needed — which for an Ark wallet risks funds received or moved since. The check says so in its message and points at the action. A shared volume counts as external only when it is granted read/write and its kind is an attached drive or a network share. A volume on this server's data drive, a missing grant, or a read-only grant does not.

With an external target configured, it reports the age of the last successful backup under the current settings. Until there is one, it lists the targets being copied to or reports the error for those settings. A failure can show when the last backup to all targets succeeded, even if it used earlier settings. With no wallet to copy, it stays idle. After a successful copy, transient failures have a half-hour grace period from the last success; a refused sign-in or changed SFTP host key is reported at once.

**While a restore is waiting, "Continuous Backup" says why.** It runs once the restore oneshot finishes, not once the backup agent does: a restore that holds keeps `barkd` (and so the agent) down, and the check is the only place the user sees which target it is waiting for.

A service restarting with no failing check displayed is one of the internal daemons; the service logs name it.

## Backups and Restore

**The wallet database is deliberately excluded from the StartOS backup**, and this is the most important thing to understand about this package.

A StartOS backup is point-in-time and stops the service, so it cannot capture a rolling wallet database safely — and for an Ark wallet a stale database is not an inconvenience, it is fund loss: every Ark or Lightning payment advances the wallet state, so restoring an old copy rolls the wallet back past payments it has already made.

So the two halves are split:

- **The backup agent ships the database continuously**, encrypted with a key derived from the seed, to every enabled target — plus, always, to an on-box local copy. It snapshots on start, when the database or `backup-config.json` changes, and on a periodic backstop. It ships when the wallet or settings have changed or a copy needs retrying. The agent records success for the settings it actually used only after the snapshot and freshness marker reach every target. On an external target the snapshot and its freshness marker sit at `<folder>/<wallet id>/`, the wallet id being an HMAC of the mnemonic, so wallets that share an account stay apart and the name tells the target nothing; the local copy stays at `/data/local-backups`. It never ships a database that holds no wallet, so a failed restore cannot overwrite the good copies. Each snapshot carries its own generation in a `startos_backup_gen` table; restore rejects a stamped snapshot older than the marker ranking it.
- **The StartOS backup keeps the small, static remainder**: the seed, the bearer token, the login password, the backup configuration, the freshness watermark, and the local snapshots.

Excluded from the StartOS backup: the database and its journals, backup status and scratch files, `barkd`'s debug log, and the session secret — the last so that a restore regenerates it and forces a clean re-login.

The watcher, Back Up Now and the restore oneshot serialize on `flock` over `/data/backup-agent.lock`, shared across their subcontainers.

**Restore pulls the newest copy, and refuses a stale one.** The post-restore hook sets a flag; on the next start, a oneshot fetches and decrypts the freshest snapshot from the configured targets — each target's wallet folder and, for copies made before wallets had one, its folder root — and writes the database _before_ `barkd` opens it. **It waits while any enabled target cannot be consulted**: an unreachable target, one presenting a different SFTP host key, or one returning an unreadable marker may hold the newest copy, so loading another could restore an older wallet. Only rclone's "nothing at that path" (exit 3 or 4) counts as a target holding no copy. A shared volume never does: on a mounted folder rclone reports an I/O or permission error the same way, and on a new server the user picks the volume again, so an enabled one holds the restore until this wallet's copy is read from it. The restore stays pending, and the error says to fix the target or disable it if it is gone for good. This also applies when a marker was read successfully but the snapshot download then fails with a transport, authentication, or host-key error: an earlier successful marker read does not authorize loading an older copy. A missing or damaged snapshot can still be skipped within the watermark bound. A copy counts only if it decrypts to sound SQLite holding the `bark_properties` row `barkd` needs to open it, so a target serving an empty or damaged copy is skipped for the next-freshest. A restore that loads nothing stays pending and runs again on the next start, first discarding the bare database `barkd` creates when it starts without one. Every candidate, including a fallback, must meet the restored watermark — by its marker to be tried, and by the generation inside the snapshot to be loaded; an older or undated copy is **refused** rather than reverting the wallet. A stamped snapshot older than the marker ranking it is skipped. A folder-root copy that fails to decrypt is another wallet's, from before wallets had folders, and is skipped; any other failure there holds the restore. Copies from before snapshots carried a generation are judged by their marker, and only while the restored watermark predates that too; undated copies remain eligible only when no watermark was restored. Independent targets can supply a current copy when another is rolled back or damaged.

If no usable snapshot can be loaded, `barkd` exits with `failed to read properties` and the web UI cannot start. The mnemonic alone does not trigger automatic seed recovery in this package; restore stays pending for a later start.

**Two things must both be kept**: the recovery phrase, which decrypts every snapshot and cannot be recovered from anything else, and a current StartOS backup, which holds _where_ the snapshots live and the credentials to fetch them.

## Limitations and Differences

1. **Mainnet only.** The Ark server, chain source, and network are compiled in; signet and regtest are not selectable.
2. **The wallet database is not in the StartOS backup**, by design. A restore needs a usable wallet snapshot; it does not automatically recover from the seed alone.
3. **A local-only backup is reported as a failing health check.** It is a floor, not protection — it does not survive losing the server.
4. **The wallet is created or imported through the web app**, not through a StartOS action, so the recovery phrase is only ever handled in the browser and never passes through a StartOS action result.
5. **Rotating the login password signs out every session**, unavoidably.
6. **There is no configuration form.** Changing the Ark server or network means editing the package source and rebuilding.
7. **A rolled-back backup target is refused, not merged.** The service will ask for a current copy rather than load an older one.
8. **A restore waits for every enabled target.** One that is down holds the restore until it is back or disabled.
9. **One server per wallet.** Backups assume a single writer: running the same wallet on two servers at once, or rolling a target back from its own backup, is unsupported, and either can leave a target holding a copy that is not the newest.
10. **A snapshot newer than the last StartOS backup can be replayed undetected** by whoever controls a target: the watermark only knows what that backup recorded. Two independent targets bound this.
11. **A shared-volume target needs the user on every restore.** Uninstalling Bark removes its grants, so the volume has to be granted again. A volume added on a new server, or restored from a StartOS backup, has a new id and has to be chosen again as well, with the same folder. The snapshots live on the volume, not inside Bark's StartOS backup.

---

## Quick Reference for AI Consumers

```yaml
package_id: bark-web # note: the title is "Bark Wallet"
image: built from ./bark.Dockerfile
architectures:
  - x86_64
  - aarch64
subcontainers:
  - barkd-sub # the wallet daemon
  - api-sub # login gate and barkd proxy
  - nginx-sub # serves the app
  - backup-agent-sub # continuous backup
  - restore-pull-sub # restore snapshot pull
volumes:
  main: /data
shared_volumes: true # selected backup volume mounted at /mnt/shared-volumes/<id>
file_models:
  - ui_password
  - backup-config.json
  - .bark/.backup-state.json
  - startupFlags.json
startos_managed_env_vars: # all passed to the api daemon
  - PORT
  - HOST
  - WALLET_DIR
  - WALLET_DATA_PATH
  - BARKD_URL
  - ARK_SERVER
  - CHAIN_SOURCE
  - BARK_NETWORK
  - UI_AUTH
  - UI_PASSWORD_FILE
  - UI_SESSION_SECRET_FILE
dependencies: []
interfaces:
  ui: { type: ui, port: 8080 } # 4000 and 4001 are loopback-only
actions:
  - set-ui-password
  - configure-backup
  - accept-backup-risk
  - backup-now
tasks:
  - { action: set-ui-password, severity: critical } # reactive
  - { action: accept-backup-risk, severity: critical } # install only
  - { action: configure-backup, severity: important } # install only
health_checks:
  - nginx # displayed "Web Interface"
  - backup-status # displayed "Continuous Backup"
  - barkd # internal
  - api # internal
  - backup-agent # internal
  - log-cap # internal
```
