// Seed for music: a fresh +test owner with the complete plan and no music yet.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'music', firstName: 'Margaret', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'music-owner' });
console.log(`seeded: ${o.email}`);
