# Updating the upstream version

This package pins three upstream artifacts in `bark.Dockerfile`:

- **`bark-web`** — the frontend GUI and its API proxy, built from a git tag (`BARK_WEB_VERSION`) checked against its commit (`BARK_WEB_COMMIT`).
- **`barkd`** — the wallet daemon, fetched as a release binary with a pinned SHA-256 (`BARK_VERSION`).
- **`rclone`** — the backup agent's transfer tool, fetched as a release `.deb` with a pinned SHA-256 (`RCLONE_VERSION`). It moves on its own cadence, independent of the two above.

`bark-web` and `barkd` are versioned independently. Keep `BARK_VERSION` aligned with the daemon release that the `bark-web` tag pins in `.env.mainnet` and `docker/checksums.env`. The bundled `@secondts/barkd` JS client can be a patch ahead of that binary — client 0.7.2 is generated from daemon 0.7.1's spec — so the client version alone does not select the daemon artifact.

The client is generated from the daemon's OpenAPI spec. Only move the daemon ahead of bark-web's own pin when `bark-rest/openapi.json` is unchanged between the two daemon tags apart from its `version` string:

```sh
curl -s 'https://gitlab.com/api/v4/projects/ark-bitcoin%2Fbark/repository/compare?from=bark-<old>&to=bark-<new>' \
  | jq -r '.diffs[] | select(.new_path=="bark-rest/openapi.json") | .diff'
```

## Determining the upstream versions

- **bark-web** ([ark-bitcoin/bark-web](https://gitlab.com/ark-bitcoin/bark-web)) — recent published releases:

  ```sh
  curl -fsSL 'https://gitlab.com/api/v4/projects/ark-bitcoin%2Fbark-web/releases?order_by=released_at&sort=desc&per_page=10' \
    | jq -r '.[].tag_name'
  ```

  Compare stable releases by the `version` in each tag's `package.json` and confirm it matches the `CHANGELOG.md` heading. Do not sort by tag name: `v0.132.0` is release 0.13.0. Use the release version for the package and the exact tag without its leading `v` for `BARK_WEB_VERSION`.

  Confirm the paired daemon release in that tag's `.env.mainnet` and `docker/checksums.env`. Also record the bundled client version from `package-lock.json` under `node_modules/@secondts/barkd`; a patch difference is expected when upstream pins one.

- **barkd** ([ark-bitcoin/bark](https://gitlab.com/ark-bitcoin/bark)) — release tags are named `bark-<version>`:

  ```sh
  curl -s 'https://gitlab.com/api/v4/projects/ark-bitcoin%2Fbark/releases?per_page=5' | jq -r '.[].tag_name'
  ```

- **rclone** ([rclone/rclone](https://github.com/rclone/rclone)) — latest stable release:

  ```sh
  curl -s https://downloads.rclone.org/version.txt
  ```

## Applying the bump

1. In `bark.Dockerfile`, update the `ARG BARK_WEB_VERSION` and `ARG BARK_VERSION` defaults, and set `ARG BARK_WEB_COMMIT` to the commit the new tag names (the build fails if they disagree):

   ```sh
   git ls-remote https://gitlab.com/ark-bitcoin/bark-web.git 'refs/tags/<tag>' 'refs/tags/<tag>^{}'
   ```

   For an annotated tag, use the `^{}` line: that is the commit.

2. Refresh the pinned daemon checksums from the release `SHA256SUMS`:

   ```sh
   curl -fsSL "https://gitlab.com/ark-bitcoin/bark/-/releases/bark-<version>/downloads/SHA256SUMS" \
     | grep -E 'barkd-<version>-linux-(x86_64|arm64)'
   ```

   Put the `x86_64` hash in `BARKD_SHA256_AMD64` and the `arm64` hash in `BARKD_SHA256_ARM64`.

3. For rclone, update `ARG RCLONE_VERSION` and refresh both checksums from the release `SHA256SUMS`:

   ```sh
   curl -fsSL "https://downloads.rclone.org/v<version>/SHA256SUMS" | grep -E 'linux-(amd64|arm64)\.deb'
   ```

   Put the `amd64` hash in `RCLONE_SHA256_AMD64` and the `arm64` hash in `RCLONE_SHA256_ARM64`.

4. Confirm the new `barkd` still opens a wallet from the `bark_properties` table. `wallet_state` in `backup-agent.sh` counts a database as a wallet only by that row, so a rename stops every backup and restore:

   ```sh
   curl -fsSL "https://gitlab.com/ark-bitcoin/bark/-/raw/bark-<version>/bark/src/persist/sqlite/query.rs" \
     | grep 'FROM bark_properties'
   ```
