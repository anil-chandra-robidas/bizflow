import { checkDatabaseConnection } from '../config/db.js';
import env from '../config/env.js';

export async function getHealthStatus(_req, res) {
  const database = await checkDatabaseConnection();

  res.status(database.connected ? 200 : 503).json({
    success: database.connected,
    data: {
      service: 'bizflow-server',
      status: database.connected ? 'ok' : 'unavailable',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
      database,
    },
  });
}
