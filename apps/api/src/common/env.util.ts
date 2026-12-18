import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

let loaded = false;

/**
 * Loads environment variables from apps/api/.env first (if present) and falls back
 * to the monorepo root .env so workspace commands (`npm -w @sutra/api ...`) and
 * vitest runs reliably read local credentials without overriding existing shell env.
 */
export function loadMonorepoEnv(): void {
  if (loaded) return;
  loaded = true;

  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(__dirname, '../../../.env'),
    path.resolve(__dirname, '../../../../.env'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate, override: false });
    }
  }
}
