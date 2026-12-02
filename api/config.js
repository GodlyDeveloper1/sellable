import { cgMode } from '../lib/coingecko.js';
import { PUBLISHER } from '../lib/chain.js';
// Public, non-secret settings for the browser (never the API key).
export default function handler(req, res) {
  res.status(200).json({
    publisher: PUBLISHER || null,
    rpc: process.env.PUBLIC_SOLANA_RPC_URL || 'https://solana-rpc.publicnode.com',
    coingecko_mode: cgMode(),
  });
}
