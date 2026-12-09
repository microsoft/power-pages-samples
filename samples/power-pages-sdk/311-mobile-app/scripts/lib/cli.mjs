// Shared by the setup scripts: reading options, checking the environment address, getting sign-in
// tokens from the Azure CLI, and asking before a change.

import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'

const argv = process.argv.slice(2)

/** The value after --name, or undefined. */
export const option = (name) => {
  const i = argv.indexOf(`--${name}`)
  const value = i >= 0 ? argv[i + 1] : undefined
  return value === undefined || value.startsWith('--') ? undefined : value
}

/** True when --name was given. */
export const flag = (name) => argv.includes(`--${name}`)

/**
 * The --env address reduced to https://host, or undefined if it isn't a plain https address.
 * Nothing else (paths, user names, ports, odd characters) gets through to the commands below.
 */
export function environmentUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  const plainHost = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !plainHost) return undefined
  return url.origin
}

// Every value handed to the Azure CLI must look like this. On Windows the CLI is a .cmd file, which
// only runs through the command shell, so nothing the shell treats as special may ever get through.
const PLAIN = /^[\w.:/-]+$/

function az(args) {
  const options = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  const out =
    process.platform === 'win32'
      ? execFileSync(['az', ...args].join(' '), { ...options, shell: true })
      : execFileSync('az', args, options)
  return out.trim()
}

/** An access token for `resource`, from the account signed in to the Azure CLI. */
export function azToken(resource) {
  const args = ['account', 'get-access-token', '--resource', resource, '--query', 'accessToken', '-o', 'tsv']
  const odd = args.find((a) => !PLAIN.test(a))
  if (odd !== undefined) throw new Error(`Refusing to pass an unexpected value to the Azure CLI: ${odd}`)
  try {
    return az(args)
  } catch (e) {
    const detail = String(e.stderr || e.message || '').trim()
    throw new Error(`Could not get a sign-in token for ${resource} from the Azure CLI. Run "az login" first.\n${detail}`)
  }
}

/**
 * Asks a yes/no question and returns the answer. --yes answers it in advance. Without a person at
 * the keyboard and without --yes, stops without changing anything.
 */
export async function confirm(question) {
  if (flag('yes')) return true
  if (!process.stdin.isTTY) {
    console.error('\nNothing was changed. To go ahead without being asked, run the same command again with --yes.')
    process.exit(1)
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim())
  } finally {
    rl.close()
  }
}
