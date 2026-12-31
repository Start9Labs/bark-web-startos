import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { backupConfigJson } from '../fileModels/backupConfig.json'
import {
  backupAgentScript,
  describeBackupError,
  tryMountBackupVolume,
} from '../utils'

export const backupNow = sdk.Action.withoutInput(
  'backup-now',

  async ({ effects }) => ({
    name: i18n('Back Up Now'),
    description: i18n(
      'Immediately snapshot, encrypt, and ship the wallet database to the local backup and any configured external targets.',
    ),
    warning: i18n(
      'Uploads a fresh encrypted snapshot of the wallet database to the local backup and every enabled external target, replacing the copy each one holds.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Continuous Backups'),
    visibility: 'enabled',
  }),

  async ({ effects }) => {
    const res = await sdk.SubContainer.withTemp(
      effects,
      { imageId: 'bark' },
      sdk.Mounts.of().mountVolume({
        volume: sdk.volumes.main,
        subpath: null,
        mountpoint: '/data',
        readonly: false,
      }),
      'backup-now',
      async (sub) => {
        const cfg = await backupConfigJson
          .read()
          .once()
          .catch(() => null)
        const shared = cfg?.sharedVolume
        if (shared?.enabled) {
          const grants = await sdk.getSharedVolumes(effects).once()
          await tryMountBackupVolume(sub, shared.volumeId, grants)
        }
        return sub.exec(['sh', backupAgentScript, '--once'], { timeout: null })
      },
    )

    if (res.exitCode === 4)
      throw new Error(
        i18n(
          'A restore is waiting, so nothing was backed up. The Continuous Backup health check says what it is waiting for.',
        ),
      )
    if (res.exitCode === 3)
      throw new Error(i18n('There is no wallet to back up yet.'))
    if (res.exitCode !== 0) {
      // backup-agent.sh logs this line for the run's own target failures.
      const error = String(res.stderr).match(
        /backup targets failing — (.+)$/m,
      )?.[1]
      if (error)
        throw new Error(
          i18n('The backup failed: ${error}', {
            error: describeBackupError(error),
          }),
        )
      throw new Error(
        i18n('Backup run failed (exit ${code}): ${output}', {
          code: String(res.exitCode),
          output: String(res.stderr || res.stdout),
        }),
      )
    }

    return {
      version: '1',
      title: i18n('Backup Triggered'),
      message: i18n('Every target now holds a current copy of the wallet.'),
      result: null,
    }
  },
)
