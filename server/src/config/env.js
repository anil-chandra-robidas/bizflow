import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverEnvPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: serverEnvPath });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: {
    connectionString: process.env.DATABASE_URL || '',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'bizflow_erp',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl: process.env.DB_SSL === 'true',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev_only_change_before_production',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },
};

if (env.nodeEnv === 'production') {
  const configurationErrors = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    configurationErrors.push('JWT_SECRET must contain at least 32 characters');
  }
  if (!env.db.connectionString) {
    configurationErrors.push('DATABASE_URL is required');
  }
  if (!env.clientUrl.startsWith('https://')) {
    configurationErrors.push('CLIENT_URL must be an HTTPS origin');
  }
  if (configurationErrors.length > 0) {
    throw new Error(`Invalid production configuration: ${configurationErrors.join('; ')}.`);
  }
}

export default env;
