import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { backupStateSubpath } from '../utils'

// Runtime status written by backup-agent.sh and read by the `backup-status`
// health check. Excluded from the native StartOS backup so it never travels
// stale into a restore. Timestamps are epoch seconds.
export const backupStateShape = z.looseObject({
  lastSuccess: z.number().nullable().catch(null),
  lastError: z.string().nullable().catch(null),
  lastHash: z.string().nullable().catch(null),
  // Each outcome identifies the settings actually used for it.
  lastSuccessConfigSha256: z.string().nullable().catch(null),
  lastErrorConfigSha256: z.string().nullable().catch(null),
})

export type BackupStateJson = z.infer<typeof backupStateShape>

export const backupStateJson = FileHelper.json(
  { base: sdk.volumes.main, subpath: backupStateSubpath },
  backupStateShape,
)

export function backupErrorForConfig(
  state: BackupStateJson | null,
  configSha256: string,
) {
  return state?.lastErrorConfigSha256 === configSha256 ? state.lastError : null
}
