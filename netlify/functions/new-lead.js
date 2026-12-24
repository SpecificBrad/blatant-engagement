import { createHash, timingSafeEqual } from 'node:crypto';

const TELEGRAM_CHAT_ID = '6193238817';
const SUPABASE_URL     = 'https://tnytkvmfswpupxtlnaad.supabase.co';

// Only the Supabase webhook on `leads` may call this function. It sends the
// shared secret in the x-webhook-secret header. Fails closed if unset.
function isAuthorized(event) {
  const expected = process.env.LEAD_WEBHOOK_SECRET;
  const provided = event.headers?.['x-webhook-secret'];
  if (!expected || !provided) return false;
  const digest = (v) => createHash('sha256').update(v).digest();
  return timingSafeEqual(digest(provided), digest(expected));
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  if (!isAuthorized(event)) {
    console.error('Rejected new-lead call: missing or wrong webhook secret');
    return { statusCode: 401, body: 'Unauthorized' };
  }

  let record;
  try {
    const body = JSON.parse(event.body);
    // Supabase webhook wraps the row in `record`
    record = body.record;
    if (!record) throw new Error('No record in payload');
  } catch (err) {
    console.error('Bad payload:', err);
    return { statusCode: 400, body: 'Bad Request' };
  }

  const { name, business_name, email, phone } = record;

  // ── 1. Telegram notification ──────────────────────────────────────────────
  try {
    const msg = `New BE Lead\n👤 ${name}\n🏢 ${business_name}\n📧 ${email}\n📞 ${phone || 'not provided'}`;
    await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: msg }),
    });
  } catch (err) {
    console.error('Telegram error:', err);
    // Non-fatal — continue to email
  }

  // ── 2. Fixed acknowledgement (real answers are approved by Brad) ──────────
  const replyText = `Hi ${name},\n\nWe got your message about ${business_name}. A person will read it and reply by email.\n\nIf you want to see what your site could look like in the meantime, this takes about a minute and costs nothing:\nhttps://blatantengagement.com/start/\n\nBlatant Engagement`;

  // ── 3. Send reply via Resend ───────────────────────────────────────────────
  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Blatant Engagement <hello@blatantengagement.com>',
        to: email,
        subject: 'We got your message',
        text: replyText,
      }),
    });
    const resendData = await resendRes.json();
    if (!resendRes.ok) throw new Error(JSON.stringify(resendData));
  } catch (err) {
    console.error('Resend error:', err);
    return { statusCode: 500, body: 'Email send failed' };
  }

  // ── 4. Create client record so lead appears in pipeline ───────────────────
  try {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (key) {
      const portal_token = crypto.randomUUID();
      const clientRes = await fetch(`${SUPABASE_URL}/rest/v1/clients`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          Authorization: `Bearer ${key}`,
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          name:          name,
          email:         email,
          phone:         phone || null,
          business_name: business_name || null,
          portal_token,
          status:        'lead',
          lead_id:       record.id,
          stage_updated_at: new Date().toISOString(),
        }),
      });
      if (clientRes.ok) {
        const [client] = await clientRes.json();
        // Link client_id back to leads row
        await fetch(`${SUPABASE_URL}/rest/v1/leads?id=eq.${record.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: key,
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({ client_id: client.id }),
        });
      }
    }
  } catch (err) {
    console.error('Client record creation failed:', err);
    // Non-fatal — lead still captured in leads table
  }

  return { statusCode: 200, body: 'OK' };
}
