import { preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const host = String(process.env.VLLM_BASE_URL || '').trim();
  if (!host) {
    return res.status(200).json({
      activated: false,
      reason: 'No GPU host is configured. The optional vLLM backend is not running and is not used for replies.',
    });
  }
  return res.status(200).json({ activated: true, reason: 'A GPU host URL is set. Chat still uses the browser model unless that host is wired later.' });
}
