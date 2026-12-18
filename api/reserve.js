// Vercel Function: POST /api/reserve. Receives the table-request form and
// texts it to the owner. Runs on Vercel's Node.js runtime with the standard
// Web Request/Response signature; see src/lib/reserve-handler.js for the
// environment variables it needs (set them in the Vercel project settings).
import site from '../src/data/site.json' with { type: 'json' };
import { handleReservation } from '../src/lib/reserve-handler.js';

export async function POST(request) {
  return handleReservation(request, process.env, site);
}
