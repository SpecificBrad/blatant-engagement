// Draws the phone-sized picture of a prospect's site. Text becomes outlines,
// so there is nothing to click, select or copy.
import satori from 'satori';
import { FONTS } from './fonts.mjs';
import { contentFor } from './content.mjs';

const C = { bg: '#16181B', card: '#1E2125', line: '#343941', text: '#F3F4F6', dim: '#C7CBD1', amber: '#FFB020', edge: '#5B626B' };
const h = (style, ...children) => {
  const kids = children.flat().filter((k) => k !== null && k !== undefined && k !== false && k !== '');
  return { type: 'div', props: { style: { display: 'flex', ...style }, children: kids.length === 1 ? kids[0] : kids.length ? kids : undefined } };
};
const col = (style, ...kids) => h({ flexDirection: 'column', ...style }, ...kids);
const head = (t) => h({ fontFamily: 'Barlow', fontWeight: 600, fontSize: 28, color: C.amber, textTransform: 'uppercase', marginBottom: 14 }, t);
const yours = (t) => h({ border: `1px dashed ${C.edge}`, borderRadius: 6, padding: 14, fontSize: 15, color: C.dim, marginBottom: 8 }, t);

let fonts;
function fontList() {
  fonts ||= [
    ['Barlow', 600, FONTS.barlow600], ['Barlow', 700, FONTS.barlow700],
    ['Inter', 400, FONTS.inter400], ['Inter', 600, FONTS.inter600],
  ].map(([name, weight, b64]) => ({ name, weight, style: 'normal', data: Buffer.from(b64, 'base64') }));
  return fonts;
}
// The embedded fonts are Latin only; anything else would fail to draw.
const latin = (s) => String(s).normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
  .replace(/[\u2013\u2014]/g, '-').replace(/[^\u0020-\u007e\u00a0-\u00ff]/g, '');

export async function previewSvg(data) {
  const c = JSON.parse(JSON.stringify(contentFor(data)), (k, v) => (typeof v === 'string' ? latin(v) : v));
  const section = (title, ...kids) => col({ padding: '32px 20px 0' }, head(title), ...kids);
  const tree = col({ width: 390, background: C.bg, color: C.text, fontFamily: 'Inter', fontWeight: 400, position: 'relative', paddingBottom: 36, overflow: 'hidden' },
    h({ padding: 20, justifyContent: 'space-between', alignItems: 'center' },
      h({ fontFamily: 'Barlow', fontWeight: 700, fontSize: 24, textTransform: 'uppercase', maxWidth: 250, lineHeight: 1.1 }, c.name),
      h({ fontSize: 13, color: C.dim }, c.city ? `${c.city}, AB` : 'Alberta')),
    h({ margin: '0 20px', height: 200, border: `1px dashed ${C.edge}`, borderRadius: 6, background: C.card, alignItems: 'center', justifyContent: 'center', color: C.dim, fontSize: 15 }, 'Your photo goes here'),
    col({ padding: '28px 20px 0' },
      h({ fontFamily: 'Barlow', fontWeight: 700, fontSize: 46, lineHeight: 1.02, textTransform: 'uppercase', marginBottom: 14 }, c.headline),
      c.sub && h({ fontSize: 16, lineHeight: 1.5, color: C.dim, marginBottom: 18 }, c.sub),
      h({ background: C.amber, color: C.bg, borderRadius: 6, padding: 16, fontWeight: 600, fontSize: 18, justifyContent: 'center' }, c.phone ? `Call ${c.phone}` : 'Call button, your number')),
    section('What we do', ...(c.services.length ? c.services.map((s) => col({ background: C.card, borderRadius: 6, padding: 18, marginBottom: 12 },
      h({ fontWeight: 600, fontSize: 17 }, s.name),
      s.text && h({ fontSize: 15, lineHeight: 1.5, color: C.dim, marginTop: 6 }, s.text))) : [yours('Your services go here')])),
    section('Equipment', yours('Your trucks and units, with size or capacity'), yours('Add as many as you run')),
    section('Safety', yours('Your certifications, tickets and insurance')),
    section('Where we work', c.area ? h({ fontSize: 15, lineHeight: 1.6, color: C.dim }, c.area) : yours('The areas you cover')),
    section('Contact',
      h({ fontSize: 20, fontWeight: 600, marginBottom: 8 }, c.phone || 'Your number'),
      h({ fontSize: 15, color: C.dim }, 'Plus a form that emails you directly')),
    ...[150, 520, 890, 1260].map((top) => h({ position: 'absolute', top, left: 20, width: 350, justifyContent: 'center', fontFamily: 'Barlow', fontWeight: 700, fontSize: 88, color: '#FFFFFF', opacity: 0.06, transform: 'rotate(-24deg)' }, 'PREVIEW')));
  return satori(tree, { width: 390, fonts: fontList() });
}
