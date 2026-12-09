// Seed for trusted-contacts: a fresh +test owner with the complete plan.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'tc', firstName: 'Margaret', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'tc-owner' });
console.log(`seeded: ${o.email}`);
