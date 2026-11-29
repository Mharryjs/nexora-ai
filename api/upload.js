import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

function imageSize(buf) {
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 8) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const size = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + size;
    }
  }
  return { width: null, height: null };
}

function pdfExcerpt(buf) {
  const raw = buf.toString('latin1');
  const parts = [];
  const re = /\((?:\\.|[^\\)]){3,}\)/g;
  let m;
  while ((m = re.exec(raw)) && parts.join(' ').length < 4000) {
    const inner = m[0].slice(1, -1).replace(/\\n/g, ' ').replace(/\\r/g, ' ').replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\/g, '');
    if (/[A-Za-z]{3,}/.test(inner)) parts.push(inner);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 4000);
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const { fileName, fileBase64, contentType } = req.body || {};
    if (!fileName || !fileBase64) return res.status(400).json({ error: 'Choose a file to upload.' });
    const buffer = Buffer.from(fileBase64, 'base64');
    if (!buffer.length) return res.status(400).json({ error: 'That file is empty.' });
    if (buffer.length > 3.5 * 1024 * 1024) return res.status(400).json({ error: 'Files must be under 3.5 MB.' });
    const safe = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const path = `${user.id}/${Date.now()}-${safe}`;
    const mime = contentType || 'application/octet-stream';
    const { error } = await supabase.storage.from('attachments').upload(path, buffer, { contentType: mime, upsert: false });
    if (error) throw error;
    const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path);
    let kind = 'file';
    if (mime.startsWith('image/')) kind = 'image';
    else if (mime === 'application/pdf' || safe.toLowerCase().endsWith('.pdf')) kind = 'pdf';
    else if (mime.startsWith('text/') || /\.(md|txt|csv|json|ts|tsx|js|py|html|css)$/i.test(safe)) kind = 'text';
    let excerpt = null;
    let width = null;
    let height = null;
    if (kind === 'image') ({ width, height } = imageSize(buffer));
    if (kind === 'text') excerpt = buffer.toString('utf8').slice(0, 8000);
    if (kind === 'pdf') excerpt = pdfExcerpt(buffer) || null;
    await supabase.from('usage_events').insert({
      user_id: user.id,
      event_type: 'upload',
      tokens: 0,
      model: null,
      provider: kind,
      created_at: new Date().toISOString(),
    });
    return res.status(200).json({
      url: urlData.publicUrl,
      name: fileName,
      mime,
      size: buffer.length,
      kind,
      width,
      height,
      excerpt,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Upload failed' });
  }
}
