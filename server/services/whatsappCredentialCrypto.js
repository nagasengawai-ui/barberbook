import {
  createCipheriv,
  createDecipheriv,
  randomBytes
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const ENCRYPTION_VERSION = 'v1';

function getEncryptionKey() {
  const encoded = process.env.WHATSAPP_ENCRYPTION_KEY;

  if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
    throw new Error(
      'WHATSAPP_ENCRYPTION_KEY must be a Base64-encoded 32-byte key'
    );
  }

  const key = Buffer.from(encoded, 'base64');

  if (
    key.length !== KEY_BYTES ||
    key.toString('base64') !== encoded
  ) {
    throw new Error('Invalid WhatsApp encryption key');
  }

  return key;
}

function getTenantAad(tenantId) {
  if (!tenantId || typeof tenantId !== 'string') {
    throw new Error('A valid tenant ID is required');
  }

  return Buffer.from(
    `tenant-whatsapp:${tenantId}:${ENCRYPTION_VERSION}`,
    'utf8'
  );
}

export function encryptWhatsAppToken(token, tenantId) {
  if (!token || typeof token !== 'string') {
    throw new Error('A valid WhatsApp access token is required');
  }

  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(
    ALGORITHM,
    getEncryptionKey(),
    nonce
  );

  cipher.setAAD(getTenantAad(tenantId));

  const ciphertext = Buffer.concat([
    cipher.update(token, 'utf8'),
    cipher.final()
  ]);

  return {
    encryption_version: ENCRYPTION_VERSION,
    access_token_nonce: nonce.toString('base64'),
    access_token_ciphertext: ciphertext.toString('base64'),
    access_token_auth_tag: cipher.getAuthTag().toString('base64')
  };
}

export function decryptWhatsAppToken(connection, tenantId) {
  try {
    if (!connection || connection.encryption_version !== ENCRYPTION_VERSION) {
      throw new Error('Unsupported encryption version');
    }

    const nonce = Buffer.from(
      connection.access_token_nonce,
      'base64'
    );
    const ciphertext = Buffer.from(
      connection.access_token_ciphertext,
      'base64'
    );
    const authTag = Buffer.from(
      connection.access_token_auth_tag,
      'base64'
    );

    if (
      nonce.length !== NONCE_BYTES ||
      authTag.length !== 16 ||
      ciphertext.length === 0
    ) {
      throw new Error('Invalid encrypted credential data');
    }

    const decipher = createDecipheriv(
      ALGORITHM,
      getEncryptionKey(),
      nonce
    );

    decipher.setAAD(getTenantAad(tenantId));
    decipher.setAuthTag(authTag);

    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final()
    ]);

    return plaintext.toString('utf8');
  } catch {
    throw new Error('WhatsApp credential decryption failed');
  }
}
