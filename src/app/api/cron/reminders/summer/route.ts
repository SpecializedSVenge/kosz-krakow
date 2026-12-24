// Vercel Cron uses UTC. In March and October both schedules run, with
// Warsaw time and delivery claims checked by the same handler.
export { GET } from '../route';

export const maxDuration = 120;
