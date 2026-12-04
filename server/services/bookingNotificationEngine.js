import { query, getClient } from '../db/index.js';

const asyncRoute = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const eventMessages = {
  booking_confirmation: 'Your booking is confirmed.',
  booking_cancelled: 'Your booking has been cancelled.',
  booking_rescheduled: 'Your booking has been rescheduled.',
  reminder_24h: 'Reminder: your appointment is tomorrow.',
  reminder_2h: 'Reminder: your appointment is in 2 hours.'
};

function makeMessage(booking, eventType) {
  const date = String(booking.booking_date).slice(0, 10);
  const time = String(booking.booking_time).slice(0, 5);
  return `${eventMessages[eventType] || 'Booking update'}\n\n` +
    `Name: ${booking.customer_name}\n` +
    `Service: ${booking.service_name}\n` +
    `Date: ${date}\nTime: ${time}\n` +
    `Booking ID: ${booking.id}`;
}

export async function enqueueBookingNotifications(bookingId, eventType, scheduledAt = new Date()) {
  const result = await query(`
    SELECT b.*, s.email_enabled, s.whatsapp_enabled, s.sms_enabled,
           s.confirmation_enabled, s.cancellation_enabled,
           s.reschedule_enabled
    FROM bookings b
    LEFT JOIN booking_notification_settings s ON s.tenant_id = b.tenant_id
    WHERE b.id = $1
    LIMIT 1
  `, [bookingId]);

  if (!result.rowCount) return;
  const booking = result.rows[0];

  const settings = {
    email: booking.email_enabled ?? true,
    whatsapp: booking.whatsapp_enabled ?? false,
    sms: booking.sms_enabled ?? false
  };

  if (eventType === 'booking_confirmation' && booking.confirmation_enabled === false) return;
  if (eventType === 'booking_cancelled' && booking.cancellation_enabled === false) return;
  if (eventType === 'booking_rescheduled' && booking.reschedule_enabled === false) return;

  const recipients = {
    email: booking.email,
    whatsapp: booking.phone,
    sms: booking.phone
  };

  for (const channel of ['email', 'whatsapp', 'sms']) {
    const recipient = recipients[channel];
    if (!settings[channel] || !recipient) continue;

    // Explicit consent must match the actual destination address/number.
    const consentColumn = channel === 'email' ? 'customer_email' : 'customer_phone';
    const consentRecipient = channel === 'email'
      ? String(recipient).trim().toLowerCase()
      : String(recipient).trim();

    const consent = await query(`
      SELECT consent_given
      FROM booking_notification_consents
      WHERE tenant_id = $1 AND ${consentColumn} = $2
        AND channel = $3
      LIMIT 1
    `, [booking.tenant_id, consentRecipient, channel]);

    if (!consent.rows[0]?.consent_given) continue;

    await query(`
      INSERT INTO booking_notification_queue
        (tenant_id, booking_id, event_type, channel, recipient, message,
         scheduled_at, next_attempt_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$7)
      ON CONFLICT DO NOTHING
    `, [
      booking.tenant_id, booking.id, eventType, channel,
      recipient, makeMessage(booking, eventType), scheduledAt
    ]);
  }
}

async function sendEmail(job) {
  if (!process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL) {
    throw new Error('Email provider is not configured');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL,
      to: [job.recipient],
      subject: 'Booking notification',
      text: job.message
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Resend HTTP ${response.status}`);
  return data.id || null;
}

async function sendWhatsApp(job) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) throw new Error('WhatsApp provider is not configured');

  const followupTemplates = {
    followup_thank_you: process.env.WA_TEMPLATE_THANK_YOU,
    followup_review: process.env.WA_TEMPLATE_REVIEW,
    followup_rebooking: process.env.WA_TEMPLATE_REBOOKING
  };

  const isFollowup = Object.hasOwn(followupTemplates, job.event_type);
  if (isFollowup) {
    if (process.env.WHATSAPP_FOLLOWUPS_LIVE !== 'true') {
      throw new Error('WhatsApp follow-up live sending is disabled');
    }

    const templateName = followupTemplates[job.event_type];
    if (!templateName) {
      throw new Error(`Approved WhatsApp template is missing for ${job.event_type}`);
    }

    const response = await fetch(
      `https://graph.facebook.com/v21.0/${phoneId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: String(job.recipient).replace(/\\D/g, ''),
          type: 'template',
          template: {
            name: templateName,
            language: {
              code: process.env.WA_TEMPLATE_LANGUAGE || 'en'
            },
            components: [{
              type: 'body',
              parameters: [{
                type: 'text',
                text: String(job.customer_name || 'Customer').slice(0, 100)
              }, {
                type: 'text',
                text: String(job.service_name || 'your service').slice(0, 100)
              }, {
                type: 'text',
                text: String(job.business_name || 'our business').slice(0, 100)
              }]
            }]
          }
        })
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error?.message || `WhatsApp HTTP ${response.status}`);
    }
    return data.messages?.[0]?.id || null;
  }

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${phoneId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(job.recipient).replace(/\D/g, ''),
        type: 'text',
        text: { preview_url: false, body: job.message }
      })
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || `WhatsApp HTTP ${response.status}`);
  }
  return data.messages?.[0]?.id || null;
}

async function sendSms(job) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) throw new Error('Twilio SMS is not configured');

  const body = new URLSearchParams({
    To: String(job.recipient),
    From: from,
    Body: job.message
  });

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Twilio HTTP ${response.status}`);
  return data.sid || null;
}

async function deliver(job) {
  if (job.channel === 'email') return sendEmail(job);
  if (job.channel === 'whatsapp') return sendWhatsApp(job);
  if (job.channel === 'sms') return sendSms(job);
  throw new Error(`Unsupported channel: ${job.channel}`);
}

async function processQueue() {
  const client = await getClient();
  let jobs = [];

  try {
    await client.query('BEGIN');
    const selected = await client.query(`
      SELECT *
      FROM booking_notification_queue
      WHERE status IN ('pending','failed')
        AND (
          event_type NOT IN ('followup_thank_you','followup_review','followup_rebooking')
          OR $1::boolean = TRUE
        )
        AND next_attempt_at <= NOW()
        AND scheduled_at <= NOW()
        AND attempts < max_attempts
      ORDER BY scheduled_at ASC
      LIMIT 10
      FOR UPDATE SKIP LOCKED
    `, [process.env.WHATSAPP_FOLLOWUPS_LIVE === 'true']);

    jobs = selected.rows;

    for (const job of jobs) {
      await client.query(`
        UPDATE booking_notification_queue
        SET status = 'processing', attempts = attempts + 1,
            updated_at = NOW()
        WHERE id = $1
      `, [job.id]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  for (const job of jobs) {
    try {
      const consentAllowed = await hasCurrentConsent(job);

      if (!consentAllowed) {
        await query(`
          UPDATE booking_notification_queue
          SET status = 'cancelled', last_error = 'Consent missing or withdrawn',
              updated_at = NOW()
          WHERE id = $1
        `, [job.id]);

        await query(`
          INSERT INTO booking_notification_logs
            (tenant_id, booking_id, queue_id, channel, event_type,
             recipient, status, error_message)
          VALUES ($1,$2,$3,$4,$5,$6,'cancelled','Consent missing or withdrawn')
        `, [
          job.tenant_id, job.booking_id, job.id, job.channel,
          job.event_type, job.recipient
        ]);
        continue;
      }

      const providerId = await deliver(job);

      await query(`
        UPDATE booking_notification_queue
        SET status = 'sent', provider_message_id = $2,
            sent_at = NOW(), updated_at = NOW(), last_error = NULL
        WHERE id = $1
      `, [job.id, providerId]);

      await query(`
        INSERT INTO booking_notification_logs
          (tenant_id, booking_id, queue_id, channel, event_type,
           recipient, status, provider_message_id)
        VALUES ($1,$2,$3,$4,$5,$6,'sent',$7)
      `, [
        job.tenant_id, job.booking_id, job.id, job.channel,
        job.event_type, job.recipient, providerId
      ]);
    } catch (error) {
      const message = String(error.message || error).slice(0, 1500);
      const nextAttempt = Math.min(60, 2 ** Math.min(job.attempts + 1, 6));

      await query(`
        UPDATE booking_notification_queue
        SET status = CASE
              WHEN attempts >= max_attempts THEN 'failed'
              ELSE 'pending'
            END,
            next_attempt_at = NOW() + ($2 * INTERVAL '1 minute'),
            last_error = $3,
            updated_at = NOW()
        WHERE id = $1
      `, [job.id, nextAttempt, message]);

      await query(`
        INSERT INTO booking_notification_logs
          (tenant_id, booking_id, queue_id, channel, event_type,
           recipient, status, error_message)
        VALUES ($1,$2,$3,$4,$5,$6,'failed',$7)
      `, [
        job.tenant_id, job.booking_id, job.id, job.channel,
        job.event_type, job.recipient, message
      ]);
    }
  }
}


const FOLLOWUP_EVENTS = [
  'followup_thank_you',
  'followup_review',
  'followup_rebooking'
];

function buildFollowupMessage(booking, eventType, language = 'auto') {
  const lang = String(language || 'auto').toLowerCase();
  const hindi = lang === 'hi' || lang === 'hindi';
  const hinglish = lang === 'hinglish';

  const name = booking.customer_name || 'Customer';
  const service = booking.service_name || 'service';
  const business = booking.display_name || 'our business';

  const messages = {
    followup_thank_you: hindi
      ? `नमस्ते ${name}, ${business} आने के लिए धन्यवाद! हमें आपकी सेवा करके खुशी हुई। फिर मिलेंगे।`
      : hinglish
        ? `Hi ${name}, ${business} visit karne ke liye thank you! Aapse milkar achha laga. Phir milenge!`
        : `Hi ${name}, thank you for visiting ${business} for ${service}. We appreciate your trust and look forward to seeing you again!`,
    followup_review: hindi
      ? `नमस्ते ${name}, आपकी ${service} सेवा का अनुभव कैसा रहा? कृपया अपना feedback साझा करें। धन्यवाद!`
      : hinglish
        ? `Hi ${name}, aapka ${service} experience kaisa raha? Please apna feedback share karein. Thank you!`
        : `Hi ${name}, how was your ${service} experience at ${business}? We would appreciate your feedback. Thank you!`,
    followup_rebooking: hindi
      ? `नमस्ते ${name}, ${business} में आपका स्वागत फिर से है। अपनी अगली appointment book करना चाहेंगे?`
      : hinglish
        ? `Hi ${name}, ${business} mein aapka phir se welcome hai! Apni next appointment book karna chahenge?`
        : `Hi ${name}, it may be time for your next visit to ${business}. We would be happy to help you book again!`
  };

  return messages[eventType] || '';
}

async function scheduleCompletedBookingFollowups() {
  const result = await query(`
    SELECT b.id, b.tenant_id, b.phone, b.customer_name, b.service_name,
           b.completed_at, s.followups_enabled, s.whatsapp_enabled,
           s.thank_you_delay_hours, s.review_delay_days,
           s.rebooking_delay_days, s.followup_language,
           bp.display_name,
           COALESCE(cp.preferred_language, s.followup_language, 'auto') AS customer_language
    FROM bookings b
    JOIN booking_notification_settings s ON s.tenant_id = b.tenant_id
    LEFT JOIN business_profiles bp ON bp.tenant_id = b.tenant_id
    LEFT JOIN customer_profiles cp
      ON cp.tenant_id = b.tenant_id AND cp.phone = b.phone
    WHERE b.status = 'completed'
      AND b.completed_at IS NOT NULL
      AND s.followups_enabled = TRUE
      AND s.whatsapp_enabled = TRUE
      AND b.phone IS NOT NULL
      AND b.completed_at >= NOW() - INTERVAL '400 days'
    ORDER BY b.completed_at ASC
    LIMIT 200
  `);

  const delays = {
    followup_thank_you: row => Number(row.thank_you_delay_hours || 2) * 60 * 60 * 1000,
    followup_review: row => Number(row.review_delay_days || 3) * 24 * 60 * 60 * 1000,
    followup_rebooking: row => Number(row.rebooking_delay_days || 30) * 24 * 60 * 60 * 1000
  };

  for (const booking of result.rows) {
    const phone = String(booking.phone).trim();
    if (!phone) continue;

    const consent = await query(`
      SELECT consent_given
      FROM booking_notification_consents
      WHERE tenant_id = $1 AND channel = 'whatsapp'
        AND customer_phone = $2
      LIMIT 1
    `, [booking.tenant_id, phone]);

    if (consent.rows[0]?.consent_given !== true) continue;

    for (const eventType of FOLLOWUP_EVENTS) {
      const dueAt = new Date(
        new Date(booking.completed_at).getTime() + delays[eventType](booking)
      );

      // Enqueue overdue follow-ups immediately if the worker was offline.
      const now = new Date();
      const scheduledAt = dueAt > now ? dueAt : now;

      const message = buildFollowupMessage(
        booking, eventType, booking.customer_language
      );

      await query(`
        INSERT INTO booking_notification_queue
          (tenant_id, booking_id, event_type, channel, recipient,
           message, scheduled_at, next_attempt_at)
        VALUES ($1,$2,$3,'whatsapp',$4,$5,$6,$6)
        ON CONFLICT DO NOTHING
      `, [
        booking.tenant_id, booking.id, eventType,
        phone, message, scheduledAt
      ]);
    }
  }
}

async function hasCurrentConsent(job) {
  const column = job.channel === 'email' ? 'customer_email' : 'customer_phone';
  const recipient = job.channel === 'email'
    ? String(job.recipient || '').trim().toLowerCase()
    : String(job.recipient || '').trim();

  const result = await query(`
    SELECT consent_given
    FROM booking_notification_consents
    WHERE tenant_id = $1 AND channel = $2 AND ${column} = $3
    LIMIT 1
  `, [job.tenant_id, job.channel, recipient]);

  return result.rows[0]?.consent_given === true;
}

async function recoverStaleProcessingJobs() {
  const result = await query(`
    UPDATE booking_notification_queue
    SET status = CASE
          WHEN attempts >= max_attempts THEN 'failed'
          ELSE 'pending'
        END,
        next_attempt_at = CASE
          WHEN attempts >= max_attempts THEN next_attempt_at
          ELSE NOW() + INTERVAL '1 minute'
        END,
        last_error = CASE
          WHEN COALESCE(last_error, '') = ''
            THEN 'Recovered after worker interruption; delivery outcome may be unknown.'
          ELSE LEFT(last_error || ' | Recovered after worker interruption; delivery outcome may be unknown.', 1500)
        END,
        updated_at = NOW()
    WHERE status = 'processing'
      AND updated_at < NOW() - INTERVAL '15 minutes'
    RETURNING id, status
  `);

  if (result.rowCount > 0) {
    console.warn(
      `[Booking Notifications] Recovered ${result.rowCount} stale job(s).`
    );
  }
}

async function scheduleUpcomingReminders() {
  const result = await query(`
    SELECT b.id, b.booking_date, b.booking_time,
           s.reminder_24h, s.reminder_2h
    FROM bookings b
    JOIN booking_notification_settings s ON s.tenant_id = b.tenant_id
    WHERE b.status IN ('pending','confirmed')
      AND (b.booking_date + b.booking_time) >=
          (NOW() AT TIME ZONE 'Asia/Kolkata')
      AND (b.booking_date + b.booking_time) <=
          ((NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '26 hours')
    ORDER BY b.booking_date, b.booking_time
    LIMIT 200
  `);

  for (const booking of result.rows) {
    const appointment = new Date(
      `${String(booking.booking_date).slice(0, 10)}T${String(booking.booking_time).slice(0, 8)}+05:30`
    );

    if (booking.reminder_24h) {
      const at = new Date(appointment.getTime() - 24 * 60 * 60 * 1000);
      if (at > new Date()) {
        await enqueueBookingNotifications(booking.id, 'reminder_24h', at);
      }
    }

    if (booking.reminder_2h) {
      const at = new Date(appointment.getTime() - 2 * 60 * 60 * 1000);
      if (at > new Date()) {
        await enqueueBookingNotifications(booking.id, 'reminder_2h', at);
      }
    }
  }
}

let workerStarted = false;
let workerBusy = false;

export function startBookingNotificationWorker() {
  if (workerStarted) return;
  workerStarted = true;

  const tick = async () => {
    if (workerBusy) return;
    workerBusy = true;
    try {
      await recoverStaleProcessingJobs();
      await scheduleUpcomingReminders();
      await scheduleCompletedBookingFollowups();
      await processQueue();
    } catch (error) {
      console.error('[Booking Notifications]', error.message);
    } finally {
      workerBusy = false;
    }
  };

  setTimeout(tick, 5000);
  setInterval(tick, 60_000);
}

export function registerBookingNotificationRoutes(app, middleware) {
  const {
    authenticate, requireTenant, checkTenant,
    requireOwner, requireActiveSubscription
  } = middleware;

  const access = [
    authenticate, requireTenant, checkTenant,
    requireOwner, requireActiveSubscription
  ];

  app.get('/api/booking-notifications/settings', ...access,
    asyncRoute(async (req, res) => {
      const result = await query(`
        INSERT INTO booking_notification_settings (tenant_id)
        VALUES ($1)
        ON CONFLICT (tenant_id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id
        RETURNING *
      `, [req.auth.tenantId]);
      res.json({ settings: result.rows[0] });
    })
  );

  app.put('/api/booking-notifications/settings', ...access,
    asyncRoute(async (req, res) => {
      const allowed = {
        email_enabled: 'boolean',
        whatsapp_enabled: 'boolean',
        sms_enabled: 'boolean',
        reminder_24h: 'boolean',
        reminder_2h: 'boolean',
        confirmation_enabled: 'boolean',
        cancellation_enabled: 'boolean',
        reschedule_enabled: 'boolean',
        followups_enabled: 'boolean',
        followup_ai_enabled: 'boolean',
        thank_you_delay_hours: 'integer',
        review_delay_days: 'integer',
        rebooking_delay_days: 'integer',
        followup_language: 'language'
      };

      const values = [];
      const assignments = [];

      for (const [key, type] of Object.entries(allowed)) {
        if (!Object.hasOwn(req.body || {}, key)) continue;
        const value = req.body[key];

        if (type === 'boolean' && typeof value !== 'boolean') {
          return res.status(400).json({ error: `${key} must be boolean` });
        }
        if (type === 'integer' &&
            (!Number.isInteger(value) || value < 1 || value > 365)) {
          return res.status(400).json({ error: `${key} must be an integer from 1 to 365` });
        }
        if (type === 'language' &&
            !['auto','en','hi','hinglish'].includes(String(value).toLowerCase())) {
          return res.status(400).json({ error: 'Invalid followup_language' });
        }

        values.push(type === 'language' ? String(value).toLowerCase() : value);
        assignments.push(`${key} = $${values.length + 1}`);
      }

      await query(`
        INSERT INTO booking_notification_settings (tenant_id)
        VALUES ($1)
        ON CONFLICT (tenant_id) DO NOTHING
      `, [req.auth.tenantId]);

      if (assignments.length) {
        await query(`
          UPDATE booking_notification_settings
          SET ${assignments.join(', ')}, updated_at = NOW()
          WHERE tenant_id = $1
        `, [req.auth.tenantId, ...values]);
      }

      const result = await query(`
        SELECT * FROM booking_notification_settings WHERE tenant_id = $1
      `, [req.auth.tenantId]);

      res.json({ settings: result.rows[0] });
    })
  );

  app.post('/api/booking-notifications/consents', ...access,
    asyncRoute(async (req, res) => {
      const channel = String(req.body.channel || '').trim();
      const consent = req.body.consent === true;

      if (!['email', 'whatsapp', 'sms'].includes(channel)) {
        return res.status(400).json({ error: 'Valid channel is required' });
      }

      let result;

      if (channel === 'email') {
        const email = String(req.body.email || '').trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return res.status(400).json({ error: 'Valid customer email is required' });
        }

        result = await query(`
          INSERT INTO booking_notification_consents
            (tenant_id, customer_phone, customer_email, channel,
             consent_given, consent_source, consent_at, updated_at)
          VALUES ($1,NULL,$2,'email',$3,'owner_dashboard',
                  CASE WHEN $3 THEN NOW() ELSE NULL END,NOW())
          ON CONFLICT (tenant_id, customer_email, channel)
            WHERE customer_email IS NOT NULL
          DO UPDATE SET consent_given = EXCLUDED.consent_given,
            consent_source = EXCLUDED.consent_source,
            consent_at = EXCLUDED.consent_at,
            updated_at = NOW()
          RETURNING *
        `, [req.auth.tenantId, email, consent]);
      } else {
        const phone = String(req.body.phone || '').trim();

        if (!phone) {
          return res.status(400).json({ error: 'Valid customer phone is required' });
        }

        result = await query(`
          INSERT INTO booking_notification_consents
            (tenant_id, customer_phone, customer_email, channel,
             consent_given, consent_source, consent_at, updated_at)
          VALUES ($1,$2,NULL,$3,$4,'owner_dashboard',
                  CASE WHEN $4 THEN NOW() ELSE NULL END,NOW())
          ON CONFLICT (tenant_id, customer_phone, channel)
          DO UPDATE SET consent_given = EXCLUDED.consent_given,
            consent_source = EXCLUDED.consent_source,
            consent_at = EXCLUDED.consent_at,
            updated_at = NOW()
          RETURNING *
        `, [req.auth.tenantId, phone, channel, consent]);
      }

      if (channel === 'whatsapp' && consent === false) {
        await query(`
          UPDATE booking_notification_queue
          SET status = 'cancelled',
              last_error = 'Customer WhatsApp opt-out',
              updated_at = NOW()
          WHERE tenant_id = $1 AND channel = 'whatsapp'
            AND recipient = $2
            AND event_type IN (
              'followup_thank_you','followup_review','followup_rebooking'
            )
            AND status IN ('pending','failed')
        `, [req.auth.tenantId, String(req.body.phone || '').trim()]);
      }

      res.json({ consent: result.rows[0] });
    })
  );

  app.get('/api/booking-notifications/followups/preview', ...access,
    asyncRoute(async (req, res) => {
      const bookingId = String(req.query.bookingId || '').trim();
      if (!bookingId) return res.status(400).json({ error: 'bookingId is required' });

      const result = await query(`
        SELECT b.id, b.customer_name, b.service_name, b.phone,
               bp.display_name,
               COALESCE(cp.preferred_language, s.followup_language, 'auto') AS language
        FROM bookings b
        LEFT JOIN business_profiles bp ON bp.tenant_id = b.tenant_id
        LEFT JOIN booking_notification_settings s ON s.tenant_id = b.tenant_id
        LEFT JOIN customer_profiles cp
          ON cp.tenant_id = b.tenant_id AND cp.phone = b.phone
        WHERE b.tenant_id = $1 AND b.id = $2
        LIMIT 1
      `, [req.auth.tenantId, bookingId]);

      if (!result.rowCount) return res.status(404).json({ error: 'Booking not found' });

      const booking = result.rows[0];
      res.json({
        previewOnly: true,
        liveSending: process.env.WHATSAPP_FOLLOWUPS_LIVE === 'true',
        messages: FOLLOWUP_EVENTS.map(eventType => ({
          eventType,
          message: buildFollowupMessage(booking, eventType, booking.language)
        }))
      });
    })
  );

  app.get('/api/booking-notifications/history', ...access,
    asyncRoute(async (req, res) => {
      const search = String(req.query.search || '').trim();

      if (search.length < 2) {
        return res.status(400).json({
          error: 'Enter at least 2 characters to search.'
        });
      }

      const pattern = `%${search}%`;

      const result = await query(`
        SELECT
          l.id,
          l.booking_id,
          l.channel,
          l.event_type,
          l.recipient,
          l.status,
          l.error_message,
          l.created_at,
          b.customer_name,
          b.service_name,
          b.status AS booking_status
        FROM booking_notification_logs l
        LEFT JOIN bookings b
          ON b.id = l.booking_id
         AND b.tenant_id = l.tenant_id
        WHERE l.tenant_id = $1
          AND l.channel = 'whatsapp'
          AND (
            COALESCE(b.customer_name, '') ILIKE $2
            OR COALESCE(l.recipient, '') ILIKE $2
          )
        ORDER BY l.created_at DESC
        LIMIT 100
      `, [req.auth.tenantId, pattern]);

      const scheduled = await query(`
        SELECT
          q.id::text || '-queue' AS id,
          q.booking_id,
          q.channel,
          q.event_type,
          q.recipient,
          CASE
            WHEN q.status = 'pending' THEN 'scheduled'
            ELSE q.status
          END AS status,
          q.last_error AS error_message,
          q.scheduled_at AS created_at,
          b.customer_name,
          b.service_name,
          b.status AS booking_status
        FROM booking_notification_queue q
        LEFT JOIN bookings b
          ON b.id = q.booking_id
         AND b.tenant_id = q.tenant_id
        WHERE q.tenant_id = $1
          AND q.channel = 'whatsapp'
          AND q.status IN ('pending', 'processing')
          AND (
            COALESCE(b.customer_name, '') ILIKE $2
            OR COALESCE(q.recipient, '') ILIKE $2
          )
        ORDER BY q.scheduled_at DESC
        LIMIT 100
      `, [req.auth.tenantId, pattern]);

      const history = [...result.rows, ...scheduled.rows]
        .sort((a, b) =>
          new Date(b.created_at).getTime() -
          new Date(a.created_at).getTime()
        )
        .slice(0, 100);

      res.json({ history });
    })
  );

  app.get('/api/booking-notifications/logs', ...access,
    asyncRoute(async (req, res) => {
      const result = await query(`
        SELECT id, booking_id, channel, event_type, recipient,
               status, error_message, created_at
        FROM booking_notification_logs
        WHERE tenant_id = $1
        ORDER BY created_at DESC
        LIMIT 100
      `, [req.auth.tenantId]);
      res.json({ logs: result.rows });
    })
  );

  app.get('/api/booking-notifications/queue', ...access,
    asyncRoute(async (req, res) => {
      const result = await query(`
        SELECT status, COUNT(*)::int AS count
        FROM booking_notification_queue
        WHERE tenant_id = $1
        GROUP BY status
      `, [req.auth.tenantId]);
      res.json({ queue: result.rows });
    })
  );

  app.get('/api/booking-notifications/analytics', ...access,
    asyncRoute(async (req, res) => {
      const tenantId = req.auth.tenantId;

      const [summaryResult, queueResult, channelResult, eventResult, failuresResult] =
        await Promise.all([
          query(`
            SELECT
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
              COALESCE(
                ROUND(
                  100.0 * COUNT(*) FILTER (WHERE status = 'sent')
                  / NULLIF(COUNT(*), 0), 1
                ), 0
              )::float AS success_rate
            FROM booking_notification_logs
            WHERE tenant_id = $1
              AND created_at >= NOW() - INTERVAL '30 days'
          `, [tenantId]),

          query(`
            SELECT status, COUNT(*)::int AS count
            FROM booking_notification_queue
            WHERE tenant_id = $1
            GROUP BY status
          `, [tenantId]),

          query(`
            SELECT
              channel,
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
              COALESCE(
                ROUND(
                  100.0 * COUNT(*) FILTER (WHERE status = 'sent')
                  / NULLIF(COUNT(*), 0), 1
                ), 0
              )::float AS success_rate
            FROM booking_notification_logs
            WHERE tenant_id = $1
              AND created_at >= NOW() - INTERVAL '30 days'
            GROUP BY channel
            ORDER BY total DESC
          `, [tenantId]),

          query(`
            SELECT
              event_type,
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
            FROM booking_notification_logs
            WHERE tenant_id = $1
              AND created_at >= NOW() - INTERVAL '30 days'
            GROUP BY event_type
            ORDER BY total DESC
          `, [tenantId]),

          query(`
            SELECT id, booking_id, channel, event_type, recipient,
                   error_message, created_at
            FROM booking_notification_logs
            WHERE tenant_id = $1
              AND status = 'failed'
              AND created_at >= NOW() - INTERVAL '30 days'
            ORDER BY created_at DESC
            LIMIT 20
          `, [tenantId])
        ]);

      const summary = summaryResult.rows[0] || {
        total: 0, sent: 0, failed: 0, success_rate: 0
      };

      const queue = {
        pending: 0,
        processing: 0,
        sent: 0,
        failed: 0,
        cancelled: 0
      };

      for (const row of queueResult.rows) {
        queue[row.status] = Number(row.count || 0);
      }

      res.json({
        period: '30 days',
        summary,
        queue,
        channels: channelResult.rows,
        events: eventResult.rows,
        recentFailures: failuresResult.rows
      });
    })
  );}

