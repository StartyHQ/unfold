import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';

import * as schema from '@/db/schema';
import { env } from '@/env';

// Per request: Workers allow no I/O outside one.
export function db() {
  if (!env.STARTY_DATABASE_URL) {
    throw new Error(
      'This app has no database yet: STARTY_DATABASE_URL is not set.'
    );
  }
  return drizzle(neon(env.STARTY_DATABASE_URL), {
    schema,
    casing: 'snake_case',
  });
}
