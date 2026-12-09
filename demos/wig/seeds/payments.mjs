// Seed for payments: a fresh +test owner on the free plan, and the QA sandbox
// partial-discount promotion code (from the Playwright suite's .env, never printed).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendFileSync, readFileSync } from 'node:fs';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = process.env.WIG_PLAYWRIGHT_ENV ?? join(process.env.HOME, 'clawdio/apps/playwright-tests/.env');
const code = (readFileSync(envFile, 'utf8').match(/^PARTIAL_DISCOUNT_PROMO_CODE=(.*)$/m) ?? [])[1]?.trim();
if (!code) throw new Error('PARTIAL_DISCOUNT_PROMO_CODE missing from the Playwright .env');
const o = await premiumOwner({ alias: 'pay', firstName: 'Margaret', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'pay-owner', packages: ['wig_free'] });
if (process.env.DEMO_VARS) appendFileSync(process.env.DEMO_VARS, `PROMO_CODE=${code}\n`);
console.log(`seeded: ${o.email}`);
