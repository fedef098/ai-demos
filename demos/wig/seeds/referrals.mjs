// Seed for referrals: Margaret with a full plan, signed in, who hasn't invited
// anyone yet. Leaves in DEMO_VARS her referral code and a fresh +test address and
// password for Susan, the friend who signs up on camera. Never prints the password.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'referrals', firstName: 'Margaret', lastName: 'Ellison', stateDir: join(here, '.state'), role: 'referrals-owner' });
const { code } = await o.api('GET', '/referrals');
const stamp = new Date().toISOString().replace(/\D/g, '').slice(4, 12);
const susan = `federicofiorottowork+susan${stamp}+test@gmail.com`;
const password = `Bb-${randomBytes(9).toString('base64url')}7!`;
if (process.env.DEMO_VARS) appendFileSync(process.env.DEMO_VARS, `REF_CODE=${code}\nSUSAN_EMAIL=${susan}\nSUSAN_PASSWORD=${password}\n`);
console.log(`seeded: ${o.email} referral=${code} friend=${susan}`);
