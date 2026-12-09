// Seed for start-a-plan. Nothing to prepare in the database: the account is
// created on camera. It only mints a fresh +test address and a password for
// this run and leaves them in DEMO_VARS. Never prints the password.
import { appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const file = process.env.DEMO_VARS;
if (!file) throw new Error('DEMO_VARS is not set (run through bin/demo).');
const stamp = new Date().toISOString().replace(/\D/g, '').slice(4, 12);
const email = `federicofiorottowork+margaret${stamp}+test@gmail.com`;
const password = `Bb-${randomBytes(9).toString('base64url')}7!`;
appendFileSync(file, `SIGNUP_EMAIL=${email}\nSIGNUP_PASSWORD=${password}\n`);
console.log(`seeded: ${email}`);
