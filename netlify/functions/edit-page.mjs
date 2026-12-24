import { page, NOINDEX, isToken } from '../../lib/core.mjs';
import { shell, notice } from '../../lib/shell.mjs';

const body = `<h1>Your website</h1><p>Change anything here and press Save. It shows on your site right away. <a id="view" target="_blank" rel="noopener">See your site</a></p>
<form id="f" hidden><h2>Basics</h2>
<label>Business name<input name="name" required maxlength="80"></label><label>Headline<input name="headline" maxlength="90" placeholder="Leave blank for the automatic one"></label>
<label>Line under the headline<input name="sub" maxlength="220"></label><label>Town<input name="city" maxlength="60"></label>
<label>Phone customers call<input name="phone" type="tel" maxlength="30"></label><label>Email for contact form messages<input name="email" type="email" maxlength="200"></label>
<label>Yard or mailing address (optional)<input name="address" maxlength="160"></label><label>Hours (optional)<input name="hours" maxlength="120"></label>
<label>About you (optional)<textarea name="about" rows="4" maxlength="900"></textarea></label>
<h2>Services</h2><div id="services"></div><button type="button" class="o s" data-add="services">Add a service</button>
<h2>Equipment</h2><div id="equipment"></div><button type="button" class="o s" data-add="equipment">Add a unit</button>
<h2>Safety and tickets</h2><label>One per line. List only what you hold today.<textarea name="safety" rows="4"></textarea></label>
<h2>Where you work</h2><label>Areas you cover<textarea name="area" rows="2" maxlength="300"></textarea></label>
<button>Save</button><p role="status" id="st"></p></form>
<section id="more" hidden><h2>Photos</h2><p>The first photo is the big one. Up to 8.</p><div id="ph" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-bottom:12px"></div>
<label>Add photos<input type="file" id="up" accept="image/*" multiple></label><p role="status" id="ps"></p>
<h2>Your own web address</h2><p id="dn"></p><div id="dw"><label>Address you want<input id="dom" placeholder="yourcompany.ca" maxlength="80"></label></div>
<details><summary>Move the address into your own account</summary><p style="margin-top:10px">We register it at Porkbun, then hand it to you. Make a free account at porkbun.com and give us the username. After that, the address and its yearly renewal are yours.</p><label>Your Porkbun username<input id="pb" maxlength="80"></label></details>
<button id="ds" class="o" style="margin-top:12px">Save web address</button><p role="status" id="dst"></p>
<h2>Need a hand?</h2><label>Question or change you cannot make here<textarea id="hm" rows="4" maxlength="3000"></textarea></label><button id="hs" class="o">Send</button><p role="status" id="hst"></p></section><p role="status" id="load">Loading...</p>`;

const script = `const T=location.pathname.split('/')[2],$=s=>document.querySelector(s),f=$('#f');
const api=async(b)=>{const r=await fetch('/api/edit',{method:b?'POST':'GET',headers:{'x-edit-token':T,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'That did not work. Try again.');return j};
const K={services:[['name','Service',60],['text','Short description',240]],equipment:[['name','Unit',60],['spec','Size or capacity',60]]};
function row(k,v={}){const d=document.createElement('div');d.className='x';for(const[n,l,m]of K[k]){const i=document.createElement('input');i.dataset.n=n;i.placeholder=l;i.setAttribute('aria-label',l);i.maxLength=m;i.value=v[n]||'';d.append(i)}const b=document.createElement('button');b.type='button';b.className='o s';b.textContent='Remove';b.onclick=()=>d.remove();d.append(b);$('#'+k).append(d)}
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>row(b.dataset.add));
const rows=k=>[...$('#'+k).children].map(d=>Object.fromEntries([...d.querySelectorAll('input')].map(i=>[i.dataset.n,i.value])));
function photo(id){const d=document.createElement('div'),i=new Image(),b=document.createElement('button');i.src='/api/photo/'+id;i.alt='Your photo';i.style.cssText='width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px';b.className='o s';b.textContent='Remove';b.onclick=async()=>{b.disabled=true;try{await api({action:'remove-photo',id});d.remove()}catch(e){$('#ps').textContent=e.message;b.disabled=false}};d.append(i,b);$('#ph').append(d)}
const run=async(btn,st,fn,ok)=>{btn.disabled=true;st.textContent='Saving...';try{await fn();st.textContent=ok}catch(e){st.textContent=e.message}btn.disabled=false};
api().then(j=>{const d=j.data;for(const n of['name','headline','sub','city','phone','email','address','hours','about','area'])f.elements[n].value=d[n]||'';f.elements.safety.value=(d.safety||[]).join('\\n');d.services.forEach(s=>row('services',s));d.equipment.forEach(s=>row('equipment',s));j.photos.forEach(photo);$('#view').href=j.url;$('#dom').value=j.domain_wanted||'';$('#pb').value=j.transfer_to||'';
if(j.domain){$('#dw').hidden=true;$('#dn').textContent=j.domain_ready?'Your address is '+j.domain+'.':j.domain+' is registered and being connected.'}else $('#dn').textContent='Included for the first year. If the one you want is taken, we will email you.';
f.hidden=$('#more').hidden=false;$('#load').remove()}).catch(()=>$('#load').textContent='This link does not work. Use the one in your confirmation email.');
f.onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));d.safety=d.safety.split('\\n').map(s=>s.trim()).filter(Boolean);d.services=rows('services');d.equipment=rows('equipment');run(f.querySelector('button:not([type])'),$('#st'),()=>api({action:'save',data:d}),'Saved. Your site is updated.')};
async function shrink(file){const b=await createImageBitmap(file),s=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*s);c.height=Math.round(b.height*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);for(let q=.82;q>.3;q-=.12){const u=c.toDataURL('image/jpeg',q);if(u.length<1200000)return u}throw Error('That photo is too large.')}
$('#up').onchange=async e=>{const p=$('#ps');for(const x of e.target.files){p.textContent='Adding '+x.name+'...';try{photo((await api({action:'photo',photo:await shrink(x)})).id);p.textContent='Added.'}catch(er){p.textContent=er.message||'That photo did not work.';break}}e.target.value=''};
$('#ds').onclick=()=>run($('#ds'),$('#dst'),()=>api({action:'domain',domain:$('#dw').hidden?'':$('#dom').value,transfer_to:$('#pb').value}),'Saved. We will email you.');
$('#hs').onclick=()=>run($('#hs'),$('#hst'),async()=>{await api({action:'help',message:$('#hm').value});$('#hm').value=''},'Sent. We will reply by email.');`;

export default async (req, context) => (isToken(context.params.token)
  ? page(200, shell('Edit your website', body, script), { ...NOINDEX, 'Referrer-Policy': 'no-referrer' })
  : page(404, notice('This link does not work', 'Use the one in your confirmation email.'), NOINDEX));
export const config = { path: '/edit/:token', method: 'GET' };
