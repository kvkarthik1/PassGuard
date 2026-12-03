import { argon2id } from 'hash-wasm'

const KDF_PARAMS = {
  iterations: 3,
  parallelism: 1,
  memorySize: 65536,
  hashLength: 32,
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function toBase64(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(value) {
  const binary = atob(value)
  return Uint8Array.from(binary, char => char.charCodeAt(0))
}

function randomBytes(length) {
  return crypto.getRandomValues(new Uint8Array(length))
}

export function createVaultSalt() {
  return toBase64(randomBytes(16))
}

export async function deriveVaultKey(masterPassword, salt) {
  if (typeof masterPassword !== 'string' || masterPassword.length < 12) {
    throw new Error('Master Password must contain at least 12 characters.')
  }

  const keyBytes = await argon2id({
    password: masterPassword,
    salt: fromBase64(salt),
    ...KDF_PARAMS,
    outputType: 'binary',
  })

  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  )
}

export function getKdfParams() {
  return { ...KDF_PARAMS, algorithm: 'Argon2id' }
}

export async function encryptVaultValue(key, value) {
  const iv = randomBytes(12)
  const plaintext = encoder.encode(JSON.stringify(value))

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext,
  )

  return {
    encrypted_data: toBase64(new Uint8Array(ciphertext)),
    iv: toBase64(iv),
  }
}

export async function decryptVaultValue(key, encryptedData, iv) {
  const plaintext = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromBase64(iv),
    },
    key,
    fromBase64(encryptedData),
  )

  return JSON.parse(decoder.decode(plaintext))
}

export async function createVaultCheck(key) {
  return encryptVaultValue(key, {
    purpose: 'PassGuard vault verification',
    version: 1,
  })
}

export async function verifyVaultKey(key, encryptedCheck, iv) {
  try {
    const result = await decryptVaultValue(key, encryptedCheck, iv)

    return (
      result?.purpose === 'PassGuard vault verification' &&
      result?.version === 1
    )
  } catch {
    return false
  }
}
