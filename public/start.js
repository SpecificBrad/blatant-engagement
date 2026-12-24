// The "see your site" form, used on the home page and /start/.
// Which of our own ads sent this visit (campaign, search phrase bid on, ad).
// No click ID and nothing about the person. Kept for this tab only.
const adSource = (() => {
  try {
    const u = new URLSearchParams(location.search);
    if (u.get('utm_medium') === 'cpc') sessionStorage.setItem('be_ad', JSON.stringify({ campaign: u.get('utm_campaign') || '', keyword: u.get('utm_term') || '', ad: u.get('utm_content') || '' }));
    return JSON.parse(sessionStorage.getItem('be_ad') || 'null');
  } catch { return null; }
})();
document.querySelectorAll('form[data-start]').forEach((f) => {
  const opened = Date.now(); const s = f.querySelector('[role=status]'); const b = f.querySelector('button');
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); b.disabled = true; s.textContent = 'Building it...';
    try {
      const r = await fetch('/api/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ts: opened, ad: adSource, ...Object.fromEntries(new FormData(f)) }) });
      const j = await r.json(); if (!r.ok) throw Error(j.error);
      if (typeof gtag !== 'undefined') gtag('event', 'generate_lead', { source: 'self_serve_preview' });
      location.href = `${j.url}?me=1`;
    } catch (err) {
      s.textContent = err.message === 'missing fields' ? 'Fill in your business name and at least one service, and check the email address.' : 'That did not work. Try again in a minute, or email hello@blatantengagement.com.';
      b.disabled = false;
    }
  });
});
