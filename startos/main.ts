import type { healthFns } from '@start9labs/start-sdk'
import { T } from '@start9labs/start-sdk'
import { access } from 'node:fs/promises'
import {
  backupConfigJson,
  readBackupConfigSnapshot,
} from './fileModels/backupConfig.json'
import {
  backupErrorForConfig,
  backupStateJson,
} from './fileModels/backupState.json'
import { startupFlagsJson } from './fileModels/startupFlags.json'
import { uiPasswordFile } from './fileModels/uiPassword'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  apiPort,
  arkServer,
  backupAgentScript,
  barkdPort,
  barkNetwork,
  capDebugLogScript,
  chainSource,
  describeBackupError,
  mnemonicSubpath,
  needsUser,
  PROVIDER_NAMES,
  sharedVolumeIsOffBox,
  tryMountBackupVolume,
  uiPasswordPath,
  uiSessionSecretPath,
  uiPort,
  VALID_PROVIDERS,
  walletDataPath,
  walletDbSubpath,
  walletDir,
} from './utils'

function ago(seconds: number): string {
  if (seconds < 90) return `${seconds}s`
  if (seconds < 5400) return `${Math.round(seconds / 60)}m`
  if (seconds < 172800) return `${Math.round(seconds / 3600)}h`
  return `${Math.round(seconds / 86400)}d`
}

function dataMounts() {
  return sdk.Mounts.of().mountVolume({
    volume: sdk.volumes.main,
    subpath: null,
    mountpoint: '/data',
    readonly: false,
  })
}

async function continuousBackupStatus(
  effects: T.Effects,
): Promise<healthFns.HealthCheckResult> {
  const state = await backupStateJson
    .read()
    .once()
    .catch(() => null)
  const saved = await readBackupConfigSnapshot()
  const grants = await sdk.getSharedVolumes(effects).once()
  const shared = saved?.config.sharedVolume
  const sharedGrant = grants.find((item) => item.id === shared?.volumeId)
  const enabled = VALID_PROVIDERS.filter((provider) =>
    provider === 'shared'
      ? !!shared?.enabled
      : !!saved?.config[provider]?.enabled,
  )
  const offBox = enabled.filter(
    (provider) =>
      provider !== 'shared' ||
      (!!sharedGrant &&
        !sharedGrant.readonly &&
        sharedVolumeIsOffBox(sharedGrant.kind)),
  )
  const error = saved ? backupErrorForConfig(state, saved.digest) : null
  const restoring = await startupFlagsJson
    .read((f) => f.pendingRestore)
    .once()
    .catch(() => false)
  if (restoring)
    return {
      result: 'failure',
      message: error
        ? i18n('Restore is waiting: ${error}', {
            error: describeBackupError(error),
          })
        : i18n(
            'Restore is waiting: no wallet snapshot could be loaded yet. Restart the service once a backup target holding one is reachable.',
          ),
    }

  // A local backup always runs, but recovering it depends on a manual
  // StartOS backup, so it's likely stale when you need it. Only an
  // off-box target stays current — no external target => failing.
  if (!saved || !offBox.length)
    return {
      result: 'failure',
      message:
        shared?.enabled && !sharedGrant
          ? i18n(
              'The selected shared volume is not granted to Bark. Grant it read/write under Shared Volumes, then save Configure Continuous Backups again.',
            )
          : shared?.enabled && sharedGrant?.readonly
            ? i18n(
                'The selected shared volume is granted read-only. Continuous backups need read/write.',
              )
            : shared?.enabled && sharedGrant?.kind === 'local'
              ? i18n(
                  'The selected shared volume is on this server’s data drive, so the continuous backup still stays on this server only. Use an attached drive or a network share, or add Google Drive, Dropbox, Nextcloud, or SFTP.',
                )
              : i18n(
                  'No external target. The continuous backup stays on this server only, recoverable only from a StartOS backup you take manually — likely stale when you need it, risking Ark/Lightning funds received or moved since. Add an external target under Actions → Continuous Backups.',
                ),
    }

  const age =
    state?.lastSuccess != null
      ? Math.floor(Date.now() / 1000) - state.lastSuccess
      : null
  const copied = state?.lastSuccessConfigSha256 === saved.digest
  if (error && (!copied || age === null || age > 1800 || needsUser(error))) {
    const detail = describeBackupError(error)
    return {
      result: 'failure',
      message:
        age === null
          ? i18n('Backup has not succeeded yet: ${error}', { error: detail })
          : i18n('Backups are failing — last success ${age} ago: ${error}', {
              age: ago(age),
              error: detail,
            }),
    }
  }
  if (copied && age !== null)
    return {
      result: 'success',
      message: i18n('Last backup ${age} ago', { age: ago(age) }),
    }

  const hasWalletFiles = await Promise.all(
    [walletDbSubpath, mnemonicSubpath].map((path) =>
      access(sdk.volumes.main.subpath(path)),
    ),
  ).then(
    () => true,
    () => false,
  )
  return hasWalletFiles
    ? {
        result: 'loading',
        message: i18n('Copying the wallet backup to ${targets}…', {
          targets: enabled.map((p) => PROVIDER_NAMES[p]).join(', '),
        }),
      }
    : {
        result: 'disabled',
        message: i18n(
          'No wallet to back up yet. It is copied as soon as one is created.',
        ),
      }
}

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Bark Wallet!'))

  // Re-run (restarting the API) whenever the UI password changes, so a rotate
  // takes effect and drops existing sessions.
  await uiPasswordFile.read().const(effects)

  return sdk.Daemons.dynamic(effects, async ({ effects }) => {
    // Grant changes refresh the containers that mount a shared volume.
    // Unrelated daemons stay up.
    const grants = await sdk.getSharedVolumes(effects).const()
    const backupCfg = await backupConfigJson
      .read()
      .const(effects)
      .catch(() => null)
    const shared = backupCfg?.sharedVolume
    const volumeId = shared?.enabled ? shared.volumeId : ''
    const grant = grants.find((item) => item.id === volumeId)
    const mountUses = {
      volumeId,
      granted: !!grant,
      readonly: grant?.readonly ?? null,
    }

    const mounts = dataMounts()

    const barkdSub = sdk.SubContainer.of(
      effects,
      { imageId: 'bark' },
      mounts,
      'barkd-sub',
    )

    return sdk.Daemons.of(effects)
      .addOneshot('init-data', {
        subcontainer: barkdSub,
        exec: { command: ['mkdir', '-p', walletDir] },
        requires: [],
      })
      .addOneshot('restore-pull', {
        // On a restore (pendingRestore flag), fetch + decrypt the latest external
        // wallet snapshot and write db.sqlite BEFORE barkd opens the database.
        // No-ops on a normal start or when no target is configured.
        subcontainer: sdk.SubContainer.of(
          effects,
          { imageId: 'bark' },
          mounts,
          'restore-pull-sub',
        ),
        exec: {
          fn: async (sub) => {
            await tryMountBackupVolume(sub, volumeId, grants)
            return { command: ['sh', backupAgentScript, '--restore'] }
          },
        },
        uses: mountUses,
        requires: ['init-data'],
      })
      .addDaemon('barkd', {
        subcontainer: barkdSub,
        exec: {
          command: [
            'barkd',
            '--port',
            String(barkdPort),
            '--host',
            '127.0.0.1',
            '--datadir',
            walletDir,
            // The embedded UI logs a bearer-token URL at startup.
            '--no-ui',
            // barkd 0.5.0 made GET /api/v1/wallet/mnemonic opt-in, 404 by
            // default. The wallet's Settings screen is the only place a user can
            // read the phrase after onboarding — a wallet created before
            // bark-web 0.8.0 was generated for them and never displayed one, the
            // create flow lets them skip the confirmation step, and an imported
            // wallet never shows it at all. From bark-web 0.7.2 the endpoint is
            // reachable only through the API's session-guarded POST
            // /api/reveal-mnemonic, on a daemon bound to loopback behind a
            // bearer token.
            '--expose-mnemonic',
          ],
        },
        ready: {
          display: null,
          fn: () =>
            sdk.healthCheck.checkPortListening(effects, barkdPort, {
              successMessage: 'The wallet daemon is ready',
              errorMessage: 'The wallet daemon is starting',
            }),
        },
        requires: ['restore-pull'],
      })
      .addDaemon('api', {
        subcontainer: sdk.SubContainer.of(
          effects,
          { imageId: 'bark' },
          mounts,
          'api-sub',
        ),
        exec: {
          command: ['sh', '-c', 'cd /app/api && exec node dist/index.js'],
          env: {
            PORT: String(apiPort),
            HOST: '127.0.0.1',
            WALLET_DIR: walletDir,
            WALLET_DATA_PATH: walletDataPath,
            BARKD_URL: `http://127.0.0.1:${barkdPort}`,
            ARK_SERVER: arkServer,
            CHAIN_SOURCE: chainSource,
            BARK_NETWORK: barkNetwork,
            UI_AUTH: 'true',
            UI_PASSWORD_FILE: uiPasswordPath,
            UI_SESSION_SECRET_FILE: uiSessionSecretPath,
          },
        },
        ready: {
          display: null,
          fn: () =>
            sdk.healthCheck.checkPortListening(effects, apiPort, {
              successMessage: 'The API is ready',
              errorMessage: 'The API is starting',
            }),
        },
        requires: ['barkd'],
      })
      .addDaemon('nginx', {
        subcontainer: sdk.SubContainer.of(
          effects,
          { imageId: 'bark' },
          null,
          'nginx-sub',
        ),
        exec: { command: ['nginx', '-g', 'daemon off;'] },
        ready: {
          display: i18n('Web Interface'),
          fn: () =>
            sdk.healthCheck.checkPortListening(effects, uiPort, {
              successMessage: i18n('The web interface is ready'),
              errorMessage: i18n('The web interface is not ready'),
            }),
        },
        requires: ['api'],
      })
      .addDaemon('log-cap', {
        // barkd appends to .bark/debug.log and never rotates it, so the file
        // grows without bound and rides along in the native backup unless
        // something bounds it here.
        subcontainer: barkdSub,
        exec: { command: ['sh', '-c', capDebugLogScript] },
        ready: {
          display: null,
          fn: async () => ({ result: 'success', message: 'Active' }),
        },
        requires: ['barkd'],
      })
      .addDaemon('backup-agent', {
        // Watches db.sqlite, snapshots on change (+ a periodic backstop),
        // encrypts with a seed-derived key, and ships to the configured targets.
        subcontainer: sdk.SubContainer.of(
          effects,
          { imageId: 'bark' },
          mounts,
          'backup-agent-sub',
        ),
        exec: {
          fn: async (sub) => {
            await tryMountBackupVolume(sub, volumeId, grants)
            return { command: ['sh', backupAgentScript] }
          },
        },
        uses: mountUses,
        ready: {
          display: null,
          fn: async () => ({ result: 'success', message: 'Active' }),
        },
        requires: ['barkd'],
      })
      .addHealthCheck('backup-status', {
        ready: {
          display: i18n('Continuous Backup'),
          fn: () => continuousBackupStatus(effects),
        },
        // Not backup-agent: a waiting restore keeps barkd, and so the agent, down.
        requires: ['restore-pull'],
      })
  })
})
