import { T } from '@start9labs/start-sdk'
import { i18n } from './i18n'
import { sdk } from './sdk'

export const uiPort = 8080
export const apiPort = 4001
export const barkdPort = 4000

const walletSubpath = '.bark'
export const walletDir = `/data/${walletSubpath}`
// Display-only path shown in the wallet's backup-reminder UI; must match walletDir.
export const walletDataPath = `${walletDir}/`
// UI-auth files live at the volume ROOT, not inside walletDir. barkd treats its
// datadir (/data/.bark) as wallet-owned and aborts wallet creation if it finds
// any unrecognized file there ("Datadir has unexpected contents"). Keeping these
// under /data (a sibling of .bark) leaves the datadir clean for barkd. The
// password path must match the uiPasswordFile file model's subpath.
export const uiPasswordPath = `/data/ui_password`
export const uiSessionSecretPath = `/data/ui_session_secret`

// Continuous-backup paths. The shell agent (backup-agent.sh) hardcodes the
// matching absolute paths — keep the two in sync.
export const walletDbSubpath = `${walletSubpath}/db.sqlite`
export const mnemonicSubpath = `${walletSubpath}/mnemonic`
export const walletDb = `/data/${walletDbSubpath}`
export const mnemonicPath = `/data/${mnemonicSubpath}`

// barkd's own debug log. From bark 0.6.2 the file logger shares the terminal
// logger's level (Info by default, raised by BARK_LOG), and --no-logfile turns
// it off entirely — but nothing upstream rotates or bounds the file, and the
// wallet's Settings screen downloads it, so it is capped here rather than
// disabled.
export const debugLogPath = `${walletDir}/debug.log`
export const debugLogMaxBytes = 64 * 1024 * 1024

// barkd holds debug.log open with O_APPEND, so truncating in place is safe:
// the next write lands at offset 0 rather than leaving a sparse hole, and barkd
// never has to be restarted to reclaim the space.
export const capDebugLogScript = `
set -eu
while :; do
  if [ -f ${debugLogPath} ] && [ "$(stat -c %s ${debugLogPath})" -gt ${debugLogMaxBytes} ]; then
    : > ${debugLogPath}
  fi
  sleep 15
done
`
export const backupConfigSubpath = 'backup-config.json' // /data/backup-config.json
export const startupFlagsSubpath = 'startupFlags.json' // /data/startupFlags.json
export const backupStateSubpath = `${walletSubpath}/.backup-state.json`
export const backupStateTempSubpath = '.backup-state.json.tmp'
export const backupAgentScript = '/usr/local/bin/backup-agent.sh'
export const backupFolderDefault = 'bark-backups'
// Shared-volume backups mount here, keyed by the stable volume id. The path is
// on the subcontainer filesystem, not under /data: a directory left on the
// package volume would survive a missing mount and accept writes that never
// reach the shared source. backup-agent.sh hardcodes the same root.
export const sharedVolumeMountRoot = '/mnt/shared-volumes'
export const sharedVolumeIdPattern = /^[A-Z2-7]{32}$/

export function sharedVolumeMountpoint(volumeId: string): string {
  return `${sharedVolumeMountRoot}/${volumeId}`
}

// A folder on the server's data drive dies with the server. An attached drive
// or a network share is the off-box case the continuous backup is for.
export function sharedVolumeIsOffBox(kind: string | undefined): boolean {
  return kind === 'disk' || kind === 'network'
}

export function sharedVolumePathError(path: string): boolean {
  if (!path || path.startsWith('/') || path.includes('\\')) return true
  return path
    .split('/')
    .some((part) => part === '' || part === '.' || part === '..')
}

// Optional mount: an offline volume must not stop the local copy or the other
// targets. A missing or read-only grant is left unmounted so the agent fails
// this target. Authorization and path errors still reject.
export async function tryMountBackupVolume(
  sub: {
    tryMountSharedVolume: (options: {
      id: string
      mountpoint: string
      subpath: null
      readonly: boolean
    }) => Promise<T.SharedVolumeMountResult>
  },
  volumeId: string | undefined,
  grants: T.GrantedSharedVolume[],
) {
  if (!volumeId || !sharedVolumeIdPattern.test(volumeId)) return
  const grant = grants.find((item) => item.id === volumeId)
  if (!grant || grant.readonly) return
  await sub.tryMountSharedVolume({
    id: grant.id,
    mountpoint: sharedVolumeMountpoint(grant.id),
    subpath: null,
    readonly: false,
  })
}

// External storage targets. The always-on local backup is handled by the agent,
// not configured.
export const PROVIDER_NAMES = {
  gdrive: 'Google Drive',
  dropbox: 'Dropbox',
  nextcloud: 'Nextcloud',
  sftp: 'SFTP',
  shared: 'Shared Volume',
}
type BackupProvider = keyof typeof PROVIDER_NAMES
export const VALID_PROVIDERS = Object.keys(PROVIDER_NAMES) as BackupProvider[]

// backup-agent.sh joins one "<target>: <reason>" per failing target with "; ".
// A refused sign-in or a changed SFTP host key never clears on its own.
export const needsUser = (error: string | null | undefined) =>
  refusedSignins(error).length > 0 ||
  (error ?? '').split('; ').includes('sftp: hostkey')

export const refusedSignins = (error: string | null | undefined) =>
  (error ?? '')
    .split('; ')
    .flatMap((part) =>
      part.endsWith(': signin') ? [part.slice(0, -': signin'.length)] : [],
    )

export const describeBackupError = (error: string) =>
  error
    .split('; ')
    .map((part) =>
      part === 'gdrive: signin'
        ? i18n(
            'Google Drive: Google refused the saved sign-in. Sign in again in Configure Continuous Backups. While the Google Cloud app is in Testing, Google ends every sign-in after 7 days; publishing the app stops that.',
          )
        : part === 'dropbox: signin'
          ? i18n(
              'Dropbox: the saved sign-in was refused. Sign in again in Configure Continuous Backups.',
            )
          : part === 'sftp: hostkey'
            ? i18n(
                'SFTP: the server presented a different host key than the one saved, so nothing was sent to it. If the server was rebuilt or its key was changed on purpose, save the SFTP target again in Configure Continuous Backups to accept the new key.',
              )
            : part === 'shared: volume unavailable'
              ? i18n(
                  'Shared Volume: the selected volume is not mounted. Check that it is granted read/write, online, and writable.',
                )
              : part === 'shared: folder path is invalid'
                ? i18n(
                    'Shared Volume: the folder path must stay inside the volume. Use a relative path with no leading slash and no .. segments.',
                  )
                : part,
    )
    .join('; ')

// Nextcloud serves a user's files over WebDAV at /remote.php/dav/files/USER/,
// a form neither its UI nor StartOS's Nextcloud interface shows.
export function nextcloudDavUrl(address: string, user: string): string {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    throw new Error(i18n('Nextcloud: that is not a valid address.'))
  }
  if (!user || /\/dav\/files\/[^/]+/.test(url.pathname)) return address
  const base = url.pathname
    .replace(/\/+$/, '')
    .replace(/\/(remote\.php\/(dav|webdav)|index\.php.*|apps\/.*)$/, '')
  return `${url.origin}${base}/remote.php/dav/files/${encodeURIComponent(user)}/`
}
// Always-on local backup: an on-box rclone `local` remote (managed by
// backup-agent.sh, not user-configurable). It lives on the main volume so it IS
// included in the native StartOS backup (rides along with everything else), and
// on restore it's just another target under the same freshness guard — never
// authoritative over a fresher off-box copy. Same-box, so it does NOT survive
// losing this server; an external target is required for true recoverability.
export const localBackupPath = '/data/local-backups'

export const arkServer = 'https://ark.second.tech'
export const chainSource = 'https://mempool.second.tech/api'
export const barkNetwork = 'mainnet'
