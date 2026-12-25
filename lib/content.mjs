// Turns stored details into site copy. Rule: never state anything about the
// business that did not come from a public listing or from the owner. Unknown
// parts show as "yours to fill in" on the preview and are hidden on a live site.
import { clean } from './core.mjs';

const BLURBS = [
  [/heavy ?haul|low ?bed|oversize/i, 'Heavy and oversize loads moved.'],
  [/frac sand|sand haul/i, 'Sand hauled to location.'],
  [/acid haul/i, 'Acid hauled to location.'],
  [/fuel (deliver|haul|service)|bulk fuel/i, 'Fuel delivered to lease, rig or yard.'],
  [/produced water/i, 'Produced water hauled off lease.'],
  [/rig mov/i, 'Rigs and camps moved to the next location.'],
  [/potable/i, 'Potable water hauled to camps, leases and yards.'],
  [/hot ?shot/i, 'Parts, tools and rush freight to lease, rig or shop.'],
  [/courier|deliver/i, 'Pickups and drop-offs around the region.'],
  [/pilot/i, 'Pilot vehicles for wide and long loads.'],
  [/picker/i, 'Lifts, sets and loading.'],
  [/hydro ?vac/i, 'Daylighting and excavation with water and vacuum.'],
  [/vac/i, 'Fluid and solids pickup on lease or in the yard.'],
  [/pressure (truck|test)/i, 'Pressure work on lease.'],
  [/steam/i, 'Steam for thawing and cleaning.'],
  [/water|fluid/i, 'Fluids hauled where you need them.'],
  [/fleet/i, 'Service for your trucks, where they are parked.'],
  [/road ?side|on-?site|mobile mech/i, 'Repairs that come to you.'],
  [/engine/i, 'Engine work, from teardown to rebuild.'],
  [/diagnos|wiring|electric/i, 'Finding the fault and fixing it.'],
  [/fabricat/i, 'Built to fit the job.'],
  [/pressure weld|pressure work/i, 'Pressure welding work.'],
  [/weld/i, 'Welding in the shop or on site.'],
  [/truck|trailer|mechanic|heavy.?duty/i, 'Repair work on trucks, trailers and heavy equipment.'],
  [/reclam/i, 'Putting the ground back the way it was.'],
  [/road/i, 'Building and upkeep of roads.'],
  [/lease|plant/i, 'Site work for leases and plants.'],
  [/rental/i, 'Equipment for rent.'],
  [/hoe|excavat/i, 'Digging, trenching and site work.'],
  [/haul|freight|transport/i, 'Loads moved around the region.'],
  [/oilfield/i, 'Field work across the patch.'],
];
const blurb = (name) => (BLURBS.find(([re]) => re.test(name)) || [, ''])[1];

const list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);

export function contentFor(raw = {}) {
  const d = raw || {};
  const name = clean(d.name, 80) || 'Your business';
  const city = clean(d.city, 60);
  const services = list(d.services, 8).map((s) => {
    const n = clean(typeof s === 'string' ? s : s?.name, 60);
    const text = clean(typeof s === 'string' ? '' : s?.text, 240);
    return { name: n, text: text || blurb(n) };
  }).filter((s) => s.name);
  const lead = services[0]?.name;
  return {
    name,
    city,
    headline: clean(d.headline, 90) || (lead ? `${lead}${city ? ` in ${city}` : ''}` : name),
    sub: clean(d.sub, 220) || (city ? `Based in ${city}, Alberta.` : ''),
    services,
    equipment: list(d.equipment, 12).map((e) => ({ name: clean(e?.name, 60), spec: clean(e?.spec, 60) })).filter((e) => e.name),
    safety: list(d.safety, 10).map((s) => clean(s, 60)).filter(Boolean),
    area: clean(d.area, 300),
    phone: clean(d.phone, 30),
    email: clean(d.email, 200),
    address: clean(d.address, 160),
    hours: clean(d.hours, 120),
    about: clean(d.about, 900),
  };
}

// What the client may change on the edit page. Anything else is dropped.
export function sanitizeEdit(input = {}) {
  const c = contentFor(input);
  return {
    name: clean(input.name, 80), city: c.city, headline: clean(input.headline, 90), sub: clean(input.sub, 220),
    services: list(input.services, 8).map((s) => ({ name: clean(s?.name, 60), text: clean(s?.text, 240) })).filter((s) => s.name),
    equipment: c.equipment, safety: c.safety, area: c.area, phone: c.phone,
    email: c.email, address: c.address, hours: c.hours, about: c.about,
  };
}

export const telHref = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length === 10 ? `tel:+1${digits}` : digits.length === 11 ? `tel:+${digits}` : '';
};
