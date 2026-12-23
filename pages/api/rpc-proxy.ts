import type { NextApiRequest, NextApiResponse } from 'next';

// HOLD branch: disable the original generic RPC proxy completely.
// The EWB dashboard uses a separate fixed, read-only snapshot endpoint.
export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  return res.status(410).json({ error: 'RPC forwarding disabled on HOLD branch', execution: 'HOLD' });
}
