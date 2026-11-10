// Supabase Edge Function: receipt-ocr
// Proxies a receipt photo to the Gemini API and returns structured JSON.
// PRIVACY: the image and the extracted result are NOT stored anywhere by this function.
// The AI API key lives only in Supabase secrets (GEMINI_API_KEY), never in the mobile app.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB image

const responseSchema = {
  type: 'OBJECT',
  properties: {
    store_name: { type: 'STRING', nullable: true },
    transaction_date: { type: 'STRING', nullable: true, description: 'YYYY-MM-DD' },
    transaction_time: { type: 'STRING', nullable: true, description: 'HH:mm' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          unit_price: { type: 'INTEGER' },
          total: { type: 'INTEGER' },
        },
        required: ['name', 'quantity', 'unit_price', 'total'],
      },
    },
    subtotal: { type: 'INTEGER', nullable: true },
    tax: { type: 'INTEGER', nullable: true },
    discount: { type: 'INTEGER', nullable: true },
    total: { type: 'INTEGER', nullable: true },
    payment_method: { type: 'STRING', nullable: true },
  },
  required: ['items'],
};

const PROMPT = `Anda adalah sistem OCR struk belanja Indonesia. Ekstrak informasi dari foto struk.
Semua nominal dalam Rupiah sebagai bilangan bulat tanpa titik/koma (contoh: 15000).
Tanggal format YYYY-MM-DD, waktu HH:mm. Jika informasi tidak terbaca, isi null.
Jangan mengarang data yang tidak ada di struk.`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  // 1. Verify the caller is a signed-in user
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return json({ error: 'UNAUTHORIZED' }, 401);

  // 2. Validate payload
  let body: { image_base64?: string; mime_type?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'INVALID_JSON' }, 400);
  }
  const image = body.image_base64;
  const mimeType = body.mime_type ?? 'image/jpeg';
  if (!image || typeof image !== 'string') return json({ error: 'IMAGE_REQUIRED' }, 400);
  if (image.length > MAX_BASE64_LENGTH) return json({ error: 'IMAGE_TOO_LARGE' }, 413);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    return json({ error: 'UNSUPPORTED_IMAGE_TYPE' }, 400);
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return json({ error: 'AI_NOT_CONFIGURED' }, 500);
  const preferredModel = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.0-flash';
  const modelsToTry = [preferredModel, 'gemini-1.5-flash', 'gemini-2.5-flash'];

  // 3. Call Gemini with automatic model fallback
  let aiRes: Response | null = null;
  let activeModel = preferredModel;
  for (const model of modelsToTry) {
    activeModel = model;
    aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [
            { role: 'user', parts: [{ text: PROMPT }, { inline_data: { mime_type: mimeType, data: image } }] },
          ],
          generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0 },
        }),
      },
    );
    if (aiRes.ok || aiRes.status === 429) break;
  }

  if (!aiRes || !aiRes.ok) {
    const status = aiRes?.status === 429 ? 429 : 502;
    return json({ error: status === 429 ? 'AI_RATE_LIMITED' : 'AI_FAILED' }, status);
  }

  const aiJson = await aiRes.json();
  const text: string | undefined = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: 'AI_EMPTY_RESULT' }, 502);

  try {
    return json({ provider: `Google Gemini (${activeModel})`, result: JSON.parse(text) });
  } catch {
    return json({ error: 'AI_INVALID_RESULT' }, 502);
  }
});

