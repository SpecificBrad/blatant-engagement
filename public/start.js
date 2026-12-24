// The "see your site" form, used on the home page and /start/.
document.querySelectorAll('form[data-start]').forEach((f) => {
  const opened = Date.now(); const s = f.querySelector('[role=status]'); const b = f.querySelector('button');
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); b.disabled = true; s.textContent = 'Building it...';
    try {
      const r = await fetch('/api/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ts: opened, ...Object.fromEntries(new FormData(f)) }) });
      const j = await r.json(); if (!r.ok) throw Error(j.error);
      if (typeof gtag !== 'undefined') gtag('event', 'generate_lead', { source: 'self_serve_preview' });
      location.href = `${j.url}?me=1`;
    } catch (err) {
      s.textContent = err.message === 'missing fields' ? 'Fill in your business name and at least one service, and check the email address.' : 'That did not work. Try again in a minute, or email hello@blatantengagement.com.';
      b.disabled = false;
    }
  });
});
