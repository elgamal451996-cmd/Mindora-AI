// خادم توليد «همسات إلى رانيا» — المفتاح على الخادم فقط، لا داخل التطبيق.
// POST /generate  {name, slot, language}  ->  {message}
// slot: 0 صباحًا، 1 ظهرًا، 2 مساءً (بتوقيت السعودية، يرسلها التطبيق)
const http = require('http');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.OPENAI_API_KEY || '';
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const BASE = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
// رمز حماية اختياري: إن عيّنته، ضعه في رابط التطبيق هكذا: https://.../generate?token=رمزك
const APP_TOKEN = process.env.APP_TOKEN || '';

const SLOT_AR = ['صباحية', 'ظهرية', 'مسائية'];
const seen = new Set(); // منع تكرار النص الكامل أثناء عمل الخادم

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

async function generate(name, slot) {
  const prompt = `اكتب رسالة حب عربية ${SLOT_AR[slot] || 'رومانسية'} قصيرة وجديدة تمامًا إلى ${name}، ` +
    'من زوجها محمد، في سطرين أو ثلاثة، راقية ودافئة، دون مقدمات أو شرح، ' +
    'واختمها بقلب ❤️ أو وردة 🌹. لا تكرر صياغات مألوفة.';
  const r = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 1.1,
      messages: [
        { role: 'system', content: 'أنت كاتب رسائل حب عربية أصلية، تكتب نص الرسالة فقط.' },
        { role: 'user', content: prompt + ` (بذرة تنويع: ${crypto.randomUUID()})` },
      ],
    }),
  });
  if (!r.ok) throw new Error('upstream ' + r.status);
  const data = await r.json();
  const text = (data.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error('empty');
  return text;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/') {
    return json(res, 200, { ok: true, app: 'همسات إلى رانيا — خادم التوليد', endpoint: 'POST /generate' });
  }
  if (req.method !== 'POST' || url.pathname !== '/generate') {
    return json(res, 404, { error: 'غير موجود' });
  }
  if (APP_TOKEN && url.searchParams.get('token') !== APP_TOKEN) {
    return json(res, 401, { error: 'رمز غير صحيح' });
  }
  if (!API_KEY) {
    return json(res, 503, { error: 'لم يُعيَّن OPENAI_API_KEY على الخادم بعد' });
  }
  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > 10000) req.destroy(); });
  req.on('end', async () => {
    try {
      const body = JSON.parse(raw || '{}');
      const name = String(body.name || 'رانيا').slice(0, 40);
      const slot = [0, 1, 2].includes(body.slot) ? body.slot : 0;
      let message = '';
      for (let i = 0; i < 3; i++) {
        message = await generate(name, slot);
        if (!seen.has(message)) break;
      }
      seen.add(message);
      if (seen.size > 1000) seen.clear();
      json(res, 200, { message });
    } catch (e) {
      json(res, 502, { error: 'تعذّر التوليد الآن' });
    }
  });
});

server.listen(PORT, () => console.log('Hamsat generation server on :' + PORT));
