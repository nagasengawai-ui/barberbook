
import { createHash, randomBytes } from 'node:crypto';
import { query, transaction } from '../db/index.js';
import QRCode from 'qrcode';
import { frontendOrigin } from '../config/env.js';
import { publicLimiter } from '../middleware/rateLimiters.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const token = () => `Q${randomBytes(4).toString('hex').toUpperCase()}`;
const tracking = () => randomBytes(32).toString('hex');
const fail = (message, status = 400) => { const e = new Error(message); e.status = status; throw e; };
const clean = (v, max = 180) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const activeStatuses = ['called', 'in_service'];

export function registerQueueRoutes(app, middleware) {
  const { authenticate, requireTenant, checkTenant, requireOwner, requireActiveSubscription } = middleware;
  const owner = [authenticate, requireTenant, checkTenant, requireOwner, requireActiveSubscription];
  const member = [authenticate, requireTenant, checkTenant, requireActiveSubscription];
  const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req,res,next)).catch(next);

  async function currentQueue(client, tenantId, create = true) {
    let r = await client.query(
      `SELECT * FROM shop_queues WHERE tenant_id=$1 AND queue_date=CURRENT_DATE FOR UPDATE`,
      [tenantId]
    );
    if (!r.rowCount && create) {
      r = await client.query(
        `INSERT INTO shop_queues(tenant_id) VALUES($1)
         ON CONFLICT(tenant_id,queue_date) DO UPDATE SET updated_at=NOW()
         RETURNING *`, [tenantId]
      );
    }
    return r.rows[0] || null;
  }

  async function estimate(client, queueId, entryId = null) {
    const r = await client.query(`
      SELECT
        (
          SELECT COALESCE(SUM(w.duration_minutes),0)::int
          FROM queue_entries w
          WHERE w.queue_id=$1
            AND w.status='waiting'
            AND (
              $2::uuid IS NULL
              OR w.sequence_number < (
                SELECT target.sequence_number
                FROM queue_entries target
                WHERE target.id=$2 AND target.queue_id=$1
              )
            )
        ) AS waiting_minutes,

        (
          SELECT COALESCE(SUM(
            GREATEST(
              0,
              COALESCE(active.duration_minutes,30) -
              CASE
                WHEN active.status='in_service' AND active.started_at IS NOT NULL
                THEN FLOOR(EXTRACT(EPOCH FROM (NOW()-active.started_at))/60)::int
                ELSE 0
              END
            )
          ),0)::int
          FROM queue_entries active
          WHERE active.queue_id=$1
            AND active.status IN ('called','in_service')
        ) AS active_remaining_minutes,

        (
          SELECT COUNT(*)::int
          FROM staff s
          WHERE s.tenant_id=(
            SELECT tenant_id FROM shop_queues WHERE id=$1
          )
          AND s.active=true
        ) AS active_staff_count
    `, [queueId, entryId]);

    const waitingMinutes = Number(r.rows[0]?.waiting_minutes || 0);
    const activeRemaining = Number(r.rows[0]?.active_remaining_minutes || 0);
    const staffCount = Math.max(1, Number(r.rows[0]?.active_staff_count) || 1);

    return Math.ceil((waitingMinutes + activeRemaining) / staffCount);
  }
  async function addEntry(client, { tenantId, queue, body, source }) {
    const serviceId = body.serviceId || null;
    if (serviceId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(serviceId)) fail('Invalid service');
    let service = null;
    if (serviceId) {
      const sr = await client.query(
        `SELECT id,name,duration FROM services WHERE id=$1 AND tenant_id=$2 AND active=true`,
        [serviceId, tenantId]
      );
      if (!sr.rowCount) fail('Selected service is unavailable', 404);
      service = sr.rows[0];
    } else {
      const sr = await client.query(
        `SELECT id,name,duration FROM services WHERE tenant_id=$1 AND active=true ORDER BY name LIMIT 1`,
        [tenantId]
      );
      if (!sr.rowCount) fail('This shop has not added any active services yet', 409);
      service = sr.rows[0];
    }

    const name = clean(body.customerName, 180) || null;
    const phone = clean(body.customerPhone, 30).replace(/[^\d+]/g, '') || null;
    if (source !== 'manual' && !name) fail('Please enter your name');
    if (body.preferenceType === 'preferred' && !body.preferredStaffId) fail('Select your preferred staff member');

    if (body.preferredStaffId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.preferredStaffId)) {
        fail('Invalid preferred staff selection');
      }

      const staff = await client.query(
        `SELECT id FROM staff WHERE id=$1 AND tenant_id=$2 AND active=true`,
        [body.preferredStaffId, tenantId]
      );

      if (!staff.rowCount) fail('Preferred staff member is unavailable');

      const serviceCheck = await client.query(`
        SELECT
          EXISTS(
            SELECT 1 FROM staff_services
            WHERE tenant_id=$1 AND service_id=$2
          ) AS service_has_assignments,
          EXISTS(
            SELECT 1 FROM staff_services
            WHERE tenant_id=$1 AND service_id=$2 AND staff_id=$3
          ) AS staff_can_perform
      `, [tenantId, service.id, body.preferredStaffId]);

      if (
        serviceCheck.rows[0].service_has_assignments &&
        !serviceCheck.rows[0].staff_can_perform
      ) {
        fail('Selected staff member cannot perform this service', 409);
      }
    }

    const count = await client.query(
      `SELECT COUNT(*)::int AS total FROM queue_entries
       WHERE queue_id=$1 AND status IN ('waiting','called','in_service')`, [queue.id]
    );
    if (count.rows[0].total >= queue.capacity) fail('Queue is currently full. Please try again later.', 409);

    const seq = await client.query(
      `UPDATE shop_queues SET next_sequence=next_sequence+1,updated_at=NOW()
       WHERE id=$1 RETURNING next_sequence-1 AS sequence`, [queue.id]
    );
    const sequence = seq.rows[0].sequence;
    const publicToken = token();
    const secret = tracking();
    const r = await client.query(`
      INSERT INTO queue_entries(
        tenant_id,queue_id,sequence_number,token,tracking_token_hash,
        customer_name,customer_phone,service_id,service_name,duration_minutes,
        preference_type,preferred_staff_id,entry_source
      ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING id,token,sequence_number,status,service_name,duration_minutes,created_at
    `, [
      tenantId, queue.id, sequence, publicToken, hash(secret), name, phone,
      service.id, service.name, Number(service.duration) || 30,
      body.preferenceType === 'preferred' ? 'preferred' : 'any',
      body.preferenceType === 'preferred' ? body.preferredStaffId : null, source
    ]);
    await client.query(
      `INSERT INTO queue_events(tenant_id,queue_entry_id,event_type,to_status,metadata)
       VALUES($1,$2,'joined','waiting',$3::jsonb)`,
      [tenantId, r.rows[0].id, JSON.stringify({ source })]
    );
    const wait = await estimate(client, queue.id, r.rows[0].id);
    await client.query(`UPDATE queue_entries SET estimated_wait_minutes=$2 WHERE id=$1`, [r.rows[0].id, wait]);
    return { ...r.rows[0], estimatedWaitMinutes: wait, trackingToken: secret };
  }

  app.get('/api/queue/live', ...member, asyncRoute(async (req,res) => {
    const tenantId = req.auth.tenantId;
    const r = await query(`
      SELECT q.*,e.id,e.token,e.sequence_number,e.customer_name,e.customer_phone,
        e.service_name,e.duration_minutes,e.preference_type,e.preferred_staff_id,
        e.assigned_staff_id,e.status AS entry_status,e.entry_source,
        e.estimated_wait_minutes,e.created_at AS joined_at,e.called_at,e.started_at,
        s.name AS assigned_staff_name,ps.name AS preferred_staff_name
      FROM shop_queues q
      LEFT JOIN queue_entries e ON e.queue_id=q.id
      LEFT JOIN staff s ON s.id=e.assigned_staff_id AND s.tenant_id=e.tenant_id
      LEFT JOIN staff ps ON ps.id=e.preferred_staff_id AND ps.tenant_id=e.tenant_id
      WHERE q.tenant_id=$1 AND q.queue_date=CURRENT_DATE
      ORDER BY e.sequence_number ASC
    `,[tenantId]);
    const [staff,services] = await Promise.all([
      query(`SELECT s.id,s.name,s.role,s.active,
        (SELECT COUNT(*)::int FROM queue_entries e WHERE e.tenant_id=s.tenant_id
          AND e.assigned_staff_id=s.id AND e.status IN ('called','in_service')) AS active_jobs
        FROM staff s WHERE s.tenant_id=$1 AND s.active=true ORDER BY s.name`,[tenantId]),
      query(`SELECT id,name,duration FROM services WHERE tenant_id=$1 AND active=true ORDER BY name`,[tenantId])
    ]);
    const q = r.rows[0] || null;
    res.json({
      queue: q ? { id:q.id,status:q.status,capacity:q.capacity,qrEnabled:q.qr_enabled,allowPublicJoin:q.allow_public_join } : null,
      entries: (() => {
        const queueEntries = r.rows.filter(x => x.id);

        const activeRemainingMinutes = queueEntries
          .filter(x => ['called', 'in_service'].includes(x.entry_status))
          .reduce((total, x) => {
            const duration = Number(x.duration_minutes) || 30;
            const elapsed = x.entry_status === 'in_service' && x.started_at
              ? Math.floor((Date.now() - new Date(x.started_at).getTime()) / 60000)
              : 0;

            return total + Math.max(0, duration - Math.max(0, elapsed));
          }, 0);

        const staffCount = Math.max(1, staff.rows.length);

        return queueEntries.map(x => {
          const aheadMinutes = queueEntries
            .filter(y =>
              y.entry_status === 'waiting' &&
              Number(y.sequence_number) < Number(x.sequence_number)
            )
            .reduce((total, y) => total + (Number(y.duration_minutes) || 30), 0);

          const estimatedWaitMinutes = Math.ceil(
            (aheadMinutes + activeRemainingMinutes) / staffCount
          );

          return {
            id:x.id,token:x.token,sequenceNumber:x.sequence_number,customerName:x.customer_name,
            customerPhone:x.customer_phone,serviceName:x.service_name,durationMinutes:x.duration_minutes,
            preferenceType:x.preference_type,preferredStaffId:x.preferred_staff_id,
            preferredStaffName:x.preferred_staff_name,assignedStaffId:x.assigned_staff_id,
            assignedStaffName:x.assigned_staff_name,status:x.entry_status,source:x.entry_source,
            estimatedWaitMinutes,joinedAt:x.joined_at,calledAt:x.called_at,startedAt:x.started_at
          };
        });
      })(),
      staff:staff.rows,services:services.rows,
      summary:{
        waiting:r.rows.filter(x=>x.entry_status==='waiting').length,
        active:r.rows.filter(x=>activeStatuses.includes(x.entry_status)).length,
        completed:r.rows.filter(x=>x.entry_status==='completed').length
      }
    });
  }));

  app.get('/api/queue/qr', ...member, asyncRoute(async (req,res) => {
    const slug = req.tenant?.slug;
    if (!slug) fail('Shop URL is unavailable',409);
    const joinUrl = `${req.get('origin') || frontendOrigin}/queue/${encodeURIComponent(slug)}`;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      errorCorrectionLevel: 'M', margin: 2, width: 320
    });
    res.json({ joinUrl, qrDataUrl });
  }));

  app.get('/api/queue/settings', ...owner, asyncRoute(async (req,res) => {
    const q = await transaction(client => currentQueue(client,req.auth.tenantId));
    res.json({queue:{status:q.status,capacity:q.capacity,qrEnabled:q.qr_enabled,allowPublicJoin:q.allow_public_join}});
  }));

  app.patch('/api/queue/settings', ...owner, asyncRoute(async (req,res) => {
    const { status,capacity,qrEnabled,allowPublicJoin } = req.body || {};
    if (status !== undefined && !['open','paused','closed'].includes(status)) fail('Invalid queue status');
    if (capacity !== undefined && (!Number.isInteger(Number(capacity)) || Number(capacity)<1 || Number(capacity)>2000)) fail('Capacity must be between 1 and 2000');
    const q = await transaction(async client => {
      const current = await currentQueue(client,req.auth.tenantId);
      const r = await client.query(`
        UPDATE shop_queues SET status=COALESCE($2,status),capacity=COALESCE($3,capacity),
          qr_enabled=COALESCE($4,qr_enabled),allow_public_join=COALESCE($5,allow_public_join),
          updated_at=NOW() WHERE id=$1 RETURNING *
      `,[current.id,status ?? null,capacity === undefined ? null : Number(capacity),
        typeof qrEnabled==='boolean'?qrEnabled:null,typeof allowPublicJoin==='boolean'?allowPublicJoin:null]);
      return r.rows[0];
    });
    res.json({queue:{status:q.status,capacity:q.capacity,qrEnabled:q.qr_enabled,allowPublicJoin:q.allow_public_join}});
  }));

  app.post('/api/queue/join', ...owner, asyncRoute(async (req,res) => {
    const result = await transaction(async client => {
      const q = await currentQueue(client,req.auth.tenantId);
      if (q.status!=='open') fail('Queue is paused or closed',409);
      return addEntry(client,{tenantId:req.auth.tenantId,queue:q,body:req.body||{},source:'manual'});
    });
    res.status(201).json({entry:result});
  }));

  app.get('/api/public/shops/:slug/queue/services', publicLimiter, asyncRoute(async (req,res) => {
    const t = await query(`SELECT id FROM tenants WHERE slug=$1 AND status='active' LIMIT 1`, [clean(req.params.slug,100)]);
    if (!t.rowCount) fail('Shop not found',404);
    const q = await query(`SELECT status,qr_enabled,allow_public_join FROM shop_queues WHERE tenant_id=$1 AND queue_date=CURRENT_DATE`,[t.rows[0].id]);
    if (q.rowCount && (q.rows[0].status!=='open' || !q.rows[0].qr_enabled || !q.rows[0].allow_public_join)) fail('Online queue joining is paused by this shop',409);
    const s = await query(`SELECT id,name,duration FROM services WHERE tenant_id=$1 AND active=true ORDER BY name`,[t.rows[0].id]);
    res.json({services:s.rows});
  }));

  app.post('/api/public/shops/:slug/queue/join', publicLimiter, asyncRoute(async (req,res) => {
    const tenantResult = await query(
      `SELECT t.id FROM tenants t WHERE t.slug=$1 AND t.status='active' LIMIT 1`,
      [clean(req.params.slug,100)]
    );
    if (!tenantResult.rowCount) fail('Shop not found',404);
    const tenantId=tenantResult.rows[0].id;
    const result=await transaction(async client=>{
      const q=await currentQueue(client,tenantId);
      if (q.status!=='open' || !q.allow_public_join || !q.qr_enabled) fail('Online queue joining is unavailable right now',409);
      return addEntry(client,{tenantId,queue:q,body:req.body||{},source:'qr'});
    });
    res.status(201).json({entry:result});
  }));


  async function bookingQueueDetails(tokenHash) {
    const r = await query(`
      SELECT
        e.token, e.service_name, e.status, e.duration_minutes,
        e.created_at, e.called_at, e.started_at, e.completed_at,
        t.name AS shop_name,
        assigned.name AS assigned_staff_name,
        (
          SELECT COUNT(*)::int FROM queue_entries ahead
          WHERE ahead.queue_id=e.queue_id
            AND ahead.status='waiting'
            AND ahead.sequence_number<e.sequence_number
        ) AS people_ahead,
        (
          SELECT serving.token FROM queue_entries serving
          WHERE serving.queue_id=e.queue_id
            AND serving.status IN ('called','in_service')
          ORDER BY COALESCE(serving.started_at,serving.called_at,serving.created_at),
                   serving.sequence_number
          LIMIT 1
        ) AS current_serving_token,
        (
          SELECT COALESCE(SUM(ahead.duration_minutes),0)::int
          FROM queue_entries ahead
          WHERE ahead.queue_id=e.queue_id
            AND ahead.status='waiting'
            AND ahead.sequence_number<e.sequence_number
        ) AS ahead_minutes,
        (
          SELECT COALESCE(SUM(
            GREATEST(0,COALESCE(active.duration_minutes,30) -
              CASE
                WHEN active.status='in_service' AND active.started_at IS NOT NULL
                THEN FLOOR(EXTRACT(EPOCH FROM (NOW()-active.started_at))/60)::int
                ELSE 0
              END)
          ),0)::int
          FROM queue_entries active
          WHERE active.queue_id=e.queue_id
            AND active.status IN ('called','in_service')
        ) AS active_remaining_minutes,
        (
          SELECT COUNT(*)::int FROM staff s
          WHERE s.tenant_id=e.tenant_id AND s.active=true
        ) AS active_staff_count
      FROM queue_entries e
      JOIN tenants t ON t.id=e.tenant_id
      LEFT JOIN staff assigned
        ON assigned.id=e.assigned_staff_id AND assigned.tenant_id=e.tenant_id
      WHERE e.tracking_token_hash=$1
      LIMIT 1
    `,[tokenHash]);

    if (!r.rowCount) return null;
    const x=r.rows[0];
    const staffCount=Math.max(1,Number(x.active_staff_count)||1);
    const estimatedWaitMinutes=Math.ceil(
      (Number(x.ahead_minutes||0)+Number(x.active_remaining_minutes||0))/staffCount
    );
    const estimatedWaitMin=estimatedWaitMinutes===0
      ? 0 : Math.max(1,Math.floor(estimatedWaitMinutes*0.8));
    const estimatedWaitMax=estimatedWaitMinutes===0
      ? 5 : Math.max(estimatedWaitMin,Math.ceil(estimatedWaitMinutes*1.3+3));

    return {
      token:x.token,
      shopName:x.shop_name,
      serviceName:x.service_name,
      status:x.status,
      peopleAhead:Number(x.people_ahead||0),
      currentServingToken:x.current_serving_token,
      assignedStaffName:x.assigned_staff_name,
      estimatedWaitMinutes,
      estimatedWaitMin,
      estimatedWaitMax,
      joinedAt:x.created_at,
      calledAt:x.called_at,
      startedAt:x.started_at,
      completedAt:x.completed_at
    };
  }

  function bookingTokenHash(req) {
    const header=String(req.headers.authorization||'');
    const secret=header.replace(/^Bearer\s+/i,'').trim();
    if (!/^[a-f0-9]{64}$/i.test(secret)) fail('Invalid booking tracking link',401);
    return hash(secret);
  }

  app.get('/api/public/bookings/queue', publicLimiter, asyncRoute(async(req,res)=>{
    const tokenHash=bookingTokenHash(req);
    const found=await query(`
      SELECT e.tracking_token_hash
      FROM bookings b
      JOIN queue_entries e ON e.booking_id=b.id
      WHERE b.booking_tracking_token_hash=$1
      LIMIT 1
    `,[tokenHash]);

    if (!found.rowCount) return res.json({queue:null});
    const queue=await bookingQueueDetails(found.rows[0].tracking_token_hash);
    res.json({queue});
  }));

  app.post('/api/public/bookings/queue/check-in', publicLimiter, asyncRoute(async(req,res)=>{
    const tokenHash=bookingTokenHash(req);

    const result=await transaction(async client=>{
      const found=await client.query(`
        SELECT id,tenant_id,service_id,service_name,customer_name,
               customer_phone,booking_date,status
        FROM bookings
        WHERE booking_tracking_token_hash=$1
        FOR UPDATE
      `,[tokenHash]);

      if (!found.rowCount) fail('Booking not found',404);
      const booking=found.rows[0];

      if (String(booking.status).toLowerCase()!=='confirmed') {
        fail('Your booking must be confirmed before check-in',409);
      }

      const dateCheck=await client.query(
        `SELECT $1::date=CURRENT_DATE AS is_today`,
        [booking.booking_date]
      );
      if (!dateCheck.rows[0].is_today) {
        fail('Check-in is available only on your appointment date',409);
      }

      // Idempotency: an existing booking queue entry is returned, not duplicated.
      const existing=await client.query(`
        SELECT tracking_token_hash
        FROM queue_entries
        WHERE booking_id=$1
        LIMIT 1
      `,[booking.id]);

      if (existing.rowCount) {
        return {trackingHash:existing.rows[0].tracking_token_hash,created:false};
      }

      const q=await currentQueue(client,booking.tenant_id,false);
      if (!q || q.status!=='open') {
        fail('The shop queue is not open right now',409);
      }

      const entry=await addEntry(client,{
        tenantId:booking.tenant_id,
        queue:q,
        source:'online',
        body:{
          serviceId:booking.service_id,
          customerName:booking.customer_name,
          customerPhone:booking.customer_phone
        }
      });

      await client.query(
        `UPDATE queue_entries SET booking_id=$2 WHERE id=$1`,
        [entry.id,booking.id]
      );

      return {
        trackingHash:hash(entry.trackingToken),
        created:true
      };
    });

    const queue=await bookingQueueDetails(result.trackingHash);
    if (!queue) fail('Queue tracking could not be loaded',500);
    res.status(result.created?201:200).json({queue});
  }));
  app.get('/api/public/queue/:trackingToken', publicLimiter, asyncRoute(async(req,res)=>{
    const secret=clean(req.params.trackingToken,128);
    if(!/^[a-f0-9]{64}$/i.test(secret)) fail('Invalid tracking link',400);

    const r=await query(`
      SELECT
        e.token,
        e.service_name,
        e.status,
        e.duration_minutes,
        e.estimated_wait_minutes,
        e.created_at,
        e.called_at,
        e.started_at,
        e.completed_at,

        t.name AS shop_name,

        assigned.name AS assigned_staff_name,

        (
          SELECT COUNT(*)::int
          FROM queue_entries ahead
          WHERE ahead.queue_id=e.queue_id
            AND ahead.status='waiting'
            AND ahead.sequence_number<e.sequence_number
        ) AS people_ahead,

        (
          SELECT token
          FROM queue_entries serving
          WHERE serving.queue_id=e.queue_id
            AND serving.status IN ('called','in_service')
          ORDER BY
            COALESCE(serving.started_at,serving.called_at,serving.created_at),
            serving.sequence_number
          LIMIT 1
        ) AS current_serving_token,

        (
          SELECT COALESCE(SUM(ahead.duration_minutes),0)::int
          FROM queue_entries ahead
          WHERE ahead.queue_id=e.queue_id
            AND ahead.status='waiting'
            AND ahead.sequence_number<e.sequence_number
        ) AS ahead_minutes,

        (
          SELECT COALESCE(SUM(
            GREATEST(
              0,
              COALESCE(active.duration_minutes,30) -
              CASE
                WHEN active.status='in_service' AND active.started_at IS NOT NULL
                THEN FLOOR(EXTRACT(EPOCH FROM (NOW()-active.started_at))/60)::int
                ELSE 0
              END
            )
          ),0)::int
          FROM queue_entries active
          WHERE active.queue_id=e.queue_id
            AND active.status IN ('called','in_service')
        ) AS active_remaining_minutes,

        (
          SELECT COUNT(*)::int
          FROM staff s
          WHERE s.tenant_id=e.tenant_id AND s.active=true
        ) AS active_staff_count

      FROM queue_entries e
      JOIN tenants t ON t.id=e.tenant_id
      LEFT JOIN staff assigned
        ON assigned.id=e.assigned_staff_id
       AND assigned.tenant_id=e.tenant_id
      WHERE e.tracking_token_hash=$1
      LIMIT 1
    `,[hash(secret)]);

    if(!r.rowCount) fail('Tracking link not found',404);

    const x=r.rows[0];

    const staffCount=Math.max(1,Number(x.active_staff_count)||1);

    const workload=
      Number(x.ahead_minutes||0)+
      Number(x.active_remaining_minutes||0);

    const estimatedWaitMinutes=Math.ceil(workload/staffCount);

    const estimatedWaitMin=estimatedWaitMinutes===0
      ? 0
      : Math.max(1,Math.floor(estimatedWaitMinutes*0.8));

    const estimatedWaitMax=estimatedWaitMinutes===0
      ? 5
      : Math.max(estimatedWaitMin,Math.ceil(estimatedWaitMinutes*1.3+3));

    res.json({
      token:x.token,
      shopName:x.shop_name,
      serviceName:x.service_name,
      status:x.status,
      peopleAhead:Number(x.people_ahead||0),
      currentServingToken:x.current_serving_token,
      assignedStaffName:x.assigned_staff_name,
      estimatedWaitMinutes,
      estimatedWaitMin,
      estimatedWaitMax,
      joinedAt:x.created_at,
      calledAt:x.called_at,
      startedAt:x.started_at,
      completedAt:x.completed_at
    });
  }));

  app.post('/api/queue/:id/:action', ...owner, asyncRoute(async(req,res)=>{
    const allowed=['call','start','complete','skip','cancel'];
    const action=req.params.action;
    if(!allowed.includes(action)) fail('Unsupported queue action',404);
    const tenantId=req.auth.tenantId;
    const result=await transaction(async client=>{
      const r=await client.query(
        `SELECT * FROM queue_entries WHERE id=$1 AND tenant_id=$2 FOR UPDATE`,
        [req.params.id,tenantId]
      );
      if(!r.rowCount) fail('Queue entry not found',404);
      const e=r.rows[0];
      let next;
      if(action==='call') {
        if(e.status!=='waiting') fail('Only waiting customers can be called',409);
        let staffId=e.preferred_staff_id;
        if(staffId) {
          const locked=await client.query(`SELECT id FROM staff WHERE id=$1 AND tenant_id=$2 AND active=true FOR UPDATE`,[staffId,tenantId]);
          if(!locked.rowCount) fail('Preferred staff member is no longer available',409);

          const serviceCheck = await client.query(`
            SELECT
              EXISTS(
                SELECT 1 FROM staff_services
                WHERE tenant_id=$1 AND service_id=$2
              ) AS service_has_assignments,
              EXISTS(
                SELECT 1 FROM staff_services
                WHERE tenant_id=$1 AND service_id=$2 AND staff_id=$3
              ) AS staff_can_perform
          `, [tenantId, e.service_id, staffId]);

          if (
            serviceCheck.rows[0].service_has_assignments &&
            !serviceCheck.rows[0].staff_can_perform
          ) {
            fail('Selected staff member cannot perform this service',409);
          }

          const busy=await client.query(`SELECT 1 FROM queue_entries WHERE tenant_id=$1 AND assigned_staff_id=$2 AND status IN ('called','in_service') LIMIT 1`,[tenantId,staffId]);
          if(busy.rowCount) fail('Preferred staff member is busy. Keep customer waiting or call later.',409);
        } else {
          const eligible=await client.query(`
            SELECT s.id FROM staff s
            WHERE s.tenant_id=$1 AND s.active=true
              AND NOT EXISTS(SELECT 1 FROM queue_entries a WHERE a.tenant_id=s.tenant_id
                AND a.assigned_staff_id=s.id AND a.status IN ('called','in_service'))
              AND (NOT EXISTS(SELECT 1 FROM staff_services ss WHERE ss.tenant_id=$1 AND ss.service_id=$2)
                OR EXISTS(SELECT 1 FROM staff_services ss WHERE ss.tenant_id=$1 AND ss.service_id=$2 AND ss.staff_id=s.id))
            ORDER BY (SELECT COUNT(*) FROM queue_entries z WHERE z.tenant_id=s.tenant_id AND z.assigned_staff_id=s.id AND z.status='completed') ASC,s.name
            LIMIT 1 FOR UPDATE OF s SKIP LOCKED
          `,[tenantId,e.service_id]);
          staffId=eligible.rows[0]?.id;
          if(!staffId) fail('No available staff member can perform this service',409);
        }
        next='called';
        const updated=await client.query(`UPDATE queue_entries SET status=$3,assigned_staff_id=$4,called_at=NOW(),updated_at=NOW() WHERE id=$1 AND tenant_id=$2 RETURNING *`,[e.id,tenantId,next,staffId]);
        await client.query(`INSERT INTO queue_events(tenant_id,queue_entry_id,actor_user_id,event_type,from_status,to_status) VALUES($1,$2,$3,'called',$4,$5)`,[tenantId,e.id,req.auth.sub,e.status,next]);
        return updated.rows[0];
      }
      const transitions={start:['called','in_service'],complete:['in_service','completed'],skip:['waiting','skipped'],cancel:['waiting','cancelled']};
      const [expected,target]=transitions[action];
      if(e.status!==expected) fail(`Cannot ${action} a customer in ${e.status} status`,409);
      next=target;
      const updated=await client.query(`
        UPDATE queue_entries SET status=$3,
          started_at=CASE WHEN $3='in_service' THEN NOW() ELSE started_at END,
          completed_at=CASE WHEN $3='completed' THEN NOW() ELSE completed_at END,
          updated_at=NOW()
        WHERE id=$1 AND tenant_id=$2 RETURNING *
      `,[e.id,tenantId,next]);
      await client.query(`INSERT INTO queue_events(tenant_id,queue_entry_id,actor_user_id,event_type,from_status,to_status) VALUES($1,$2,$3,$4,$5,$6)`,[tenantId,e.id,req.auth.sub,action,e.status,next]);
      return updated.rows[0];
    });
    res.json({entry:result});
  }));
}

