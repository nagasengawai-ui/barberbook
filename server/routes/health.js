import { checkDatabase, query } from '../db/index.js';
import { asyncRoute } from '../middleware/asyncRoute.js';

export function registerHealthRoutes(app) {
  app.get('/api/health', asyncRoute(async (req, res) => {
    const db = await checkDatabase();

    res.json({
      status: 'ok',
      service: 'BarberBook SaaS API',
      database: db.database,
      time: db.server_time
    });
  }));

  app.get('/api/plans', asyncRoute(async (req, res) => {
    const result = await query(
      `SELECT id, name, description, price_paise, duration_days,
              features, limits, trial_days, billing_interval
       FROM plans
       WHERE active = TRUE AND is_public = TRUE
       ORDER BY sort_order ASC, price_paise ASC`
    );

    res.json(result.rows);
  }));
}
