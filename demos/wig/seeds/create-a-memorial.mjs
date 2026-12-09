// Seed for create-a-memorial: a fresh +test account that came for a memorial, with none yet.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'memorial', firstName: 'Ellen', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'memorial-owner', accountFocus: 'memorial_only' });
console.log(`seeded: ${o.email}`);
