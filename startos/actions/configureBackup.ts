import { T } from '@start9labs/start-sdk'
import * as https from 'https'
import { URLSearchParams } from 'url'
import {
  backupConfigJson,
  readBackupConfigSnapshot,
} from '../fileModels/backupConfig.json'
import {
  backupErrorForConfig,
  backupStateJson,
} from '../fileModels/backupState.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  backupFolderDefault,
  nextcloudDavUrl,
  PROVIDER_NAMES,
  refusedSignins,
  sharedVolumePathError,
  VALID_PROVIDERS,
} from '../utils'

// Unlike LND's channel.backup (which LND pre-encrypts with the seed), the Bark
// wallet DB is plaintext, so the backup-agent encrypts each snapshot with a key
// derived from the wallet mnemonic before egress — the target only ever sees
// ciphertext.
//
// This action stores each target's settings VERBATIM (plaintext) in the
// structured backup-config.json. The backup-agent obscures passwords with
// `rclone obscure` when it writes rclone.conf, so nothing here has to reproduce
// or round-trip rclone's obscure format. See fileModels/backupConfig.json.ts.

function rejectOnion(addr: string, label: string): void {
  if (addr.includes('.onion'))
    throw new Error(
      i18n(
        '${label}: .onion (Tor) targets are not supported in this version. Use a clearnet address.',
        { label },
      ),
    )
}

// A loopback address points at this server itself — a backup that lives on this
// same box won't survive losing it (the disaster backups exist for), so reject
// the obvious cases. (We can't reliably detect a same-box service behind its own
// LAN/.local address, so the action warning covers that.)
function rejectLoopback(addr: string, label: string): void {
  const a = addr.toLowerCase()
  if (
    a.includes('localhost') ||
    a.includes('127.0.0.1') ||
    a.includes('::1') ||
    a.includes('0.0.0.0')
  )
    throw new Error(
      i18n(
        "${label}: that address points at this server itself. A backup stored on this same box won't survive losing it — point at a target on a different machine.",
        { label },
      ),
    )
}

function generateGoogleAuthUrl(clientId: string): string {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: 'http://localhost',
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive',
    access_type: 'offline',
    prompt: 'consent',
  }).toString()}`
}

// Dropbox uses the same "approve in a browser, paste the code" flow as Google.
// No redirect_uri: Dropbox then DISPLAYS the code on-screen (so nothing has to
// be whitelisted), and the token exchange below likewise omits redirect_uri to
// match. token_access_type=offline is what makes Dropbox return a refresh token.
function generateDropboxAuthUrl(clientId: string): string {
  return `https://www.dropbox.com/oauth2/authorize?${new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    token_access_type: 'offline',
  }).toString()}`
}

// Normalize a pasted OAuth authorization code. When copied out of a redirect
// URL the code is URL-encoded (Google's look like `4%2F0Ad…`), and pasting that
// verbatim used to require hand-editing `%2F`→`/`. Accept a full redirect URL,
// a bare `code=…` fragment, or the raw code, and decode it once.
function extractAuthCode(raw: string): string {
  let code = (raw || '').trim()
  const m = code.match(/[?&]code=([^&\s]+)/) || code.match(/^code=([^&\s]+)/)
  if (m) code = m[1]
  try {
    code = decodeURIComponent(code)
  } catch {
    // not valid percent-encoding — keep the raw value
  }
  return code
}

function httpsPostJson(
  hostname: string,
  path: string,
  body: string,
  headers: Record<string, string>,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname,
        path,
        method: 'POST',
        headers: { 'Content-Length': Buffer.byteLength(body), ...headers },
      },
      (res) => {
        let data = ''
        res.on('data', (c) => (data += c))
        res.on('end', () => {
          if (res.statusCode !== 200)
            reject(
              new Error(
                i18n('${host} responded ${status}: ${body}', {
                  host: hostname,
                  status: String(res.statusCode),
                  body: data,
                }),
              ),
            )
          else
            try {
              resolve(JSON.parse(data))
            } catch {
              reject(
                new Error(
                  i18n('Could not parse response from ${host}: ${body}', {
                    host: hostname,
                    body: data,
                  }),
                ),
              )
            }
        })
      },
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

// Exchange a fresh authorization code for an rclone token JSON (holds the
// refresh token rclone uses to mint access tokens). Runs only when a target is
// being enabled with a new code.
async function exchangeGoogleCode(
  clientId: string,
  clientSecret: string,
  authCodeRaw: string,
) {
  const r = await httpsPostJson(
    'oauth2.googleapis.com',
    '/token',
    new URLSearchParams({
      code: extractAuthCode(authCodeRaw),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: 'http://localhost',
      grant_type: 'authorization_code',
    }).toString(),
    { 'Content-Type': 'application/x-www-form-urlencoded' },
  ).catch((e: Error) => {
    throw /"invalid_client"/.test(e.message)
      ? new Error(
          i18n(
            'Google rejected this Client ID and Client Secret. Copy both again from the same client in Google Cloud.',
          ),
        )
      : e
  })
  if (!r.access_token || !r.refresh_token)
    throw new Error(
      i18n(
        'Google did not return valid tokens. Re-copy the full authorization code.',
      ),
    )
  return {
    token: JSON.stringify({
      access_token: r.access_token,
      token_type: r.token_type || 'Bearer',
      refresh_token: r.refresh_token,
      expiry: new Date(Date.now() + r.expires_in * 1000).toISOString(),
    }),
    // Google sends this only for a time-limited grant, as an app in Testing gets.
    signinEnds: r.refresh_token_expires_in
      ? new Date(Date.now() + r.refresh_token_expires_in * 1000)
      : null,
  }
}

async function exchangeDropboxCode(
  clientId: string,
  clientSecret: string,
  authCodeRaw: string,
): Promise<string> {
  const r = await httpsPostJson(
    'api.dropboxapi.com',
    '/oauth2/token',
    new URLSearchParams({
      code: extractAuthCode(authCodeRaw),
      grant_type: 'authorization_code',
    }).toString(),
    {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  )
  if (!r.refresh_token)
    throw new Error(
      i18n(
        'Dropbox did not return a refresh token — the code may have expired or already been used. Approve the app in the browser and paste the fresh code it shows.',
      ),
    )
  return `{"access_token":"${r.access_token}","token_type":"bearer","refresh_token":"${r.refresh_token}","expiry":"${new Date(Date.now() + r.expires_in * 1000).toISOString()}"}`
}

// Build a DUMMY-access-token rclone token JSON from a bare refresh token. rclone
// refreshes the (expired) access token on first use, so only the refresh token
// needs to be real.
function tokenFromRefresh(refreshToken: string, google: boolean): string {
  return google
    ? JSON.stringify({
        access_token: 'DUMMY',
        token_type: 'Bearer',
        refresh_token: refreshToken,
        expiry: '2020-01-01T00:00:00Z',
      })
    : `{"access_token":"DUMMY","token_type":"bearer","refresh_token":"${refreshToken}","expiry":"2020-01-01T00:00:00Z"}`
}

// Normalize a pasted OpenSSH private key into the single-line, `\n`-escaped form
// rclone.conf's key_pem wants (the agent writes it verbatim).
function normalizeKeyPem(keyInput: string): string {
  const begin = '-----BEGIN OPENSSH PRIVATE KEY-----'
  const end = '-----END OPENSSH PRIVATE KEY-----'
  const norm = keyInput.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  if (!norm.includes(begin) || !norm.includes(end))
    throw new Error(i18n('SFTP: invalid SSH key (missing BEGIN/END markers).'))
  const body = norm
    .substring(norm.indexOf(begin) + begin.length, norm.indexOf(end))
    .replace(/\s+/g, '')
  const out = [begin]
  for (let i = 0; i < body.length; i += 70) out.push(body.substring(i, i + 70))
  out.push(end)
  return out.join('\n').replace(/\n/g, '\\n')
}

function refreshOf(tok?: string | null): string | null {
  try {
    const refresh = JSON.parse(tok || '{}')?.refresh_token
    return typeof refresh === 'string' ? refresh || null : null
  } catch {
    return null
  }
}

// The host keys an SFTP server presents, as known_hosts lines, and their fingerprints.
async function scanHostKeys(
  effects: T.Effects,
  host: string,
  port: string,
): Promise<{ knownHosts: string; fingerprints: string }> {
  return sdk.SubContainer.withTemp(
    effects,
    { imageId: 'bark' },
    null,
    'sftp-keyscan',
    async (sub) => {
      const scan = await sub.exec(
        ['ssh-keyscan', '-T', '10', '-p', port, host],
        { timeout: 40_000 },
      )
      // Only whole key lines from a scan that finished: a cut-off run leaves
      // partial lines that ssh-keygen and rclone reject, or none at all.
      const lines = String(scan.stdout)
        .split('\n')
        .filter((l) => l && !l.startsWith('#'))
      if (!lines.length)
        throw new Error(
          i18n(
            'SFTP: ${host} did not answer with a host key. Check the address and port, and that the server is reachable from here.',
            { host: `${host}:${port}` },
          ),
        )
      const unreadable = new Error(
        i18n(
          'SFTP: the host key ${host} presented could not be read. Try saving again.',
          { host: `${host}:${port}` },
        ),
      )
      if (
        scan.exitCode !== 0 ||
        !lines.every((l) =>
          /^\S+ (ssh-(rsa|ed25519|dss)|ecdsa-sha2-nistp(256|384|521)|sk-\S+) [A-Za-z0-9+/]+={0,2}$/.test(
            l,
          ),
        )
      )
        throw unreadable
      const knownHosts = lines.join('\n')
      const fp = await sub.exec(['ssh-keygen', '-lf', '-'], {
        input: knownHosts + '\n',
      })
      const fingerprints = String(fp.stdout)
        .split('\n')
        .filter((l) => l.trim())
      if (fp.exitCode !== 0 || fingerprints.length !== lines.length)
        throw unreadable
      return { knownHosts, fingerprints: fingerprints.join('\n') }
    },
  )
}

const WARNING = `<b>⚠ A StartOS backup is what makes these restorable.</b> Your wallet database isn't inside it, but your wallet seed and the pointer to these targets are. Set StartOS backups up, and after you enable a target below take a fresh one (System → Create Backup) — one taken earlier won't know about this target, so the restore comes back stale.<br><br>
<b>Add an external, off-box target.</b> A local on-box backup always runs too, but it survives only inside a manual StartOS backup — likely stale. Use a <b>different machine</b> (a NAS, another computer, or a provider). Toggle one off to stop using it while keeping its settings. Tor .onion targets aren't supported yet.<br><br>
<b>After saving:</b> wait for the <b>Continuous Backup</b> health check to report the new backup, then take that StartOS backup.<br><br>
<b>Setup:</b>
<ul>
<li><b>Shared Volume</b>: grant Bark read/write on the volume under the service's Shared Volumes controls, then choose it here. An attached drive or a network share is off-box. A folder on this server's data drive is not.</li>
<li><b>SFTP</b>: point at any always-on SSH server (NAS, Raspberry Pi, VPS). Password or SSH key auth. The folder path is relative to the directory an SFTP login starts in — the home directory on most servers, elsewhere on a NAS or a chrooted account; connect with an SFTP client and run <code>pwd</code> to see it. No leading slash.</li>
<li><b>Nextcloud</b>: create an app password under Settings → Security; the address is the one you open Nextcloud at (its WebDAV address works too). For a LAN server with a self-signed certificate, turn on "Trust self-signed certificate".</li>
<li><b>Dropbox</b>: create a Scoped/App-folder app, enable files.content.read+write, then supply App Key + App Secret and enable this target. Submit once — you'll get a Dropbox link; approve it and paste the <b>authorization code Dropbox shows you</b> (not a "Generated access token") into the Authorization Code field, then submit again.</li>
<li><b>Google Drive</b>: create an OAuth Desktop client (Drive API enabled), then supply Client ID + Client Secret and enable this target. Submit once for a Google sign-in link; approve it, then paste the <b>code</b> from the redirected localhost URL (paste it as-is — no need to hand-edit %2F) and submit again. Publish the Google Cloud app first: while it is in Testing, Google ends the sign-in after 7 days. Publishing needs an Application home page, a privacy policy link and an Authorized domain on its Branding page, and no logo.</li>
<li>Prefer credentials over browser flows? Paste an existing <b>Refresh Token</b> for Google/Dropbox instead of an authorization code.</li>
</ul>`

const enabledToggle = () =>
  sdk.Value.toggle({
    name: i18n('Enabled'),
    description: i18n(
      'Off stops backing up to this target but keeps the settings below saved.',
    ),
    default: false,
  })

// Storage-target field sets (plain records so we can prepend the toggle).
const gdriveFields = {
  'gdrive-client-id': sdk.Value.text({
    name: i18n('OAuth Client ID'),
    description: i18n(
      'From Google Cloud Console (Drive API, Desktop app). Publish the app before signing in, or Google ends the sign-in after 7 days. Publishing needs a home page, a privacy policy link and an authorized domain under Branding, and no logo.',
    ),
    default: null,
    required: false,
  }),
  'gdrive-client-secret': sdk.Value.text({
    name: i18n('OAuth Client Secret'),
    description: i18n('From Google Cloud Console.'),
    default: null,
    masked: true,
    required: false,
  }),
  'gdrive-auth-code': sdk.Value.text({
    name: i18n('Authorization Code'),
    description: i18n(
      'From the Google OAuth redirect (the code= value or the full URL).',
    ),
    default: null,
    masked: true,
    required: false,
  }),
  'gdrive-refresh-token': sdk.Value.text({
    name: i18n('Refresh Token (optional)'),
    description: i18n(
      'Shows the saved token. Paste a different one to replace it; a new Authorization Code takes precedence.',
    ),
    default: null,
    masked: true,
    required: false,
  }),
  'gdrive-path': sdk.Value.text({
    name: i18n('Folder Path'),
    description: i18n('Folder name in your Drive root.'),
    default: backupFolderDefault,
    required: false,
  }),
}

const dropboxFields = {
  'dropbox-client-id': sdk.Value.text({
    name: i18n('App Key'),
    description: i18n('From the Dropbox App Console.'),
    default: null,
    required: false,
  }),
  'dropbox-client-secret': sdk.Value.text({
    name: i18n('App Secret'),
    description: i18n('From the Dropbox App Console.'),
    default: null,
    masked: true,
    required: false,
  }),
  'dropbox-auth-code': sdk.Value.text({
    name: i18n('Authorization Code'),
    description: i18n(
      'The code Dropbox shows after you approve the app, not a "Generated access token".',
    ),
    default: null,
    masked: true,
    required: false,
  }),
  'dropbox-refresh-token': sdk.Value.text({
    name: i18n('Refresh Token (optional)'),
    description: i18n(
      'Shows the saved token. Paste a different one to replace it; a new Authorization Code takes precedence.',
    ),
    default: null,
    masked: true,
    required: false,
  }),
  'dropbox-path': sdk.Value.text({
    name: i18n('Folder Path'),
    description: i18n('Folder inside your App Folder.'),
    default: backupFolderDefault,
    required: false,
  }),
}

const nextcloudFields = {
  'nextcloud-url': sdk.Value.text({
    name: i18n('Address'),
    description: i18n(
      'The address you open Nextcloud at, such as https://cloud.example.com. Its WebDAV address works too.',
    ),
    default: null,
    required: false,
  }),
  'nextcloud-user': sdk.Value.text({
    name: i18n('Username'),
    description: null,
    default: null,
    required: false,
  }),
  'nextcloud-pass': sdk.Value.text({
    name: i18n('Password'),
    description: i18n('An app password (Settings → Security).'),
    default: null,
    masked: true,
    required: false,
  }),
  'nextcloud-insecure-tls': sdk.Value.toggle({
    name: i18n('Trust self-signed certificate'),
    description: i18n(
      'Skip TLS certificate verification for this server. Turn on ONLY for a Nextcloud on your own LAN using a self-signed or private-CA certificate (e.g. an IP or .local address that fails with "certificate signed by unknown authority"). Your backup stays encrypted with your wallet key, but anyone between this server and Nextcloud could read the app password, which lets them change or delete your backups.',
    ),
    default: false,
  }),
  'nextcloud-path': sdk.Value.text({
    name: i18n('Folder Path'),
    description: i18n('Created if missing.'),
    default: backupFolderDefault,
    required: false,
  }),
}

const sftpFields = {
  auth: sdk.Value.union({
    name: i18n('Authentication'),
    description: i18n(
      '- Password: log in with the account password.\n- SSH Key: log in with an OpenSSH private key that has no passphrase.',
    ),
    default: 'password',
    variants: sdk.Variants.of({
      password: {
        name: i18n('Password'),
        spec: sdk.InputSpec.of({
          'sftp-host': sdk.Value.text({
            name: i18n('Host'),
            description: i18n('Hostname or IP of the SFTP server.'),
            default: null,
            required: false,
          }),
          'sftp-user': sdk.Value.text({
            name: i18n('Username'),
            description: null,
            default: null,
            required: false,
          }),
          'sftp-pass': sdk.Value.text({
            name: i18n('Password'),
            description: null,
            default: null,
            masked: true,
            required: false,
          }),
          'sftp-port': sdk.Value.text({
            name: i18n('Port'),
            description: null,
            default: '22',
            required: false,
          }),
          'sftp-path': sdk.Value.text({
            name: i18n('Folder Path'),
            description: i18n(
              'Relative to the directory an SFTP login starts in: the home directory on most servers, elsewhere on a NAS or a chrooted account. Connect with an SFTP client and run pwd to see it. No leading slash.',
            ),
            default: backupFolderDefault,
            required: false,
          }),
        }),
      },
      key: {
        name: i18n('SSH Key'),
        spec: sdk.InputSpec.of({
          'sftp-host': sdk.Value.text({
            name: i18n('Host'),
            description: i18n('Hostname or IP of the SFTP server.'),
            default: null,
            required: false,
          }),
          'sftp-user': sdk.Value.text({
            name: i18n('Username'),
            description: null,
            default: null,
            required: false,
          }),
          'sftp-key': sdk.Value.text({
            name: i18n('Private Key'),
            description: i18n(
              'The full OpenSSH private key, including the BEGIN and END lines. A key protected by a passphrase is not supported.',
            ),
            default: null,
            required: false,
            masked: false,
            patterns: [
              {
                regex:
                  '^-----BEGIN OPENSSH PRIVATE KEY-----[\\s\\S]*-----END OPENSSH PRIVATE KEY-----\\s*$',
                description: i18n('Must be a valid OpenSSH private key'),
              },
            ],
          }),
          'sftp-port': sdk.Value.text({
            name: i18n('Port'),
            description: null,
            default: '22',
            required: false,
          }),
          'sftp-path': sdk.Value.text({
            name: i18n('Folder Path'),
            description: i18n(
              'Relative to the directory an SFTP login starts in: the home directory on most servers, elsewhere on a NAS or a chrooted account. Connect with an SFTP client and run pwd to see it. No leading slash.',
            ),
            default: backupFolderDefault,
            required: false,
          }),
        }),
      },
    }),
  }),
}

// A storage target = an object with an enable toggle + its settings, so
// toggling it off preserves the saved credentials.
function storageTarget(
  name: string,
  description: string | null,
  fields: Record<string, any>,
) {
  return sdk.Value.object(
    { name, description },
    sdk.InputSpec.of({ enabled: enabledToggle(), ...fields }),
  )
}

export const configureBackup = sdk.Action.withInput(
  'configure-backup',

  async ({ effects }) => ({
    name: i18n('Configure Continuous Backups'),
    description: i18n(
      'Add external targets (Drive, Dropbox, Nextcloud, SFTP, or a shared volume) for the continuous backup, which always keeps a local copy on this server too. Requires a StartOS backup to be restorable — take one after enabling a target. Toggle a target off to keep its settings. Each wallet gets its own folder inside the one you name, so several wallets can share a target.',
    ),
    warning: i18n(WARNING),
    allowedStatuses: 'any',
    group: i18n('Continuous Backups'),
    visibility: 'enabled',
  }),

  async ({ effects }) => {
    const grants = await sdk.getSharedVolumes(effects).once()
    const saved = await backupConfigJson
      .read()
      .once()
      .catch(() => null)
    const values: Record<string, string> = {}
    for (const grant of grants) {
      const access = grant.readonly ? i18n('read-only') : i18n('read/write')
      const place =
        grant.kind === 'local'
          ? i18n('this server')
          : grant.kind === 'disk'
            ? i18n('attached drive')
            : i18n('network share')
      values[grant.id] = `${grant.name} (${place}, ${access})`
    }
    const savedId = saved?.sharedVolume?.volumeId
    if (savedId && !values[savedId])
      values[savedId] = i18n('Previously selected volume (not granted)')
    if (!Object.keys(values).length)
      values.none = i18n('No shared volume is granted to Bark')
    // The select validator accepts only a listed key, so the form always
    // opens on one. The target stays off until Enabled is turned on.
    const selected =
      savedId && values[savedId] ? savedId : Object.keys(values)[0]

    return sdk.InputSpec.of({
      gdrive: storageTarget(
        PROVIDER_NAMES.gdrive,
        i18n('Back up to Google Drive (free personal accounts work).'),
        gdriveFields,
      ),
      dropbox: storageTarget(PROVIDER_NAMES.dropbox, null, dropboxFields),
      nextcloud: storageTarget(
        PROVIDER_NAMES.nextcloud,
        i18n('Back up to a Nextcloud instance over WebDAV.'),
        nextcloudFields,
      ),
      sftp: storageTarget(
        PROVIDER_NAMES.sftp,
        i18n(
          'Back up to any always-on SSH/SFTP server (NAS, Raspberry Pi, VPS).',
        ),
        sftpFields,
      ),
      sharedVolume: storageTarget(
        PROVIDER_NAMES.shared,
        i18n('Back up to a StartOS shared volume granted to Bark.'),
        {
          'shared-volume-id': sdk.Value.select({
            name: i18n('Volume'),
            description: i18n(
              'Grant Bark read/write on a shared volume, then choose it here. An attached drive or a network share can survive losing this server. A folder on this server’s data drive cannot.',
            ),
            default: selected,
            values,
          }),
          'shared-path': sdk.Value.text({
            name: i18n('Folder Path'),
            description: i18n(
              'Folder inside the shared volume. Created if missing. No leading slash.',
            ),
            default: backupFolderDefault,
            required: false,
          }),
        },
      ),
    })
  },

  // Prefill must pass SDK validation without browser normalization.
  async ({ effects }) => {
    const cfg = await backupConfigJson
      .read()
      .once()
      .catch(() => null)
    const g = cfg?.gdrive
    const d = cfg?.dropbox
    const n = cfg?.nextcloud
    const s = cfg?.sftp
    const v = cfg?.sharedVolume
    const grants = await sdk.getSharedVolumes(effects).once()
    const volumeChoice = v?.volumeId || grants[0]?.id || 'none'
    const authType = s?.authType ?? 'password'
    return {
      gdrive: {
        enabled: !!g?.enabled,
        'gdrive-client-id': g?.clientId || null,
        'gdrive-client-secret': g?.clientSecret || null,
        'gdrive-auth-code': null,
        'gdrive-refresh-token': refreshOf(g?.token),
        'gdrive-path': g?.path || backupFolderDefault,
      },
      dropbox: {
        enabled: !!d?.enabled,
        'dropbox-client-id': d?.clientId || null,
        'dropbox-client-secret': d?.clientSecret || null,
        'dropbox-auth-code': null,
        'dropbox-refresh-token': refreshOf(d?.token),
        'dropbox-path': d?.path || backupFolderDefault,
      },
      nextcloud: {
        enabled: !!n?.enabled,
        'nextcloud-url': n?.url || null,
        'nextcloud-user': n?.user || null,
        'nextcloud-pass': null,
        'nextcloud-insecure-tls': !!n?.insecureTls,
        'nextcloud-path': n?.path || backupFolderDefault,
      },
      sftp: {
        enabled: !!s?.enabled,
        auth: {
          selection: authType,
          value: {
            'sftp-host': s?.host || null,
            'sftp-user': s?.user || null,
            'sftp-port': s?.port || '22',
            'sftp-path': s?.path || backupFolderDefault,
            [authType === 'key' ? 'sftp-key' : 'sftp-pass']: null,
          },
        },
      },
      sharedVolume: {
        enabled: !!v?.enabled,
        'shared-volume-id': volumeChoice,
        'shared-path': v?.path || backupFolderDefault,
      },
    } as any
  },

  async ({ effects, input }) => {
    const state = await backupStateJson
      .read()
      .once()
      .catch(() => null)
    const saved = await readBackupConfigSnapshot()
    const cfg = saved?.config as any
    const patch: any = {}
    const lastError = saved ? backupErrorForConfig(state, saved.digest) : null
    const refused = refusedSignins(lastError)
    const reauth: string[] = []
    let signinEndsNote = ''
    let hostKeyNote = ''
    let localVolumeNote = ''
    const grants = await sdk.getSharedVolumes(effects).once()

    for (const provider of VALID_PROVIDERS) {
      const o =
        (input as any)[provider === 'shared' ? 'sharedVolume' : provider] || {}
      const enabled = !!o.enabled
      const prev =
        (provider === 'shared' ? cfg?.sharedVolume : cfg?.[provider]) || {}

      if (provider === 'gdrive' || provider === 'dropbox') {
        const google = provider === 'gdrive'
        const clientId =
          o[`${provider}-client-id`]?.trim() || prev.clientId || ''
        const clientSecret =
          o[`${provider}-client-secret`]?.trim() || prev.clientSecret || ''
        const authCodeRaw = o[`${provider}-auth-code`]?.trim()
        const refreshToken = o[`${provider}-refresh-token`]?.trim()
        const path =
          o[`${provider}-path`]?.trim() || prev.path || backupFolderDefault
        if (enabled && (!clientId || !clientSecret))
          throw new Error(
            google
              ? i18n('Google Drive: Client ID and Client Secret are required.')
              : i18n('Dropbox: App Key and App Secret are required.'),
          )
        if (
          prev.clientId &&
          clientId !== prev.clientId &&
          clientSecret === prev.clientSecret
        )
          throw new Error(
            google
              ? i18n(
                  'Google Drive: a new Client ID needs its own Client Secret. Paste the secret from the same client.',
                )
              : i18n(
                  'Dropbox: a new App Key needs its own App Secret. Paste the secret from the same app.',
                ),
          )
        // The form prefills the stored refresh token, so only a different one is new.
        const clientChanged =
          clientId !== (prev.clientId || '') ||
          clientSecret !== (prev.clientSecret || '')
        const newRefresh =
          refreshToken && refreshToken !== refreshOf(prev.token)
            ? refreshToken
            : ''
        let token: string | null = clientChanged ? null : prev.token || null
        if (enabled && authCodeRaw) {
          if (google) {
            const exchanged = await exchangeGoogleCode(
              clientId,
              clientSecret,
              authCodeRaw,
            )
            token = exchanged.token
            if (exchanged.signinEnds)
              signinEndsNote = i18n(
                'Google will end this sign-in on ${date}, because the Google Cloud app is still in Testing. Sign in here again before then, or publish the app and sign in again: publishing needs a home page, a privacy policy link and an authorized domain under Branding, and no logo.',
                { date: exchanged.signinEnds.toISOString().slice(0, 10) },
              )
          } else {
            token = await exchangeDropboxCode(
              clientId,
              clientSecret,
              authCodeRaw,
            )
          }
        } else if (newRefresh) {
          token = tokenFromRefresh(newRefresh, google)
        } else if (enabled && token && refused.includes(provider)) {
          reauth.push(
            google
              ? i18n(
                  'Google Drive refused the saved sign-in. Visit:\n${url}\nthen paste the authorization code and submit again.',
                  { url: generateGoogleAuthUrl(clientId) },
                )
              : i18n(
                  'Dropbox refused the saved sign-in. Visit:\n${url}\napprove the app, then paste the authorization code it displays and submit again.',
                  { url: generateDropboxAuthUrl(clientId) },
                ),
          )
        }
        if (enabled && !token)
          throw new Error(
            google
              ? i18n(
                  'Google Drive authorization required. Visit:\n${url}\nthen paste the authorization code or a refresh token and submit again.',
                  { url: generateGoogleAuthUrl(clientId) },
                )
              : i18n(
                  'Dropbox authorization required. Visit:\n${url}\napprove the app, then paste the authorization code it displays (not a "Generated access token") and submit again.',
                  { url: generateDropboxAuthUrl(clientId) },
                ),
          )
        patch[provider] = { enabled, clientId, clientSecret, token, path }
      } else if (provider === 'nextcloud') {
        let url = o['nextcloud-url']?.trim() || prev.url || ''
        const user = o['nextcloud-user']?.trim() || prev.user || ''
        const pass = o['nextcloud-pass']?.trim() || prev.pass || null
        const insecureTls = !!o['nextcloud-insecure-tls']
        const path =
          o['nextcloud-path']?.trim() || prev.path || backupFolderDefault
        if (enabled) {
          rejectOnion(url, 'Nextcloud')
          rejectLoopback(url, 'Nextcloud')
          if (!url || !user || !pass)
            throw new Error(
              i18n('Nextcloud: address, username, and password are required.'),
            )
        }
        if (url) url = nextcloudDavUrl(url, user)
        patch.nextcloud = { enabled, url, user, pass, insecureTls, path }
      } else if (provider === 'shared') {
        const volumeId =
          o['shared-volume-id'] && o['shared-volume-id'] !== 'none'
            ? o['shared-volume-id']
            : prev.volumeId || ''
        const path = (
          o['shared-path']?.trim() ||
          prev.path ||
          backupFolderDefault
        ).replace(/\/+$/, '')
        if (enabled) {
          if (!volumeId)
            throw new Error(
              i18n(
                'Shared Volume: grant Bark read/write access to a shared volume first.',
              ),
            )
          const grant = grants.find((item) => item.id === volumeId)
          if (!grant)
            throw new Error(
              i18n(
                'Shared Volume: that volume is not granted to Bark. Grant it under Shared Volumes, then save again.',
              ),
            )
          if (grant.readonly)
            throw new Error(
              i18n(
                'Shared Volume: the grant is read-only. Continuous backups need read/write.',
              ),
            )
          if (sharedVolumePathError(path))
            throw new Error(
              i18n(
                'Shared Volume: the folder path must be relative, with no leading slash and no .. segments.',
              ),
            )
          if (grant.kind === 'local')
            localVolumeNote = i18n(
              'The selected shared volume is on this server’s data drive, so it does not count as an external target. The Continuous Backup check still needs an attached drive, a network share, or Google Drive, Dropbox, Nextcloud, or SFTP.',
            )
        }
        patch.sharedVolume = { enabled, volumeId, path }
      } else {
        // sftp
        const auth = o.auth || { selection: 'password', value: {} }
        const v = auth.value || {}
        const host = v['sftp-host']?.trim() || prev.host || ''
        const user = v['sftp-user']?.trim() || prev.user || ''
        const port = v['sftp-port']?.trim() || prev.port || '22'
        const path = v['sftp-path']?.trim() || prev.path || backupFolderDefault
        const authType = auth.selection === 'key' ? 'key' : 'password'
        if (enabled) {
          rejectOnion(host, 'SFTP')
          rejectLoopback(host, 'SFTP')
          if (!host || !user)
            throw new Error(i18n('SFTP: host and username are required.'))
        }
        let pass: string | null = null
        let keyPem: string | null = null
        if (authType === 'password') {
          pass = v['sftp-pass']?.trim() || prev.pass || null
        } else {
          const keyInput = v['sftp-key']
          keyPem =
            keyInput && keyInput.trim()
              ? normalizeKeyPem(keyInput)
              : prev.keyPem || null
          if (enabled && !keyPem)
            throw new Error(i18n('SFTP: a private key is required.'))
        }
        // Keep the pinned key unless the server changed, or its key stopped
        // matching and the user is saving again to accept the new one.
        let knownHosts =
          host === prev.host &&
          port === (prev.port || '22') &&
          !(lastError ?? '').split('; ').includes('sftp: hostkey')
            ? prev.knownHosts || ''
            : ''
        if (enabled && !knownHosts) {
          const scan = await scanHostKeys(effects, host, port)
          knownHosts = scan.knownHosts
          hostKeyNote = i18n(
            'The SFTP server identified itself as:\n${fingerprint}\nBackups are held to this key from now on. To check it, compare it with the server’s own (ssh-keygen -lf on its host key). If the key ever changes, backups to it stop until you save this target again.',
            { fingerprint: scan.fingerprints },
          )
        }
        patch.sftp = {
          enabled,
          host,
          user,
          port,
          authType,
          pass,
          keyPem,
          path,
          knownHosts,
        }
      }
    }

    await backupConfigJson.merge(effects, patch)

    const enabledList = VALID_PROVIDERS.filter((p) =>
      p === 'shared' ? patch.sharedVolume?.enabled : patch[p]?.enabled,
    )
    if (enabledList.length === 0) {
      return {
        version: '1',
        title: i18n('No External Target'),
        message: i18n(
          'No external target is enabled. The continuous backup still keeps a local copy on this server, but that is recoverable only from a manual StartOS backup and is likely stale when you need it — add an external target, which stays current. Saved target settings were kept.',
        ),
        result: null,
      }
    }
    return {
      version: '1',
      title: i18n('External Target Enabled'),
      message: [
        ...reauth,
        signinEndsNote,
        hostKeyNote,
        localVolumeNote,
        i18n(
          'Your wallet database will be snapshotted, encrypted with your seed-derived key, and shipped to: ${targets} (plus the always-on local copy). The Continuous Backup health check shows when the copy is done, or why a target failed.',
          { targets: enabledList.map((p) => PROVIDER_NAMES[p]).join(', ') },
        ),
      ]
        .filter(Boolean)
        .join('\n\n'),
      result: null,
    }
  },
)
