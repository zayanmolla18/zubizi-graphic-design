import type { APIRoute } from 'astro';
import { getProviderStatuses } from '../../lib/providers/registry';

export const prerender = false;

export const GET: APIRoute = async () => {
  const status = getProviderStatuses();
  return new Response(JSON.stringify(status), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
};
