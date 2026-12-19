// Vercel Function, Node.js runtime, standard Web Request/Response signature.
//   POST /api/reserve  receives the table-request form and alerts the owner.
//   GET  /api/reserve  says whether the owner alerts are set up: shows no key
//                      or phone number and sends nothing.
// See src/lib/reserve-handler.js for the environment variables it needs (set
// them in the Vercel project settings).
import site from '../src/data/site.json' with { type: 'json' };
import { handleReservation, alertStatusResponse } from '../src/lib/reserve-handler.js';

export async function POST(request) {
  return handleReservation(request, process.env, site);
}

export function GET() {
  return alertStatusResponse(process.env);
}
