import { daily } from '../../lib/daily.mjs';
export default async () => { console.log('daily', JSON.stringify(await daily())); };
export const config = { schedule: '5 16 * * *' };
