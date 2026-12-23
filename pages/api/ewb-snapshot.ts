import type { NextApiRequest, NextApiResponse } from 'next';
import { createReadRpc, PUBLIC_RPC, readSnapshot } from '../../src/modules/ewb/readOnly';

// Credentials stay on the server. Never read RPC URLs or methods from the request.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Read-only: GET required', execution: 'HOLD' });
  }
  const privateUrl = process.env.EWB_ETHEREUM_RPC_URL;
  if (!privateUrl && process.env.EWB_ALLOW_PUBLIC_RPC !== 'true') {
    return res.status(503).json({ error: 'Private Allnodes RPC not configured', execution: 'HOLD' });
  }
  try {
    const url = new URL(privateUrl || PUBLIC_RPC);
    // A dedicated internal node can use HTTP only on loopback; hosted endpoints require HTTPS.
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')) {
      throw new Error('Unsupported endpoint');
    }
    const data = await readSnapshot(createReadRpc(url.toString()));
    return res.status(200).json({
      ...data,
      source: privateUrl ? 'Configured private Ethereum RPC' : 'Allnodes PublicNode (shared RPC)',
    });
  } catch {
    // No exception details or credential-bearing endpoint in client logs.
    return res.status(502).json({ error: 'Mainnet RPC unavailable or stale', execution: 'HOLD' });
  }
}
