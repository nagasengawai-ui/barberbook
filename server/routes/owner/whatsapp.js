import { query } from '../../db/index.js';
import { asyncRoute } from '../../middleware/asyncRoute.js';
import {
  encryptWhatsAppToken
} from '../../services/whatsappCredentialCrypto.js';

const GRAPH_VERSION = /^v\d+\.\d+$/.test(
  process.env.META_GRAPH_API_VERSION || ''
)
  ? process.env.META_GRAPH_API_VERSION
  : 'v27.0';

const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

function validMetaId(value) {
  return typeof value === 'string' && /^\d{5,100}$/.test(value);
}

function publicConnection(row) {
  if (!row) return null;

  return {
    id: row.id,
    wabaId: row.waba_id,
    phoneNumberId: row.phone_number_id,
    status: row.connection_status,
    tokenExpiresAt: row.token_expires_at,
    connectedAt: row.connected_at,
    disconnectedAt: row.disconnected_at,
    lastVerifiedAt: row.last_verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function metaGet(path, token) {
  const response = await fetch(`${GRAPH_BASE}/${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(12000)
  });

  let body;

  try {
    body = await response.json();
  } catch {
    throw new Error('META_INVALID_RESPONSE');
  }

  if (!response.ok || body?.error) {
    throw new Error('META_VERIFICATION_FAILED');
  }

  return body;
}

async function verifyMetaConnection(wabaId, phoneNumberId, token) {
  const phone = await metaGet(
    `${encodeURIComponent(phoneNumberId)}?fields=id,display_phone_number,verified_name`,
    token
  );

  if (String(phone?.id) !== phoneNumberId) {
    throw new Error('META_PHONE_MISMATCH');
  }

  let page = await metaGet(
    `${encodeURIComponent(wabaId)}/phone_numbers?fields=id&limit=100`,
    token
  );

  const seenCursors = new Set();
  let pageCount = 0;
  let belongsToWaba = false;

  while (page && pageCount < 100) {
    pageCount++;

    const phones = Array.isArray(page.data) ? page.data : [];

    if (phones.some(item => String(item?.id) === phoneNumberId)) {
      belongsToWaba = true;
      break;
    }

    const nextCursor = page.paging?.cursors?.after;

    if (!page.paging?.next || !nextCursor) {
      break;
    }

    if (seenCursors.has(nextCursor)) {
      throw new Error('META_INVALID_RESPONSE');
    }

    seenCursors.add(nextCursor);

    page = await metaGet(
      `${encodeURIComponent(wabaId)}/phone_numbers?fields=id&limit=100&after=${encodeURIComponent(nextCursor)}`,
      token
    );
  }

  if (!belongsToWaba && pageCount >= 100 && page?.paging?.next) {
    throw new Error('META_PAGINATION_LIMIT');
  }

  if (!belongsToWaba) {
    throw new Error('META_WABA_MISMATCH');
  }

  return {
    displayPhoneNumber: phone.display_phone_number || null,
    verifiedName: phone.verified_name || null
  };
}
function parseTokenExpiry(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
    return undefined;
  }

  return date.toISOString();
}

export function registerOwnerWhatsAppRoutes(app, middleware) {
  const {
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  } = middleware;

  const access = [
    authenticate,
    requireTenant,
    checkTenant,
    requireOwner,
    requireActiveSubscription
  ];

  // Return safe connection metadata only. Never return credentials.
  app.get(
    '/api/owner/whatsapp',
    ...access,
    asyncRoute(async (req, res) => {
      const result = await query(
        `SELECT
           id,
           waba_id,
           phone_number_id,
           connection_status,
           token_expires_at,
           connected_at,
           disconnected_at,
           last_verified_at,
           created_at,
           updated_at
         FROM tenant_whatsapp_connections
         WHERE tenant_id = $1
         LIMIT 1`,
        [req.auth.tenantId]
      );

      res.json({
        connection: publicConnection(result.rows[0] || null)
      });
    })
  );

  // Verify Meta credentials before storing an encrypted tenant connection.
  app.post(
    '/api/owner/whatsapp/connect',
    ...access,
    asyncRoute(async (req, res) => {
      const wabaId = String(req.body?.wabaId || '').trim();
      const phoneNumberId = String(req.body?.phoneNumberId || '').trim();
      const accessToken = req.body?.accessToken;
      const tokenExpiresAt = parseTokenExpiry(req.body?.tokenExpiresAt);

      if (!validMetaId(wabaId) || !validMetaId(phoneNumberId)) {
        return res.status(400).json({
          error: 'Valid WABA ID and phone number ID are required.'
        });
      }

      if (
        typeof accessToken !== 'string' ||
        !accessToken.trim() ||
        accessToken.length > 8192
      ) {
        return res.status(400).json({
          error: 'A valid access token is required.'
        });
      }

      if (tokenExpiresAt === undefined) {
        return res.status(400).json({
          error: 'Token expiry must be a valid future date.'
        });
      }

      const tenantId = req.auth.tenantId;
      const token = accessToken.trim();

      try {
        const metaDetails = await verifyMetaConnection(
          wabaId,
          phoneNumberId,
          token
        );

        const encrypted = encryptWhatsAppToken(token, tenantId);

        const result = await query(
          `INSERT INTO tenant_whatsapp_connections (
             tenant_id,
             waba_id,
             phone_number_id,
             encryption_version,
             access_token_ciphertext,
             access_token_nonce,
             access_token_auth_tag,
             token_expires_at,
             connection_status,
             connected_at,
             disconnected_at,
             last_verified_at,
             updated_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'connected',NOW(),NULL,NOW(),NOW())
           ON CONFLICT (tenant_id)
           DO UPDATE SET
             waba_id = EXCLUDED.waba_id,
             phone_number_id = EXCLUDED.phone_number_id,
             encryption_version = EXCLUDED.encryption_version,
             access_token_ciphertext = EXCLUDED.access_token_ciphertext,
             access_token_nonce = EXCLUDED.access_token_nonce,
             access_token_auth_tag = EXCLUDED.access_token_auth_tag,
             token_expires_at = EXCLUDED.token_expires_at,
             connection_status = 'connected',
             connected_at = NOW(),
             disconnected_at = NULL,
             last_verified_at = NOW(),
             updated_at = NOW()
           RETURNING
             id, waba_id, phone_number_id, connection_status,
             token_expires_at, connected_at, disconnected_at,
             last_verified_at, created_at, updated_at`,
          [
            tenantId,
            wabaId,
            phoneNumberId,
            encrypted.encryption_version,
            encrypted.access_token_ciphertext,
            encrypted.access_token_nonce,
            encrypted.access_token_auth_tag,
            tokenExpiresAt
          ]
        );

        res.status(200).json({
          message: 'WhatsApp account verified and connected.',
          connection: publicConnection(result.rows[0]),
          meta: {
            displayPhoneNumber: metaDetails.displayPhoneNumber,
            verifiedName: metaDetails.verifiedName
          }
        });
      } catch (error) {
        if (error.message === 'META_VERIFICATION_FAILED') {
          return res.status(400).json({
            error: 'Meta rejected the credentials or required permissions.'
          });
        }

        if (
          error.message === 'META_PHONE_MISMATCH' ||
          error.message === 'META_WABA_MISMATCH'
        ) {
          return res.status(400).json({
            error: 'The phone number does not belong to the supplied WhatsApp Business Account.'
          });
        }

        if (error.message === 'META_PAGINATION_LIMIT') {
          return res.status(502).json({
            error: 'Meta returned too many phone numbers to verify safely.'
          });
        }
        if (error.message === 'META_INVALID_RESPONSE') {
          return res.status(502).json({
            error: 'Meta returned an invalid response.'
          });
        }

        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
          return res.status(504).json({
            error: 'Meta verification timed out. Please try again.'
          });
        }

        if (error.code === '23505') {
          return res.status(409).json({
            error: 'This phone number is already connected to another account.'
          });
        }

        const networkErrorCodes = new Set([
          'ECONNRESET',
          'ECONNREFUSED',
          'ENOTFOUND',
          'EAI_AGAIN',
          'ETIMEDOUT'
        ]);

        if (
          error.name === 'TypeError' ||
          networkErrorCodes.has(error.code)
        ) {
          return res.status(502).json({
            error: 'Could not reach Meta. Please try again later.'
          });
        }
        throw error;
      }
    })
  );

  // Disable the tenant connection. Credentials remain encrypted in storage.
  app.delete(
    '/api/owner/whatsapp/disconnect',
    ...access,
    asyncRoute(async (req, res) => {
      const result = await query(
        `UPDATE tenant_whatsapp_connections
         SET
           connection_status = 'disconnected',
           disconnected_at = NOW(),
           updated_at = NOW()
         WHERE tenant_id = $1
           AND connection_status <> 'disconnected'
         RETURNING id, connection_status, disconnected_at`,
        [req.auth.tenantId]
      );

      res.json({
        disconnected: result.rowCount > 0,
        connection: result.rows[0] || null
      });
    })
  );
}
