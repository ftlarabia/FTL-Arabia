(()=>{
let actx=null;
function sfxCtx(){if(!actx){try{actx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(actx&&actx.state==='suspended')actx.resume().catch(()=>{});return actx}
function sfxOn(){return localStorage.ftl_sfx!=='0'}
function tone(freq,dur,type,vol,delay){
  if(!sfxOn())return;const ctx=sfxCtx();if(!ctx)return;
  const t0=ctx.currentTime+(delay||0),osc=ctx.createOscillator(),g=ctx.createGain();
  osc.type=type||'sine';osc.frequency.setValueAtTime(freq,t0);
  g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(vol??0.1,t0+0.008);g.gain.exponentialRampToValueAtTime(0.0001,t0+(dur||0.12));
  osc.connect(g);g.connect(ctx.destination);osc.start(t0);osc.stop(t0+(dur||0.12)+0.03);
}
const SFX={
  click:()=>tone(720,0.07,'sine',0.07),
  nav:()=>tone(600,0.05,'sine',0.055),
  add:()=>{tone(660,0.09,'triangle',0.09);tone(880,0.11,'triangle',0.08,0.07)},
  open:()=>tone(420,0.1,'sine',0.07),
  close:()=>tone(320,0.09,'sine',0.06),
  success:()=>{tone(523.25,0.12,'triangle',0.09);tone(659.25,0.12,'triangle',0.09,0.1);tone(783.99,0.18,'triangle',0.09,0.2)},
  error:()=>{tone(220,0.16,'sawtooth',0.07);tone(170,0.22,'sawtooth',0.07,0.12)},
  tap:()=>tone(540,0.06,'sine',0.06)
};
window.FTL_SFX=SFX;
addEventListener('pointerdown',()=>sfxCtx(),{once:true});
const G=window.FTL,sb=(G.SUPABASE_URL&&window.supabase)?supabase.createClient(G.SUPABASE_URL,G.SUPABASE_KEY):null;
const DEF_NET=[['/','FTL International'],['/trade','FTL Trade'],['/tech','FTL Tech'],['/motors','FTL Motors'],['/build','FTL Build'],['/labs','FTL Labs']];
const normNetHref=h=>{if(!h)return h;let x=h.replace(/^\/+/,'').replace(/\.html$/,'');if(x==='ftl-international'||x==='')return'/';return'/'+x};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
let S=window.SITE,NET=DEF_NET,C={},admin=false,CODE='',adPanel='edit',basket=JSON.parse(sessionStorage.getItem('b')||'[]');
let PRODUCTS=[],CART=JSON.parse(localStorage.getItem('ftl_cart_'+(window.SITE&&window.SITE.id))||'[]');
let USER=null,cartPushTimer=null,cartSyncing=false;
const AED=n=>'AED '+(+n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
function saveCart(){localStorage.setItem('ftl_cart_'+S.id,JSON.stringify(CART));pushCartToCloud()}
function mergeCarts(a,b){const map={};[...a,...b].forEach(i=>{if(map[i.id])map[i.id].qty=Math.max(map[i.id].qty,i.qty);else map[i.id]={...i}});return Object.values(map)}
function pushCartToCloud(){
  if(!USER||!sb||cartSyncing)return;
  clearTimeout(cartPushTimer);
  cartPushTimer=setTimeout(()=>{
    sb.from('carts').upsert({user_id:USER.id,site:S.id,items:CART,updated_at:new Date().toISOString()},{onConflict:'user_id,site'});
  },500);
}
async function syncCartFromCloud(){
  if(!USER||!sb)return;
  cartSyncing=true;
  try{
    const{data}=await sb.from('carts').select('items').eq('user_id',USER.id).eq('site',S.id).maybeSingle();
    const cloud=(data&&data.items)||[];
    CART=mergeCarts(CART,cloud);
    localStorage.setItem('ftl_cart_'+S.id,JSON.stringify(CART));
    renderCartUI();
  }catch(e){console.error(e)}
  cartSyncing=false;
  pushCartToCloud();
}
function cleanAuthHash(){if(/access_token=|refresh_token=|error_description=/.test(location.hash)){history.replaceState(null,'',location.pathname+'#'+S.tabs[0].id);route()}}
async function initAuth(){
  if(!sb)return;
  const{data:{session}}=await sb.auth.getSession();
  USER=session?session.user:null;
  if(USER)await syncCartFromCloud();
  renderAccountUI();
  cleanAuthHash();
  sb.auth.onAuthStateChange(async(event,session)=>{
    USER=session?session.user:null;
    if(event==='SIGNED_IN'){await syncCartFromCloud();cleanAuthHash()}
    renderAccountUI();
  });
}
function renderAccountUI(){
  const lo=$('#acctLoggedOut'),li=$('#acctLoggedIn');
  if(lo&&li){
    if(USER){lo.style.display='none';li.style.display='block';const em=$('#acctEmail');if(em)em.textContent=USER.email||USER.phone||'your account'}
    else{lo.style.display='block';li.style.display='none'}
  }
  const ab=$('#acctBtn');if(ab)ab.classList.toggle('on',!!USER);
}
function openAccount(){const m=$('#acctModal'),s=$('#acctScrim');if(m&&s){m.classList.add('open');s.classList.add('open');renderAccountUI()}}
function closeAccount(){const m=$('#acctModal'),s=$('#acctScrim');if(m&&s){m.classList.remove('open');s.classList.remove('open')}}
function openThemePicker(){const m=$('#themeModal'),s=$('#themeScrim');if(m&&s){m.classList.add('open');s.classList.add('open')}}
function closeThemePicker(){const m=$('#themeModal'),s=$('#themeScrim');if(m&&s){m.classList.remove('open');s.classList.remove('open')}}
function cartCount(){return CART.reduce((n,i)=>n+i.qty,0)}
function cartTotal(){return CART.reduce((n,i)=>n+i.qty*i.price,0)}
function addToCart(p){const row=CART.find(i=>i.id===p.id);if(row)row.qty++;else CART.push({id:p.id,name:p.name,price:+p.price_aed,img:p.image_url||'',qty:1});saveCart();renderCartUI()}
function setQty(id,qty){const row=CART.find(i=>i.id===id);if(!row)return;if(qty<=0)CART=CART.filter(i=>i.id!==id);else row.qty=qty;saveCart();renderCartUI()}
function clearCart(){CART=[];saveCart();renderCartUI()}
function renderCartUI(){
  const cc=$('#cartCount');if(cc){cc.textContent=cartCount();cc.style.display=cartCount()?'inline-flex':'none'}
  const drw=$('#cartDrawer');if(!drw)return;
  drw.innerHTML=CART.length?`<div class="cart-rows">${CART.map(i=>`<div class="cart-row" data-id="${i.id}">${i.img?`<img class="cart-thumb" src="${i.img}">`:'<div class="cart-thumb"></div>'}<div class="cart-info"><b>${i.name}</b><span>${AED(i.price)}</span></div><div class="cart-qty"><button class="qm" data-id="${i.id}" data-d="-1">−</button><span>${i.qty}</span><button class="qm" data-id="${i.id}" data-d="1">+</button></div></div>`).join('')}</div><div class="cart-total"><span>Subtotal</span><b>${AED(cartTotal())}</b></div><p style="font-size:.78rem;color:var(--mut);margin:8px 0 2px;text-align:center">⚠️ All sales are final — no returns or exchanges.</p><button class="btn" id="toCheckout" type="button" style="display:block;width:100%;margin-top:10px">Checkout</button>`:'<p style="padding:20px;color:var(--mut)">Your cart is empty.</p>';
  $$('.qm',drw).forEach(b=>b.onclick=()=>{const row=CART.find(i=>i.id===b.dataset.id);if(row)setQty(b.dataset.id,row.qty+(+b.dataset.d))});
  const tc=$('#toCheckout',drw);if(tc)tc.onclick=()=>openCheckout();
  renderCheckoutSummary();
}
function renderCheckoutSummary(){
  const cs=$('#checkoutSummary');if(!cs)return;
  cs.innerHTML=CART.length?`${CART.map(i=>`<div class="cart-row"><span>${i.qty}× ${i.name}</span><b>${AED(i.qty*i.price)}</b></div>`).join('')}<div class="cart-total"><span>Total</span><b>${AED(cartTotal())}</b></div>`:'<p style="color:var(--mut)">Your cart is empty — add something from the Shop tab first.</p>';
}
async function openCheckout(){
  if(!CART.length)return alert('Your cart is empty.');
  SFX.open();
  $('#cartDrawer').classList.remove('open');$('#cartScrim').classList.remove('open');
  const cw=$('.checkout-wrap');if(cw)cw.style.display='';
  const ok=$('#orderOk');if(ok)ok.style.display='none';
  $('#checkoutModal').classList.add('open');$('#checkoutScrim').classList.add('open');
  renderCheckoutSummary();
  if(USER&&sb){
    const{data}=await sb.from('customers').select('*').eq('user_id',USER.id).maybeSingle();
    if(data){
      const f=$('#checkoutForm');
      if(f){['name','phone','email','address','city'].forEach(k=>{if(data[k]&&f.elements[k]&&!f.elements[k].value)f.elements[k].value=data[k]});if(data.emirate&&f.elements.emirate)f.elements.emirate.value=data.emirate}
    }
  }
}
function closeCheckout(){$('#checkoutModal').classList.remove('open');$('#checkoutScrim').classList.remove('open')}
async function checkPaymentReturn(){
  const u=new URL(location.href);
  const payState=u.searchParams.get('ftl_pay');
  const orderId=u.searchParams.get('ftl_order');
  if(!payState||!orderId)return;
  history.replaceState(null,'',location.pathname+location.hash);
  $('#checkoutModal').classList.add('open');$('#checkoutScrim').classList.add('open');
  const cw=$('.checkout-wrap');if(cw)cw.style.display='none';
  const pend=$('#orderPending'),ok=$('#orderOk'),errEl=$('#orderErr');
  if(payState==='cancel'){if(errEl){errEl.textContent='Payment was cancelled. Your cart is still saved — you can try again.';errEl.style.display='block'}SFX.error();return}
  if(payState==='failed'){if(errEl){errEl.textContent='Payment failed. Please try again or use a different card.';errEl.style.display='block'}SFX.error();return}
  if(pend){pend.textContent='Confirming your payment…';pend.style.display='block'}
  if(!sb)return;
  for(let i=0;i<12;i++){
    const{data:payStatus}=await sb.rpc('get_order_payment_status',{p_id:orderId});
    if(payStatus==='paid'){
      clearCart();
      if(pend)pend.style.display='none';
      if(ok){ok.style.display='block'}
      SFX.success();
      return;
    }
    await new Promise(r=>setTimeout(r,1500));
  }
  if(pend)pend.style.display='none';
  if(errEl){errEl.textContent='Still confirming your payment. If this takes more than a minute, contact us with your order reference: '+orderId;errEl.style.display='block'}
}
function checkoutModalHTML(){
  return `<button class="modal-close" id="closeCheckout" type="button">✕</button>
  <h2>Checkout</h2>
  <div class="checkout-wrap">
  <form class="cf" id="checkoutForm"><input name="name" placeholder="Full name" required><input name="phone" placeholder="Phone (WhatsApp)" required><input name="email" type="email" placeholder="Email (optional)"><input name="address" placeholder="Address" required><input name="city" placeholder="City / Emirate" required><select name="emirate"><option>Dubai</option><option>Abu Dhabi</option><option>Sharjah</option><option>Ajman</option><option>Ras Al Khaimah</option><option>Fujairah</option><option>Umm Al Quwain</option></select><p style="color:var(--mut);font-size:.85rem;margin:8px 0">🔒 Secure card payment via Ziina — you'll be taken to a payment page after this step.</p><p style="color:#ff8a5c;font-size:.85rem;margin:0 0 8px;font-weight:600">⚠️ No returns or exchanges — please review your order carefully before confirming.</p><textarea name="notes" rows="3" placeholder="Delivery notes (optional)"></textarea><button class="btn" type="submit" id="checkoutSubmitBtn">Continue to payment</button></form>
  <div class="checkout-summary"><h3>Order summary</h3><div id="checkoutSummary"></div></div>
  </div>
  <div class="ok" id="orderOk" style="display:none">${E('checkout.ok','Thanks! Your order is confirmed — we’ll contact you shortly to arrange delivery.')}</div>
  <div class="ok" id="orderPending" style="display:none">Redirecting you to the secure payment page…</div>
  <div class="err" id="orderErr" style="display:none;color:#ff6b6b;margin-top:12px"></div>`;
}
const ED=()=>document.body.classList.contains('edit');
const E=(k,d,t='span')=>`<${t} data-k="${k}">${C[k]??d}</${t}>`;
const EI=(k,d)=>{const v=C[k]??d;const isImg=typeof v==='string'&&/^https?:\/\//.test(v);return`<span class="eicon" data-k="${k}" data-efallback="${(typeof d==='string'?d:'🙂').replace(/"/g,'&quot;')}">${isImg?`<img src="${v}">`:v}</span>`};
const lst=(id,d)=>{try{return JSON.parse(C['L.'+id])||d}catch(e){return d}};
const eyebrow=p=>{const n=parseInt((p.split('.')[1]||'0'),10);return `<div class="eyebrow">${String(n+1).padStart(2,'0')}</div>`};
const band=p=>{const n=parseInt((p.split('.')[1]||'0'),10);return n%2===1?'chband':''};
function hexToHsl(hex){hex=(hex||'#000000').replace('#','');if(hex.length===3)hex=hex.split('').map(c=>c+c).join('');const r=parseInt(hex.slice(0,2),16)/255,g=parseInt(hex.slice(2,4),16)/255,b=parseInt(hex.slice(4,6),16)/255;const max=Math.max(r,g,b),min=Math.min(r,g,b);let h=0,s=0;const l=(max+min)/2;if(max!==min){const d=max-min;s=l>0.5?d/(2-max-min):d/(max+min);switch(max){case r:h=(g-b)/d+(g<b?6:0);break;case g:h=(b-r)/d+2;break;default:h=(r-g)/d+4}h/=6}return[h,s,l]}
function hslToHex(h,s,l){let r,g,b;if(s===0){r=g=b=l}else{const hue2rgb=(p,q,t)=>{if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p};const q=l<0.5?l*(1+s):l+s-l*s,p=2*l-q;r=hue2rgb(p,q,h+1/3);g=hue2rgb(p,q,h);b=hue2rgb(p,q,h-1/3)}const toHex=x=>Math.round(Math.max(0,Math.min(1,x))*255).toString(16).padStart(2,'0');return'#'+toHex(r)+toHex(g)+toHex(b)}
function tint(hex,o){const[h,s]=hexToHsl(hex);let ns=s;if(o.sMax!=null)ns=Math.min(ns,o.sMax);if(o.sMin!=null)ns=Math.max(ns,o.sMin);return hslToHex(h,ns,o.l)}
function darkenIfLight(hex){const[h,s,l]=hexToHsl(hex);return l>0.55?hslToHex(h,Math.max(s,0.45),0.40):hex}
function userTheme(){return localStorage.getItem('ftl_user_theme_'+(window.SITE&&window.SITE.id))||null}
function saveUserTheme(id){localStorage.setItem('ftl_user_theme_'+(window.SITE&&window.SITE.id),id)}
function clearUserTheme(){localStorage.removeItem('ftl_user_theme_'+(window.SITE&&window.SITE.id))}
function applyDarkTheme(){const th=S.theme;for(const k in th)document.documentElement.style.setProperty('--'+k,C['th.'+k]??th[k]);const rt=document.documentElement.style;rt.setProperty('--bg-decor',C['th.bgDecor']||'none');rt.setProperty('--bg-decor-size',C['th.bgDecorSize']||'cover');rt.setProperty('--bg-decor-repeat',C['th.bgDecorRepeat']||'no-repeat');const ut=userTheme();if(ut&&typeof allThemes!=='undefined'){const t=allThemes().find(x=>x.id===ut);if(t){rt.setProperty('--ac',t.ac);rt.setProperty('--ac2',t.ac2);rt.setProperty('--bg',t.bg);rt.setProperty('--bg2',t.bg2);rt.setProperty('--bg-decor',t.decor);rt.setProperty('--bg-decor-size',t.dsize);rt.setProperty('--bg-decor-repeat',t.drep)}}}
function applyLightVariant(){const dv=k=>getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim()||'#000000';const bg=dv('bg'),bg2=dv('bg2'),ac=dv('ac'),ac2=dv('ac2');const rt=document.documentElement.style;rt.setProperty('--bg',tint(bg,{l:.96,sMax:.35}));rt.setProperty('--bg2',tint(bg2,{l:.99,sMax:.18}));rt.setProperty('--ink',tint(bg,{l:.14,sMax:.30}));rt.setProperty('--mut',tint(bg,{l:.42,sMax:.18}));rt.setProperty('--ac',darkenIfLight(ac));rt.setProperty('--ac2',darkenIfLight(ac2))}
function resetThemeVars(){document.documentElement.style.removeProperty('--ink');document.documentElement.style.removeProperty('--mut');applyDarkTheme()}
const famName=v=>{const m=/^['"]?([^'",]+)/.exec(v||'');return m?m[1]:''};
function loadGFont(fam){if(!fam)return;const id='gf-'+fam.replace(/\s+/g,'-');if(document.getElementById(id))return;const l=document.createElement('link');l.id=id;l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(fam).replace(/%20/g,'+')+':wght@400;500;600;700;800&display=swap';document.head.appendChild(l)}
function applyFonts(){const dv=k=>getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim();loadGFont(famName(dv('f1')));loadGFont(famName(dv('f2')))}
function heroKeyPrefix(){for(const t of S.tabs)for(let i=0;i<t.b.length;i++)if(t.b[i].k==='hero')return t.id+'.'+i+'.';return null}
async function persistContent(msg){if(sb&&CODE){const{error}=await sb.rpc('save_content',{p_site:S.id,p_items:C,p_code:CODE});if(msg)alert(error?error.message:msg)}else if(sb){if(msg)alert('Enter the admin code again (session expired).')}else{localStorage['ftl_'+S.id]=JSON.stringify(C);if(msg)alert(msg+' (saved in this browser - demo mode)')}}
const FONT_HEAD_OPTS=[['Sora','Sora — modern & clean'],['Space Grotesk','Space Grotesk — technical'],['Plus Jakarta Sans','Plus Jakarta Sans — friendly professional'],['Outfit','Outfit — minimal geometric'],['Archivo','Archivo — strong & structural'],['Oswald','Oswald — bold condensed'],['Lexend','Lexend — clear & confident'],['Libre Franklin','Libre Franklin — editorial'],['DM Sans','DM Sans — neutral professional'],['Fraunces','Fraunces — elegant serif']];
const FONT_BODY_OPTS=[['Inter','Inter'],['Manrope','Manrope'],['Plus Jakarta Sans','Plus Jakarta Sans'],['Public Sans','Public Sans'],['DM Sans','DM Sans']];
const THEMES=[
{id:'classic',name:'Classic Navy',ac:'#ffb703',ac2:'#2ec4b6',bg:'#0a2540',bg2:'#0f3157',decor:'none',dsize:'cover',drep:'no-repeat'},
{id:'matcha-latte',name:'Matcha Latte 🍵',ac:'#9cc26b',ac2:'#e9d8a6',bg:'#1b2416',bg2:'#26331e',decor:'radial-gradient(ellipse 55% 45% at 10% 15%,#9cc26b4d 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 90% 12%,#e9d8a640 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 18% 90%,#6b8f4740 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 88% 85%,#9cc26b40 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'strawberry-milk',name:'Strawberry Milk 🍓',ac:'#f598b3',ac2:'#ffe1ea',bg:'#2a1620',bg2:'#38202c',decor:'radial-gradient(ellipse 55% 45% at 12% 18%,#f598b350 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 88% 15%,#ffe1ea45 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 20% 88%,#ff6f9140 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 85% 82%,#f598b340 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'lavender-haze',name:'Lavender Haze 💜',ac:'#b79ced',ac2:'#e7d9ff',bg:'#1c1730',bg2:'#2a2347',decor:'radial-gradient(ellipse 55% 45% at 10% 20%,#b79ced4d 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 90% 14%,#e7d9ff40 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 18% 88%,#8a6fd640 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 88% 85%,#b79ced3d 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'peach-fuzz',name:'Peach Fuzz 🍑',ac:'#ffb787',ac2:'#ffd9b3',bg:'#2c1a10',bg2:'#3c2516',decor:'radial-gradient(ellipse 55% 45% at 12% 18%,#ffb7874d 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 88% 12%,#ffd9b340 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 20% 88%,#ff8f5a40 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 85% 85%,#ffb78740 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'ocean-pop',name:'Ocean Pop 🌊',ac:'#3ec6e0',ac2:'#a0f0e6',bg:'#07202c',bg2:'#0c2e3d',decor:'radial-gradient(ellipse 55% 45% at 10% 18%,#3ec6e050 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 90% 14%,#a0f0e640 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 18% 88%,#1f8fab40 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 85% 82%,#3ec6e03d 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'butter-yellow',name:'Butter Yellow 🧈',ac:'#f3d34a',ac2:'#fff3c4',bg:'#241f0d',bg2:'#332b14',decor:'radial-gradient(ellipse 55% 45% at 12% 15%,#f3d34a4d 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 88% 12%,#fff3c440 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 20% 88%,#e0b92e40 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 85% 85%,#f3d34a3d 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'mocha-mousse',name:'Mocha Mousse ☕',ac:'#c08a5e',ac2:'#e8cdb0',bg:'#20140d',bg2:'#2e1d13',decor:'radial-gradient(ellipse 55% 45% at 12% 18%,#c08a5e4d 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 88% 14%,#e8cdb040 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 18% 88%,#8a5a3640 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 85% 82%,#c08a5e3d 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'},
{id:'y2k-checker',name:'Y2K Checker ♟️',ac:'#49c5c5',ac2:'#fdf6d8',bg:'#0b2a2a',bg2:'#113636',decor:'conic-gradient(from 90deg at 1px 1px,#49c5c53d 90deg,transparent 90deg)',dsize:'36px 36px',drep:'repeat'},
{id:'midnight-berry',name:'Midnight Berry 🍇',ac:'#d6336c',ac2:'#f7c6d9',bg:'#1f0a16',bg2:'#301024',decor:'radial-gradient(ellipse 55% 45% at 10% 18%,#d6336c4d 0%,transparent 60%),radial-gradient(ellipse 50% 40% at 90% 14%,#f7c6d940 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 18% 88%,#9c214f40 0%,transparent 60%),radial-gradient(ellipse 55% 45% at 85% 82%,#d6336c3d 0%,transparent 55%)',dsize:'cover',drep:'no-repeat'}
];
function customBgs(){try{return JSON.parse(C['th.customBgs']||'[]')}catch(e){return[]}}
function saveCustomBgs(list){C['th.customBgs']=JSON.stringify(list)}
function allThemes(){return THEMES.concat(customBgs().map(b=>({id:b.id,name:b.name||'Custom',ac:b.ac||'#ffb703',ac2:b.ac2||'#2ec4b6',bg:b.ac||'#0a2540',bg2:b.ac2||'#0f3157',decor:`url("${b.url}")`,dsize:'cover',drep:'no-repeat',isCustom:true,url:b.url})))}
function themeSwHTML(t,curId){const bgStyle=t.isCustom?`background-image:url("${t.url}");background-size:cover;background-position:center`:`background:linear-gradient(135deg,${t.bg},${t.bg2} 55%,${t.ac} 120%)`;return`<button type="button" class="theme-sw${t.id===curId?' on':''}" data-th="${t.id}" style="${bgStyle}"><span style="display:flex;gap:4px"><span class="theme-dot" style="background:${t.ac}"></span><span class="theme-dot" style="background:${t.ac2}"></span></span><b>${t.name}</b></button>`}
const OUTRO_COPY={
trade:'Ready to stock up?',
tech:'Ready to deploy?',
motors:'Ready for the road?',
build:'Ready to break ground?',
labs:'Ready to launch?'
};
const card=(m,i)=>`<div class="cd tilt rv" style="--i:${i%8}" data-cat="${m.c}" data-efallback="${(m.e||'🆕').replace(/"/g,'&quot;')}"><button class="del">Remove</button><div class="imgtools"><button class="imgbtn" type="button" title="Upload image">📷</button><button class="imgdel" type="button" title="Remove image, use emoji">🗑️</button></div><div class="em" data-f="e">${m.img?`<img src="${m.img}">`:m.e}</div><small data-f="c">${m.c}</small><h3 data-f="n">${m.n}</h3><div class="pr" data-f="p">${m.p}</div><button class="chip add">Add to enquiry</button></div>`;
const SKEL={
hero:()=>({k:'hero',h:'New headline',p:'New supporting text.',c:'Call to action',go:(S.tabs[0]&&S.tabs[0].id)||'home',e:'✨'}),
cards:()=>({k:'cards',t:'New section',i:[['🙂','Card one','Description.'],['⭐','Card two','Description.'],['🚀','Card three','Description.']]}),
stats:()=>({k:'stats',i:[[10,'Stat one'],[20,'Stat two'],[30,'Stat three']]}),
steps:()=>({k:'steps',t:'New steps',i:[['Step one','Description.'],['Step two','Description.']]}),
faq:()=>({k:'faq',t:'FAQ',i:[['Question?','Answer.']]}),
quotes:()=>({k:'quotes',t:'Testimonials',i:[['Quote text.','Name, company']]}),
text:()=>({k:'text',t:'New section',p:'Edit this text in the admin panel.'}),
catalog:()=>({k:'catalog',t:'New catalogue',i:[{e:'🆕',c:'Category',n:'New item',p:'Price on request'}]}),
calc:()=>({k:'calc',t:'New calculator',in:[['x','Input',10]],c:[],f:'v.x',o:'Result',u:''}),
bot:()=>({k:'bot',t:'FAQ bot',g:'How can I help?',qa:[['Sample question','Sample answer.']]}),
form:()=>({k:'form',t:'Contact',o:['General enquiry']})
};
const R={
hero:(b,p)=>`<section class="hero"><canvas class="cv"></canvas><div class="rv"><div class="kicker" data-kicker></div><h1>${E(p+'h',b.h)}</h1>${E(p+'p',b.p,'p')}<a class="btn mag" href="#${b.go}">${E(p+'c',b.c)}</a></div><div class="bg icw stagewrap" data-stagewrap><div class="stage icw s1 on"><div class="imgtools"><button class="eimgbtn" type="button" title="Upload stage 1 image">📷</button><button class="eimgdel" type="button" title="Remove image, use emoji">🗑️</button></div>${EI(p+'e',b.e)}</div><div class="stage icw s2"><div class="imgtools"><button class="eimgbtn" type="button" title="Upload stage 2 image">📷</button><button class="eimgdel" type="button" title="Remove image, use emoji">🗑️</button></div>${EI(p+'e2','✨')}</div><div class="stage icw s3"><div class="imgtools"><button class="eimgbtn" type="button" title="Upload stage 3 image">📷</button><button class="eimgdel" type="button" title="Remove image, use emoji">🗑️</button></div>${EI(p+'e3','✨')}</div></div></section>`,
cards:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2><div class="grid">${b.i.map((x,i)=>`<div class="cd tilt rv" style="--i:${i}"><div class="em icw"><div class="imgtools"><button class="eimgbtn" type="button" title="Upload image">📷</button><button class="eimgdel" type="button" title="Remove image, use emoji">🗑️</button></div>${EI(p+i+'e',x[0])}</div><h3>${E(p+i+'t',x[1])}</h3>${E(p+i+'d',x[2],'p')}</div>`).join('')}</div></section>`,
stats:(b,p)=>`<section class="blk ${band(p)}"><div class="stats">${b.i.map((x,i)=>`<div class="stat rv" style="--i:${i}"><b data-n="${x[0]}">0</b><div>${E(p+i,x[1])}</div></div>`).join('')}</div></section>`,
steps:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2><div class="tl2"><div class="tl2fill"></div>${b.i.map((x,i)=>`<div class="stp"><h3>${E(p+i+'t',x[0])}</h3>${E(p+i+'d',x[1],'p')}</div>`).join('')}</div></section>`,
faq:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2>${b.i.map((x,i)=>`<details class="rv" style="--i:${i}"><summary>${E(p+i+'q',x[0])}</summary>${E(p+i+'a',x[1],'p')}</details>`).join('')}</section>`,
quotes:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2>${b.i.map((x,i)=>`<blockquote class="qt rv">${E(p+i+'q',x[0])}<p style="color:var(--ac);margin-top:8px">${E(p+i+'w',x[1])}</p></blockquote>`).join('')}</section>`,
text:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2>${E(p+'p',b.p,'p')}</section>`,
catalog:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2><div class="fl"><input class="srch" placeholder="Search"><div class="cats"></div></div><div class="grid cat" data-lid="${p}">${lst(p,b.i).map(card).join('')}</div><button class="btn addi" data-add="${p}">+ Add item</button></section>`,
shop:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2>${E(p+'p',b.p,'p')}${PRODUCTS.length?`<div class="fl"><input class="shop-srch" placeholder="Search products"><select class="shop-sort"><option value="">Sort: Featured</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option><option value="name-asc">Name: A-Z</option><option value="newest">Newest</option></select></div>`:''}<div class="shop-grid" data-lid="${p}">${PRODUCTS.length?PRODUCTS.map(pr=>`<div class="cd tilt rv" data-price="${pr.price_aed||0}" data-name="${(pr.name||'').replace(/"/g,'&quot;').toLowerCase()}" data-created="${pr.created_at||''}"><div class="em" style="width:100%;aspect-ratio:1/1;background:#fff;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:3rem">${pr.image_url?`<img src="${pr.image_url}" style="width:100%;height:100%;object-fit:contain;display:block">`:'🛍️'}</div><h3>${pr.name}</h3><p style="color:var(--mut);font-size:.9rem">${pr.description||''}</p><div class="pr">${AED(pr.price_aed)}</div><button class="chip buy" data-id="${pr.id}">Add to cart</button></div>`).join(''):'<p style="color:var(--mut)">No products yet — check back soon.</p>'}</div></section>`,
calc:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2><div class="calc" data-fx="${encodeURIComponent(b.f)}"><div class="ci">${b.in.map(f=>`<label>${E(p+f[0]+'l',f[1])}<input type="number" data-v="${f[0]}" value="${f[2]}"></label>`).join('')}${(b.c||[]).map(f=>`<label>${E(p+f[0]+'l',f[1])}<b class="cst" data-c="${f[0]}" data-k="${p}${f[0]}v">${C[p+f[0]+'v']??f[2]}</b></label>`).join('')}</div><div class="co"><small>${E(p+'o',b.o)}</small><b class="res">0</b><span>${E(p+'u',b.u||'')}</span></div></div></section>`,
bot:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2><div class="chat"><div class="msgs"><div class="m b">${E(p+'g',b.g)}</div></div><div class="qs">${b.qa.map((x,i)=>`<button class="chip q">${E(p+i+'q',x[0])}</button><span class="ans" data-k="${p}${i}a">${C[p+i+'a']??x[1]}</span>`).join('')}</div></div></section>`,
form:(b,p)=>`<section class="blk ${band(p)}">${eyebrow(p)}<h2 class="rv">${E(p+'t',b.t)}</h2><form class="cf"><input name="name" placeholder="Your name" required><input name="email" type="email" placeholder="Email" required><input name="phone" placeholder="Phone / WhatsApp"><select name="topic">${b.o.map(o=>`<option>${o}</option>`).join('')}</select><textarea name="message" rows="5" placeholder="What do you need? Quantities, budget, timeline." required></textarea><input name="_gotcha" style="display:none" tabindex="-1"><button class="btn" type="submit">${E(p+'b','Send message')}</button></form><div class="ok">${E(p+'ok','Thanks. We reply within one working day.')}</div><p style="margin-top:24px;color:var(--mut)">${E(p+'a','Office address, phone and email go here.')}</p></section>`};
function netLinks(){return NET.filter(n=>n[2]!==false||ED()).map(n=>`<a href="${n[0]}"${n[2]===false?' style="opacity:.45"':''}>${n[1]}</a>`).join('')}
function navLinks(){return S.tabs.map(t=>`<a href="#${t.id}" data-t="${t.id}">${E('nav.'+t.id,t.l)}</a>${ED()?`<button class="xt" data-rmtab="${t.id}" type="button" title="Delete tab">✕</button>`:''}`).join('')+(ED()?`<button class="addt" id="addtab" type="button">+ Tab</button>`:'')}
const ADMIN_TABS=[['edit','Edit Page Content'],['struct','Page Structure'],['net','Network'],['leads','Leads'],['shop','Shop & Orders'],['design','Design & Branding']];
function adminGate(){
  return `<section class="blk" style="max-width:460px;margin:0 auto;text-align:center">
  <h2>🔒 Admin Portal</h2>
  <p style="color:var(--mut);margin-bottom:26px">Enter the admin access code to unlock editing and site controls.</p>
  ${!sb?'<p style="color:#ff7a59;margin-bottom:16px">Can\'t reach the backend right now (Supabase didn\'t load). You can still try your code once it reconnects.</p>':''}
  <input id="pin" type="password" placeholder="Admin access code" style="text-align:center;font-size:1.05rem;margin-bottom:16px">
  <button class="btn" id="unlockBtn" style="width:100%">Unlock Panel</button>
  </section>`;
}
function adminDash(){
  return `<section class="blk">
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
  <h2 style="margin:0">🔓 Admin Portal</h2>
  <button class="btn" id="lockBtn" type="button" style="padding:8px 16px">🔒 Lock panel</button>
  </div>
  <p style="color:var(--mut);margin:14px 0 22px">${sb?'Signed in.':'Demo mode - Supabase is not connected, nothing here is saved for other visitors.'} Choose what to manage.</p>
  <div class="fl">${ADMIN_TABS.map(([id,label])=>`<button class="chip adt${adPanel==id?' on':''}" data-p="${id}">${label}</button>`).join('')}</div>
  <div id="adpanel" style="margin-top:26px"></div>
  </section>`;
}
function panelEdit(){
  return `<p style="color:var(--mut);max-width:560px">Text, prices, FAQ answers and catalogue items are edited directly on the page. Click below to open the site with editing turned on, click anything with a dashed outline to change it, add or remove tabs/blocks right there, then use "Save all" in the bar at the bottom.</p>
  <button class="btn" id="goEdit" style="margin-top:14px">Go to live site (editing on)</button>`;
}
function tabRow(t){
  return `<div class="cd" data-id="${t.id}" style="display:flex;align-items:center;gap:10px">
  <input class="tb-l" value="${(t.l||'').replace(/"/g,'&quot;')}" placeholder="Tab label" style="flex:1">
  <small style="opacity:.55;white-space:nowrap">id: ${t.id}</small>
  <button class="delTab" type="button" title="Delete this tab" style="background:#ff7a59;border:none;color:#111;border-radius:8px;width:30px;height:30px;cursor:pointer">✕</button>
  </div>`;
}
function panelStruct(){
  return `<p style="color:var(--mut);font-size:.85rem;margin-bottom:14px">Site name, tagline and tabs. Hit ✕ to delete a whole tab (everything on it goes too). To add/remove blocks inside a tab, or add/remove catalogue items, use "Edit Page Content" and edit live on the page - every block there has its own ✕ too.</p>
  <div class="ci" style="max-width:460px;margin-bottom:18px">
  <label>Site name <input id="st-name" value="${(S.name||'').replace(/"/g,'&quot;')}"></label>
  <label>Short mark (badge) <input id="st-mark" value="${(S.mark||'').replace(/"/g,'&quot;')}"></label>
  <label>Top strip announcement <input id="st-ann" value="${(S.ann||'').replace(/"/g,'&quot;')}"></label>
  <label>Tagline (footer) <input id="st-tag" value="${(S.tag||'').replace(/"/g,'&quot;')}"></label>
  </div>
  <h3 style="margin-bottom:10px">Tabs</h3>
  <div id="tabrows">${S.tabs.map(tabRow).join('')}</div>
  <button class="btn" id="tabadd" type="button" style="margin:12px 0 18px">+ Add tab</button>
  <div><button class="btn" id="stxsave">Save structure</button></div>`;
}
function panelNet(){
  const rows=NET.map(n=>`<div class="cd"><input class="nh" value="${n[0]}" placeholder="file.html"><input class="nl" value="${n[1]}" placeholder="Label"><label style="width:auto"><input type="checkbox" class="nv" ${n[2]===false?'':'checked'}> Visible</label><button class="delnet" type="button">✕ Remove completely</button></div>`).join('');
  return `<h3 style="margin-bottom:6px">Sub-sites shown in the top strip</h3><p style="color:var(--mut);font-size:.85rem;margin-bottom:14px">Uncheck "Visible" to hide a business you're not running right now but keep the page, or hit "Remove completely" to drop it from the network everywhere (the page file stays on disk, just unlisted).</p>${rows}<button class="btn" id="netadd" type="button" style="margin:14px 0 0">+ Add sub-site</button><div style="margin-top:14px"><button class="btn" id="netsave">Save</button></div>`;
}
function dimgPreview(key,fallbackText){
  const v=C[key],isImg=typeof v==='string'&&/^https?:\/\//.test(v);
  return `<div class="dprev">${isImg?`<img src="${v}">`:`<span>${fallbackText||'🙂'}</span>`}</div>`;
}
function dimgRow(key,label,fallbackText){
  return `<div class="dimg-row" data-k="${key}">${dimgPreview(key,fallbackText)}<div class="dimg-info"><b>${label}</b></div><button class="btn dupl" type="button" data-k="${key}">Upload</button><button class="btn drem" type="button" data-k="${key}" style="background:transparent;border:1px solid var(--mut);color:var(--mut)">Remove</button></div>`;
}
function productRow(pr){
  const id=pr.id||'';
  return `<div class="cd" data-id="${id}" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
  <div class="dprev" style="width:60px;height:60px">${pr.image_url?`<img src="${pr.image_url}">`:'<span>🛍️</span>'}</div>
  <input class="p-name" value="${(pr.name||'').replace(/"/g,'&quot;')}" placeholder="Product name" style="flex:1;min-width:140px">
  <input class="p-price" type="number" step="0.01" value="${pr.price_aed||''}" placeholder="Price AED" style="width:110px">
  <input class="p-desc" value="${(pr.description||'').replace(/"/g,'&quot;')}" placeholder="Short description" style="flex:1;min-width:160px">
  <input class="p-cjpid" value="${(pr.cj_pid||'').replace(/"/g,'&quot;')}" placeholder="CJ product id" style="width:140px">
  <label style="width:auto;display:flex;align-items:center;gap:6px"><input type="checkbox" class="p-active" ${pr.active===false?'':'checked'} style="width:auto"> Active</label>
  <button class="btn p-img" type="button">📷</button>
  <button class="btn p-save" type="button">Save</button>
  <button class="btn p-del" type="button" style="background:#ff7a59">✕</button>
  </div>`;
}
function panelShop(){
  return `<h3 style="margin-bottom:10px">Products</h3>
  <div id="prodrows">${PRODUCTS.map(productRow).join('')}</div>
  <button class="btn" id="prodadd" type="button" style="margin:14px 0 26px">+ Add product</button>
  <hr style="border-color:#ffffff22;margin:0 0 26px">
  <h3 style="margin-bottom:10px">Orders</h3>
  <div id="ordersList">Loading…</div>`;
}
function panelDesign(){
  const hp=heroKeyPrefix();
  const curTheme=C['th.themeName']||'classic';
  return `<h3 style="margin-bottom:6px">Themes</h3>
  <p style="color:var(--mut);font-size:.85rem;max-width:560px;margin-bottom:14px">Pick an aesthetic - it sets the colours and background for the whole site in one click. You can still fine-tune the exact colours below after. Visitors can also pick their own theme from the 🎨 button - this one is just the default everyone sees first.</p>
  <div class="themes-grid">${allThemes().map(t=>themeSwHTML(t,curTheme)).join('')}</div>
  <h3 style="margin:22px 0 4px">Custom backgrounds</h3>
  <p style="color:var(--mut);font-size:.85rem;max-width:560px;margin-bottom:14px">Upload your own background images (like wallpapers) - they'll show up as extra theme choices above and in every visitor's theme picker, each with its own accent colours.</p>
  <div class="themes-grid" id="customBgGrid">${customBgs().map(b=>`<div class="cd" data-cbid="${b.id}" style="padding:10px;display:flex;flex-direction:column;gap:8px">
    <div style="height:70px;border-radius:10px;background-image:url('${b.url}');background-size:cover;background-position:center"></div>
    <input type="text" class="cbname" value="${b.name||''}" placeholder="Name" style="font-size:.8rem;padding:4px 6px">
    <div style="display:flex;gap:8px;align-items:center">
      <label style="font-size:.78rem;display:flex;align-items:center;gap:4px">Accent <input type="color" class="cbac" value="${b.ac||'#ffb703'}"></label>
      <label style="font-size:.78rem;display:flex;align-items:center;gap:4px">Accent 2 <input type="color" class="cbac2" value="${b.ac2||'#2ec4b6'}"></label>
    </div>
    <button type="button" class="btn cbdel" style="background:transparent;border:1px solid var(--mut);color:var(--mut);font-size:.78rem;padding:4px 8px">Remove</button>
  </div>`).join('')}</div>
  <button class="btn" id="addBgUpload" type="button" style="margin-bottom:26px">+ Upload background</button>
  <h3 style="margin:22px 0 10px">Colours</h3>
  <div class="ci" style="max-width:420px;margin-bottom:20px">
  <label>Accent <input type="color" id="c1"></label>
  <label>Accent 2 <input type="color" id="c2"></label>
  <label>Background <input type="color" id="c3"></label>
  <label>Background 2 <input type="color" id="c4"></label>
  </div>
  <p style="color:var(--mut);font-size:.85rem;max-width:520px;margin-bottom:18px">The "Light or dark" button in the header automatically works out a lighter, legible version of whatever colours you set here - it no longer just turns the page plain white.</p>
  <h3 style="margin-bottom:10px">Fonts</h3>
  <div class="ci" style="max-width:420px;margin-bottom:10px">
  <label>Heading font <select id="f1sel">${FONT_HEAD_OPTS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>
  <label>Body font <select id="f2sel">${FONT_BODY_OPTS.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label>
  </div>
  <button class="btn" id="savedesign" style="margin-bottom:26px">Save design</button>
  <hr style="border-color:#ffffff22;margin:0 0 26px">
  <h3 style="margin-bottom:4px">Brand images</h3>
  <p style="color:var(--mut);font-size:.85rem;margin-bottom:14px">Used for the header badge and the opening animation. Upload once here - no need to hunt for upload icons on the page.</p>
  ${dimgRow('logomark','Header logo / mark',S.mark)}
  <h3 style="margin:22px 0 4px">Homepage hero animation</h3>
  <p style="color:var(--mut);font-size:.85rem;margin-bottom:14px">The 3 images visitors see as they scroll past the opening section.</p>
  ${hp?dimgRow(hp+'e','Stage 1 image','✨')+dimgRow(hp+'e2','Stage 2 image','✨')+dimgRow(hp+'e3','Stage 3 image','✨'):'<p style="color:var(--mut)">No hero section found on the homepage tab.</p>'}
  <h3 style="margin:22px 0 10px">Opening animation</h3>
  <label style="display:flex;align-items:center;gap:8px;max-width:420px"><input type="checkbox" id="introToggle" style="width:auto"> Show the brand intro when visitors first arrive</label>
  <button class="btn" id="introPreview" type="button" style="margin-top:12px">Preview intro</button>
  <hr style="border-color:#ffffff22;margin:26px 0">
  <button class="btn" id="cc">Change admin code</button>`;
}
function fillAdPanel(){
  const el=$('#adpanel');if(!el)return;
  if(adPanel=='edit'){el.innerHTML=panelEdit();$('#goEdit').onclick=()=>{location.hash=S.tabs[0].id;setEdit(true)}}
  else if(adPanel=='struct'){
    el.innerHTML=panelStruct();
    const wireDel=()=>$$('.delTab',el).forEach(b=>b.onclick=()=>{
      if($$('.cd[data-id]',el).length<=1)return alert('Keep at least one tab.');
      if(!confirm('Delete this tab and everything on it?'))return;
      b.closest('[data-id]').remove();
    });
    $('#tabadd').onclick=()=>{
      const id=(prompt('New tab id - short, no spaces (e.g. services)')||'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
      if(!id)return;
      if($$('.cd[data-id]',el).some(r=>r.dataset.id==id))return alert('A tab with that id already exists.');
      const label=prompt('Tab label - what visitors see','New tab')||'New tab';
      $('#tabadd').insertAdjacentHTML('beforebegin',tabRow({id,l:label}));
      wireDel();
    };
    wireDel();
    $('#stxsave').onclick=()=>{
      const rows=$$('.cd[data-id]',el);
      if(!rows.length)return alert('Keep at least one tab.');
      const existingById={};S.tabs.forEach(t=>existingById[t.id]=t);
      S.name=$('#st-name').value.trim()||S.name;
      S.mark=$('#st-mark').value.trim()||S.mark;
      S.ann=$('#st-ann').value;
      S.tag=$('#st-tag').value;
      S.tabs=rows.map(r=>{
        const id=r.dataset.id,label=$('.tb-l',r).value.trim()||id;
        if(existingById[id]){existingById[id].l=label;return existingById[id]}
        return{id,l:label,b:[{k:'text',t:label,p:'New tab. Edit this text, or use "+ Add block" to add sections.'}]};
      });
      saveStructure(false);
    };
  }
  else if(adPanel=='net'){
    el.innerHTML=panelNet();
    const wireDel=()=>$$('.delnet',el).forEach(b=>b.onclick=()=>b.closest('.cd').remove());
    $('#netadd').onclick=()=>{$('#netadd').insertAdjacentHTML('beforebegin',`<div class="cd"><input class="nh" placeholder="file.html"><input class="nl" placeholder="Label"><label style="width:auto"><input type="checkbox" class="nv" checked> Visible</label><button class="delnet" type="button">✕</button></div>`);wireDel()};
    wireDel();
    $('#netsave').onclick=()=>{NET=$$('.cd',el).map(r=>[$('.nh',r).value.trim(),$('.nl',r).value.trim(),$('.nv',r).checked]).filter(n=>n[0]&&n[1]);saveStructure(true)};
  }
  else if(adPanel=='leads'){
    el.innerHTML='Loading…';
    (sb&&CODE?sb.rpc('read_leads',{p_code:CODE}):Promise.resolve({error:{message:'Connect Supabase and unlock the panel first'}})).then(({data,error})=>{
      el.innerHTML=error?error.message:((data||[]).map(l=>`<div class="cd"><b>${l.name}</b> · ${l.site} · ${l.topic||''}<br>${l.email} ${l.phone||''}<p>${l.message}</p><small>${new Date(l.created_at).toLocaleString()}</small></div>`).join('')||'No leads yet.');
    });
  }
  else if(adPanel=='shop'){
    el.innerHTML=panelShop();
    function wireRow(row){
      if(!row)return;
      const saveBtn=$('.p-save',row);
      saveBtn.onclick=async()=>{
        if(!sb||!CODE)return alert('Unlock the panel first.');
        const id=row.dataset.id;
        const name=$('.p-name',row).value.trim();if(!name)return alert('Product needs a name.');
        const price=parseFloat($('.p-price',row).value)||0;
        const description=$('.p-desc',row).value.trim();
        const cj_pid=$('.p-cjpid',row).value.trim();
        const active=$('.p-active',row).checked;
        const image_url=row.dataset.img||(id?(PRODUCTS.find(p=>p.id===id)||{}).image_url:'')||'';
        let error;
        if(id){
          ({error}=await sb.rpc('admin_update_product',{p_id:id,p_name:name,p_description:description,p_price_aed:price,p_image_url:image_url,p_cj_pid:cj_pid,p_cj_vid:'',p_active:active,p_code:CODE}));
        }else{
          ({error}=await sb.rpc('admin_add_product',{p_site:S.id,p_name:name,p_description:description,p_price_aed:price,p_image_url:image_url,p_cj_pid:cj_pid,p_cj_vid:'',p_code:CODE}));
        }
        if(error)return alert(error.message);
        const{data:pd}=await sb.from('products').select('*').eq('site',S.id).eq('active',true).order('sort_order');
        if(pd)PRODUCTS=pd;
        alert('Product saved.');render();
      };
      $('.p-del',row).onclick=async()=>{
        if(!sb||!CODE)return alert('Unlock the panel first.');
        const id=row.dataset.id;if(!id)return row.remove();
        if(!confirm('Delete this product?'))return;
        const{error}=await sb.rpc('admin_delete_product',{p_id:id,p_code:CODE});
        if(error)return alert(error.message);
        PRODUCTS=PRODUCTS.filter(p=>p.id!==id);
        render();
      };
      $('.p-img',row).onclick=()=>{
        const input=document.createElement('input');input.type='file';input.accept='image/*';
        input.onchange=async()=>{
          const f=input.files[0];if(!f)return;
          if(!sb)return alert('Supabase is not connected - cannot upload images right now.');
          const ext=(f.name.split('.').pop()||'png').toLowerCase();
          const path=`products/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
          const{error:upErr}=await sb.storage.from('ftl-media').upload(path,f,{upsert:true,cacheControl:'3600'});
          if(upErr)return alert('Upload failed: '+upErr.message);
          const{data:pub}=sb.storage.from('ftl-media').getPublicUrl(path);
          row.dataset.img=pub.publicUrl;
          $('.dprev',row).innerHTML=`<img src="${pub.publicUrl}">`;
        };
        input.click();
      };
    }
    $$('#prodrows .cd',el).forEach(wireRow);
    $('#prodadd').onclick=()=>{
      $('#prodrows',el).insertAdjacentHTML('beforeend',productRow({}));
      wireRow($('#prodrows .cd:last-child',el));
    };
    el.querySelector('#ordersList').innerHTML='Loading…';
    (sb&&CODE?sb.rpc('read_orders',{p_code:CODE}):Promise.resolve({error:{message:'Connect Supabase and unlock the panel first'}})).then(({data,error})=>{
      const ol=el.querySelector('#ordersList');if(!ol)return;
      ol.innerHTML=error?error.message:((data||[]).map(o=>`<div class="cd"><b>${o.customer_name}</b> · ${o.city||''} ${o.emirate||''} · ${AED(o.subtotal_aed)}<br>${o.phone} ${o.email||''}<p style="margin:6px 0">${(o.items||[]).map(i=>`${i.qty}× ${i.name}`).join(', ')}</p><small>${o.payment_method} · ${o.order_status} · ${new Date(o.created_at).toLocaleString()}</small></div>`).join('')||'No orders yet.');
    });
  }
  else if(adPanel=='design'){
    el.innerHTML=panelDesign();
    [['c1','ac'],['c2','ac2'],['c3','bg'],['c4','bg2']].forEach(([id,key])=>{const i=$('#'+id);if(i){i.value=getComputedStyle(document.documentElement).getPropertyValue('--'+key).trim();i.oninput=e=>{document.documentElement.style.setProperty('--'+key,e.target.value);C['th.'+key]=e.target.value;if(document.body.classList.contains('lt'))applyLightVariant()}}});
    $$('.theme-sw',el).forEach(b=>b.onclick=()=>{
      const t=allThemes().find(x=>x.id===b.dataset.th);if(!t)return;
      const rt=document.documentElement.style;
      rt.setProperty('--ac',t.ac);rt.setProperty('--ac2',t.ac2);rt.setProperty('--bg',t.bg);rt.setProperty('--bg2',t.bg2);
      rt.setProperty('--bg-decor',t.decor);rt.setProperty('--bg-decor-size',t.dsize);rt.setProperty('--bg-decor-repeat',t.drep);
      C['th.ac']=t.ac;C['th.ac2']=t.ac2;C['th.bg']=t.bg;C['th.bg2']=t.bg2;C['th.bgDecor']=t.decor;C['th.bgDecorSize']=t.dsize;C['th.bgDecorRepeat']=t.drep;C['th.themeName']=t.id;
      ['c1','c2','c3','c4'].forEach((id,i)=>{const inp=$('#'+id);if(inp)inp.value=[t.ac,t.ac2,t.bg,t.bg2][i]});
      $$('.theme-sw',el).forEach(x=>x.classList.toggle('on',x===b));
      if(document.body.classList.contains('lt'))applyLightVariant();
      SFX.click&&SFX.click();
    });
    const bgUploadBtn=$('#addBgUpload');if(bgUploadBtn)bgUploadBtn.onclick=()=>{
      const input=document.createElement('input');input.type='file';input.accept='image/*';
      input.onchange=async()=>{
        const f=input.files[0];if(!f)return;
        if(!sb)return alert('Supabase is not connected - cannot upload images right now.');
        const ext=(f.name.split('.').pop()||'jpg').toLowerCase();
        const path=`bg-themes/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const{error:upErr}=await sb.storage.from('ftl-media').upload(path,f,{upsert:true,cacheControl:'3600'});
        if(upErr)return alert('Upload failed: '+upErr.message);
        const{data:pub}=sb.storage.from('ftl-media').getPublicUrl(path);
        const list=customBgs();
        list.push({id:'custom-'+Date.now(),name:f.name.replace(/\.[^.]+$/,''),url:pub.publicUrl,ac:'#ffb703',ac2:'#2ec4b6'});
        saveCustomBgs(list);
        await persistContent();
        render();
      };
      input.click();
    };
    $$('.cbdel',el).forEach(b=>b.onclick=async()=>{
      const id=b.closest('[data-cbid]').dataset.cbid;
      saveCustomBgs(customBgs().filter(x=>x.id!==id));
      await persistContent();
      render();
    });
    $$('[data-cbid]',el).forEach(row=>{
      const id=row.dataset.cbid;
      const upd=patch=>{const list=customBgs();const i=list.findIndex(x=>x.id===id);if(i>-1){list[i]={...list[i],...patch};saveCustomBgs(list)}};
      const nameI=$('.cbname',row);if(nameI)nameI.oninput=()=>upd({name:nameI.value});
      const acI=$('.cbac',row);if(acI)acI.oninput=()=>upd({ac:acI.value});
      const ac2I=$('.cbac2',row);if(ac2I)ac2I.oninput=()=>upd({ac2:ac2I.value});
    });
    const f1cur=famName(getComputedStyle(document.documentElement).getPropertyValue('--f1'));
    const f2cur=famName(getComputedStyle(document.documentElement).getPropertyValue('--f2'));
    const f1sel=$('#f1sel'),f2sel=$('#f2sel');
    if(f1sel){if([...f1sel.options].some(o=>o.value===f1cur))f1sel.value=f1cur;f1sel.oninput=()=>{const v=`'${f1sel.value}',sans-serif`;document.documentElement.style.setProperty('--f1',v);C['th.f1']=v;applyFonts()}}
    if(f2sel){if([...f2sel.options].some(o=>o.value===f2cur))f2sel.value=f2cur;f2sel.oninput=()=>{const v=`'${f2sel.value}',sans-serif`;document.documentElement.style.setProperty('--f2',v);C['th.f2']=v;applyFonts()}}
    $('#savedesign').onclick=()=>persistContent('Design saved.');
    $$('.dupl',el).forEach(b=>b.onclick=()=>{
      const key=b.dataset.k;
      const input=document.createElement('input');input.type='file';input.accept='image/*';
      input.onchange=async()=>{
        const f=input.files[0];if(!f)return;
        if(!sb)return alert('Supabase is not connected - cannot upload images right now.');
        const ext=(f.name.split('.').pop()||'png').toLowerCase();
        const path=`brand/${key.replace(/[^a-z0-9.]/gi,'-')}-${Date.now()}.${ext}`;
        const{error:upErr}=await sb.storage.from('ftl-media').upload(path,f,{upsert:true,cacheControl:'3600'});
        if(upErr)return alert('Upload failed: '+upErr.message);
        const{data:pub}=sb.storage.from('ftl-media').getPublicUrl(path);
        C[key]=pub.publicUrl;
        await persistContent();
        render();
      };
      input.click();
    });
    $$('.drem',el).forEach(b=>b.onclick=async()=>{delete C[b.dataset.k];await persistContent();render()});
    const introBox=$('#introToggle');if(introBox){introBox.checked=C.introOn!=='0';introBox.onchange=()=>{C.introOn=introBox.checked?'1':'0';persistContent()}}
    const ip=$('#introPreview');if(ip)ip.onclick=()=>{sessionStorage.removeItem('ftlIntro');playIntro(true)};
    $('#cc').onclick=()=>{
      if(!sb||!CODE)return alert('Unlock the panel first.');
      const nw=prompt('New admin access code (min 4 characters)');if(!nw||nw.length<4)return;
      if(nw!==prompt('Type the new code again to confirm'))return alert("Codes didn't match, nothing changed.");
      sb.rpc('change_admin_code',{p_old:CODE,p_new:nw}).then(({error})=>{if(error)return alert(error.message);CODE=nw;alert('Admin code changed.')});
    };
  }
}
function doRender(){
  resetThemeVars();applyFonts();
  if(localStorage.lt==1){document.body.classList.add('lt');applyLightVariant()}else document.body.classList.remove('lt');
  document.title=S.name;
  $('#root').innerHTML=`<div id="bar"></div><div class="brandmark">✦</div>
  <div class="strip"><span>${E('ann',S.ann)}</span><span>${netLinks()}</span></div>
  <header><a class="logo" href="#${S.tabs[0].id}"><i>${EI('logomark',S.mark)}</i>${E('brand',S.name)}</a><nav>${navLinks()}<button id="themeBtn" title="Change theme">🎨</button><button id="th" title="Light or dark">◐</button><button id="sfxBtn" title="Sound on/off">${sfxOn()?'🔊':'🔇'}</button><button id="acctBtn" title="Account">👤</button><button id="cartBtn" title="Cart">🛒<span id="cartCount"></span></button></nav></header>
  <div id="cartDrawer"></div><div id="cartScrim"></div>
  <div id="themeScrim"></div><div id="themeModal">
    <button class="modal-close" id="closeTheme" type="button">✕</button>
    <h2>Choose a theme</h2>
    <p class="sub">Pick a look — this is saved just for you, on this device.</p>
    <div class="themes-grid" id="userThemesGrid">${allThemes().map(t=>themeSwHTML(t,userTheme()||C['th.themeName']||'classic')).join('')}</div>
  </div>
  <div id="acctScrim"></div><div id="acctModal">
    <button class="modal-close" id="closeAcct" type="button">✕</button>
    <h2>Account</h2>
    <div id="acctLoggedOut">
      <button class="btn" id="googleLoginBtn" type="button" style="width:100%;margin-bottom:10px">Continue with Google</button>
      <p style="color:var(--mut);font-size:.85rem;margin:14px 0 6px">or sign in with email</p>
      <form id="magicLinkForm" class="cf"><input name="email" type="email" placeholder="Email address" required><button class="btn" type="submit" style="width:100%">Send sign-in link</button></form>
      <p id="magicLinkMsg" style="color:var(--mut);font-size:.85rem;margin-top:8px"></p>
    </div>
    <div id="acctLoggedIn" style="display:none">
      <p>Signed in as <b id="acctEmail"></b></p>
      <p style="color:var(--mut);font-size:.85rem">Your cart, orders and address now sync across your devices.</p>
      <button class="btn" id="logoutBtn" type="button" style="width:100%;margin-top:10px">Log out</button>
    </div>
  </div>
  <div id="checkoutScrim"></div><div id="checkoutModal">${checkoutModalHTML()}</div>
  ${S.tabs.map(t=>`<main class="pg" id="t-${t.id}">${ED()?`<div class="btoolbar"><button class="addb" data-tab="${t.id}" type="button">+ Add block</button></div>`:''}${t.b.map((b,i)=>ED()?`<div class="bwrap">${R[b.k](b,t.id+'.'+i+'.')}<button class="xb" data-tab="${t.id}" data-idx="${i}" type="button">✕ Remove this block (${b.k})</button></div>`:R[b.k](b,t.id+'.'+i+'.')).join('')}</main>`).join('')}
  <main class="pg" id="t-admin">${admin?adminDash():adminGate()}</main>
  <section class="outro rv" data-big="${(S.mark||'✦')}"><div class="eyebrow">${S.name}</div><h2>${E('outro.h',OUTRO_COPY[S.id]||'Let\u2019s build what\u2019s next.')}</h2>${E('outro.p','Tell us what you need and we\u2019ll take it from there.','p')}<a class="btn mag" href="#${S.contact}">${E('outro.c','Get in touch')}</a></section>
  <footer class="rv"><div><h3>${E('f.n',S.name)}</h3>${E('f.t',S.tag,'p')}</div><div><b>${E('f.h','Our companies')}</b>${NET.filter(n=>n[2]!==false).map(n=>`<a href="${n[0]}">${n[1]}</a>`).join('')}</div><div><b>${E('f.h2','WhatsApp')}</b><span data-k="wa">${C.wa??'971500000000'}</span></div><small>${E('f.c','© FTL International. All rights reserved.')} &nbsp;<a href="#admin" id="adm">🔒 Admin</a></small></footer>
  <a id="tray" href="#${S.contact}"></a><a id="wa" href="#" target="_blank">WhatsApp</a><button id="top">↑</button>
  <div id="ab"><b>Editing</b><button id="sv">Save all</button><button id="ex">Exit</button></div>`;
  wire();route();$$('.cv').forEach(fx);$$('.calc').forEach(calc);renderCartUI();
  if((location.hash||'').slice(1)=='admin'&&$('#adpanel'))fillAdPanel();
}
let lastGoodS=null;
function render(){
  try{doRender();lastGoodS=JSON.parse(JSON.stringify(S))}
  catch(e){console.error(e);if(lastGoodS){alert('That structure broke the page: '+e.message+'. Reverting to the last working version.');S=lastGoodS;doRender()}else{alert('The site structure is invalid: '+e.message)}}
}
function calc(el){const v={},c={};$$('[data-v]',el).forEach(i=>v[i.dataset.v]=+i.value||0);$$('[data-c]',el).forEach(i=>c[i.dataset.c]=parseFloat(i.textContent.replace(/[^0-9.]/g,''))||0);let r=0;try{r=Function('v','c','return '+decodeURIComponent(el.dataset.fx))(v,c)}catch(e){}$('.res',el).textContent=isFinite(r)?r.toLocaleString(undefined,{maximumFractionDigits:2}):'—'}
function tray(){const t=$('#tray');t.style.display=basket.length?'block':'none';t.textContent='Enquiry list ('+basket.length+')'}
function route(){let h=(location.hash||'#'+S.tabs[0].id).slice(1);if(!/^[\w-]+$/.test(h))h=S.tabs[0].id;const p=$('#t-'+h)?h:S.tabs[0].id;
  $$('.pg').forEach(e=>e.classList.toggle('on',e.id=='t-'+p));$$('nav a').forEach(a=>a.classList.toggle('on',a.dataset.t==p));scrollTo(0,0);
  if(p==S.contact){const m=$('textarea');if(m&&basket.length&&!m.value)m.value='I would like a quote for: '+basket.join(', ')+'.\n'}
  $$('.stp,[data-n],.rv').forEach(e=>io.observe(e))}
const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add('in');if(e.target.dataset.n&&!e.target.d){e.target.d=1;const t=+e.target.dataset.n;let n=0;const s=setInterval(()=>{n+=Math.ceil(t/40);if(n>=t){n=t;clearInterval(s)}e.target.textContent=n},30)}}));
function filt(g){const q=$('.srch',g.parentNode).value.toLowerCase(),a=$('.cats .on',g.parentNode)?.dataset.c||'';$$('.cd',g).forEach(c=>c.style.display=(!a||c.dataset.cat==a)&&c.textContent.toLowerCase().includes(q)?'':'none')}
function cats(g){const cs=[...new Set($$('.cd',g).map(c=>c.dataset.cat))],w=$('.cats',g.parentNode);w.innerHTML=`<button class="chip on" data-c="">All</button>`+cs.map(c=>`<button class="chip" data-c="${c}">${c}</button>`).join('');$$('.chip',w).forEach(b=>b.onclick=()=>{$$('.chip',w).forEach(x=>x.classList.remove('on'));b.classList.add('on');filt(g)})}
function shopApply(g){const wrap=g.parentNode,q=($('.shop-srch',wrap)?.value||'').toLowerCase(),sort=$('.shop-sort',wrap)?.value||'';const cards=$$('.cd',g);cards.forEach(c=>c.style.display=(!q||c.dataset.name.includes(q)||c.textContent.toLowerCase().includes(q))?'':'none');if(sort){const sorted=cards.slice().sort((a,b)=>{if(sort=='price-asc')return(+a.dataset.price)-(+b.dataset.price);if(sort=='price-desc')return(+b.dataset.price)-(+a.dataset.price);if(sort=='name-asc')return a.dataset.name.localeCompare(b.dataset.name);if(sort=='newest')return(b.dataset.created||'').localeCompare(a.dataset.created||'');return 0});sorted.forEach(c=>g.appendChild(c))}}
async function saveStructure(isGlobal){
  if(sb&&CODE){
    const cfg=isGlobal?{net:NET}:S;
    const site=isGlobal?'_global':S.id;
    const{error}=await sb.rpc('save_structure',{p_site:site,p_config:cfg,p_code:CODE});
    if(error)alert(error.message);
  }else if(sb){
    alert('Enter the admin code again (session expired) before saving.');
  }else{
    if(isGlobal)localStorage.ftl_net=JSON.stringify(NET);
    else localStorage['ftl_struct_'+S.id]=JSON.stringify(S);
    alert('Saved in this browser (demo mode) - connect Supabase in config.js so this is saved for every visitor.');
  }
  render();
}
const STAGE_COPY={
trade:['Sourced globally, sold fast.','Unpacked and ready.','Ready to ship.'],
tech:['Powering up.','Built node by node.','System ready.'],
motors:['From blueprint…','…to the road.','Certified and ready.'],
build:['Drawn on paper.','Taking shape.','Delivered on site.'],
labs:['Writing the code.','Turning it into a storefront.','Live and selling.']
};
function wireScrollFx(){
  if(window.__ftlFxWired)return;window.__ftlFxWired=true;
  let raf=null;
  const tick=()=>{
    raf=null;
    $$('.tl2').forEach(tl=>{
      const r=tl.getBoundingClientRect(),vh=innerHeight;
      const passed=Math.min(Math.max(vh*0.78-r.top,0),Math.max(r.height,1));
      tl.style.setProperty('--prog',(passed/Math.max(r.height,1)).toFixed(3));
    });
    const hero=$('.hero');
    if(hero&&!ED()){
      const r=hero.getBoundingClientRect();
      const frac=Math.min(1,Math.max(0,1-(r.top+r.height*0.25)/innerHeight));
      const wrap=$('.stagewrap',hero);
      if(wrap){
        wrap.style.transform=`translateY(${(-frac*22).toFixed(1)}px)`;
        const stageN=frac<0.34?1:(frac<0.68?2:3);
        $$('.stage',wrap).forEach((s,i)=>s.classList.toggle('on',i===stageN-1));
        const kicker=$('[data-kicker]',hero);
        if(kicker){
          const lines=STAGE_COPY[S.id];
          const copy=lines?lines[stageN-1]:'';
          if(kicker.textContent!==copy)kicker.textContent=copy;
        }
      }
    }
  };
  addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(tick)},{passive:true});
  addEventListener('resize',()=>{if(!raf)raf=requestAnimationFrame(tick)});
  tick();
}
function wire(){
  wireScrollFx();
  $$('.cat').forEach(g=>{cats(g);$('.srch',g.parentNode).oninput=()=>filt(g)});
  $$('.shop-grid').forEach(g=>{const wrap=g.parentNode,s=$('.shop-srch',wrap),so=$('.shop-sort',wrap);if(s)s.oninput=()=>shopApply(g);if(so)so.onchange=()=>shopApply(g)});
  $$('.add').forEach(b=>b.onclick=()=>{if(ED())return;basket.push($('h3',b.parentNode).textContent);sessionStorage.b=JSON.stringify(basket);tray();b.textContent='Added ✓';b.classList.add('pop');setTimeout(()=>b.classList.remove('pop'),500);SFX.add()});
  $$('.btn').forEach(b=>{if(!ED()){b.onmousemove=e=>{const r=b.getBoundingClientRect();b.style.transform=`translate(${(e.clientX-r.left-r.width/2)*.2}px,${(e.clientY-r.top-r.height/2)*.3}px)`};b.onmouseleave=()=>b.style.transform=''}});
  $$('.del').forEach(b=>b.onclick=e=>{e.stopPropagation();b.parentNode.remove()});
  $$('.imgbtn').forEach(b=>b.onclick=e=>{e.stopPropagation();e.preventDefault();
    const card=b.closest('.cd');
    const input=document.createElement('input');input.type='file';input.accept='image/*';
    input.onchange=async()=>{
      const f=input.files[0];if(!f)return;
      if(!sb)return alert('Supabase is not connected - cannot upload images right now.');
      const ext=(f.name.split('.').pop()||'png').toLowerCase();
      const path=`catalog-icons/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const{error:upErr}=await sb.storage.from('ftl-media').upload(path,f,{upsert:true,cacheControl:'3600'});
      if(upErr)return alert('Upload failed: '+upErr.message);
      const{data:pub}=sb.storage.from('ftl-media').getPublicUrl(path);
      $('[data-f=e]',card).innerHTML=`<img src="${pub.publicUrl}">`;
    };
    input.click();
  });
  $$('.imgdel').forEach(b=>b.onclick=e=>{e.stopPropagation();e.preventDefault();
    const card=b.closest('.cd'),em=$('[data-f=e]',card);
    if(em.querySelector('img'))em.textContent=card.dataset.efallback||'🆕';
  });
  $$('.eimgbtn').forEach(b=>b.onclick=e=>{e.stopPropagation();e.preventDefault();
    const wrap=b.closest('.icw'),icon=$('.eicon',wrap);
    const input=document.createElement('input');input.type='file';input.accept='image/*';
    input.onchange=async()=>{
      const f=input.files[0];if(!f)return;
      if(!sb)return alert('Supabase is not connected - cannot upload images right now.');
      const ext=(f.name.split('.').pop()||'png').toLowerCase();
      const path=`icons/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const{error:upErr}=await sb.storage.from('ftl-media').upload(path,f,{upsert:true,cacheControl:'3600'});
      if(upErr)return alert('Upload failed: '+upErr.message);
      const{data:pub}=sb.storage.from('ftl-media').getPublicUrl(path);
      icon.innerHTML=`<img src="${pub.publicUrl}">`;
    };
    input.click();
  });
  $$('.eimgdel').forEach(b=>b.onclick=e=>{e.stopPropagation();e.preventDefault();
    const wrap=b.closest('.icw'),icon=$('.eicon',wrap);
    if(icon.querySelector('img'))icon.textContent=icon.dataset.efallback||'🙂';
  });
  $$('[data-add]').forEach(b=>b.onclick=()=>{const g=$('.cat',b.parentNode);g.insertAdjacentHTML('beforeend',card({e:'🆕',c:'New',n:'New item',p:'Price on request'}));wire();setEdit(true)});
  $$('.calc').forEach(c=>c.oninput=()=>calc(c));
  $$('.q').forEach(b=>b.onclick=()=>{if(ED())return;SFX.tap();const m=$('.msgs',b.closest('.chat')),a=b.nextElementSibling.textContent;m.insertAdjacentHTML('beforeend',`<div class="m u">${b.textContent}</div><div class="m b" id="ty">…</div>`);m.scrollTop=1e4;setTimeout(()=>{$('#ty').textContent=a;$('#ty').removeAttribute('id');m.scrollTop=1e4},700)});
  $$('.cf').forEach(f=>f.onsubmit=async e=>{e.preventDefault();if(!G.FORMSPREE_ID)return alert('Add FORMSPREE_ID in config.js first.');
    const d=new FormData(f);d.append('_subject','New enquiry: '+S.name);const r=await fetch('https://formspree.io/f/'+G.FORMSPREE_ID,{method:'POST',body:d,headers:{Accept:'application/json'}});
    if(r.ok){if(sb)sb.from('leads').insert({site:S.id,name:d.get('name'),email:d.get('email'),phone:d.get('phone'),topic:d.get('topic'),message:d.get('message')});basket=[];sessionStorage.b='[]';tray();f.style.display='none';f.nextElementSibling.style.display='block';SFX.success()}else{SFX.error();alert('Could not send. Try again.')}});
  $$('.tilt').forEach(c=>{c.onmousemove=e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform=`perspective(700px) rotateY(${x*12}deg) rotateX(${-y*12}deg)`};c.onmouseleave=()=>c.style.transform=''});
  $('#th').onclick=()=>{SFX.click();const on=!document.body.classList.contains('lt');localStorage.lt=+on;document.body.classList.toggle('lt',on);if(on)applyLightVariant();else resetThemeVars()};
  const themeBtn=$('#themeBtn');if(themeBtn)themeBtn.onclick=()=>{SFX.open();openThemePicker()};
  const closeTheme=$('#closeTheme');if(closeTheme)closeTheme.onclick=()=>{SFX.close();closeThemePicker()};
  const themeScrim=$('#themeScrim');if(themeScrim)themeScrim.onclick=()=>{SFX.close();closeThemePicker()};
  $$('#userThemesGrid .theme-sw').forEach(b=>b.onclick=()=>{
    const t=allThemes().find(x=>x.id===b.dataset.th);if(!t)return;
    const rt=document.documentElement.style;
    rt.setProperty('--ac',t.ac);rt.setProperty('--ac2',t.ac2);rt.setProperty('--bg',t.bg);rt.setProperty('--bg2',t.bg2);
    rt.setProperty('--bg-decor',t.decor);rt.setProperty('--bg-decor-size',t.dsize);rt.setProperty('--bg-decor-repeat',t.drep);
    saveUserTheme(t.id);
    $$('#userThemesGrid .theme-sw').forEach(x=>x.classList.toggle('on',x===b));
    if(document.body.classList.contains('lt'))applyLightVariant();
    SFX.click();
  });
  const sfxBtn=$('#sfxBtn');if(sfxBtn)sfxBtn.onclick=()=>{const on=!sfxOn();localStorage.ftl_sfx=on?'1':'0';sfxBtn.textContent=on?'🔊':'🔇';if(on)SFX.click()};
  $$('nav a').forEach(a=>a.addEventListener('click',()=>SFX.nav()));
  const cartBtn=$('#cartBtn');if(cartBtn)cartBtn.onclick=()=>{const opening=!$('#cartDrawer').classList.contains('open');$('#cartDrawer').classList.toggle('open');$('#cartScrim').classList.toggle('open');opening?SFX.open():SFX.close()};
  const cartScrim=$('#cartScrim');if(cartScrim)cartScrim.onclick=()=>{$('#cartDrawer').classList.remove('open');$('#cartScrim').classList.remove('open');SFX.close()};
  const closeBtn=$('#closeCheckout');if(closeBtn)closeBtn.onclick=()=>{SFX.close();closeCheckout()};
  const acctBtn=$('#acctBtn');if(acctBtn)acctBtn.onclick=()=>{SFX.open();openAccount()};
  const closeAcctBtn=$('#closeAcct');if(closeAcctBtn)closeAcctBtn.onclick=()=>{SFX.close();closeAccount()};
  const acctScrim=$('#acctScrim');if(acctScrim)acctScrim.onclick=()=>{SFX.close();closeAccount()};
  const googleBtn=$('#googleLoginBtn');if(googleBtn)googleBtn.onclick=async()=>{if(!sb)return alert('Accounts are not configured yet.');await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}})};
  const mlForm=$('#magicLinkForm');if(mlForm)mlForm.onsubmit=async e=>{e.preventDefault();if(!sb)return;const email=new FormData(mlForm).get('email');const msg=$('#magicLinkMsg');if(msg)msg.textContent='Sending…';const{error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});if(msg)msg.textContent=error?error.message:'Check your email for a sign-in link.'};
  const logoutBtn=$('#logoutBtn');if(logoutBtn)logoutBtn.onclick=async()=>{if(sb)await sb.auth.signOut();USER=null;renderAccountUI();closeAccount()};
  const checkoutScrim=$('#checkoutScrim');if(checkoutScrim)checkoutScrim.onclick=()=>{SFX.close();closeCheckout()};
  $$('.buy').forEach(b=>b.onclick=()=>{const p=PRODUCTS.find(x=>x.id===b.dataset.id);if(p){addToCart(p);b.textContent='Added ✓';setTimeout(()=>b.textContent='Add to cart',900);SFX.add()}});
  $$('#checkoutForm').forEach(f=>f.onsubmit=async e=>{e.preventDefault();
    if(!CART.length)return alert('Your cart is empty.');
    const errEl=$('#orderErr');if(errEl){errEl.style.display='none';errEl.textContent=''}
    const btn=$('#checkoutSubmitBtn');if(btn){btn.disabled=true;btn.textContent='Processing…'}
    const d=new FormData(f);
    const orderItems=CART.map(i=>({id:i.id,name:i.name,price:i.price,qty:i.qty}));
    try{
      if(!sb)throw new Error('Payments are not configured yet.');
      const{data:orderId,error}=await sb.rpc('create_order',{p_site:S.id,p_customer_name:d.get('name'),p_phone:d.get('phone'),p_email:d.get('email')||null,p_address:d.get('address'),p_city:d.get('city'),p_emirate:d.get('emirate'),p_items:orderItems,p_subtotal_aed:cartTotal(),p_notes:d.get('notes')||null});
      if(error)throw new Error(error.message);
      const payRes=await fetch(G.SUPABASE_URL+'/functions/v1/create-payment',{
        method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+G.SUPABASE_KEY,'apikey':G.SUPABASE_KEY},
        body:JSON.stringify({order_id:orderId,return_url:location.origin+location.pathname})
      });
      const payJson=await payRes.json();
      if(!payRes.ok||!payJson.redirect_url)throw new Error(payJson.error||'Could not start payment.');
      const cw=$('.checkout-wrap');if(cw)cw.style.display='none';
      const pend=$('#orderPending');if(pend)pend.style.display='block';
      SFX.success();
      window.location.href=payJson.redirect_url;
      return;
    }catch(err){
      if(btn){btn.disabled=false;btn.textContent='Continue to payment'}
      if(errEl){errEl.textContent='Could not place order: '+err.message;errEl.style.display='block'}
      SFX.error();
      return;
    }
  });
  $('#top').onclick=()=>scrollTo(0,0);
  $('#wa').onclick=e=>{e.target.href='https://wa.me/'+$('[data-k=wa]').textContent.replace(/\D/g,'')};
  $('#ex').onclick=()=>setEdit(false);
  const addtab=$('#addtab');if(addtab)addtab.onclick=()=>{
    const id=(prompt('New tab id - short, no spaces (e.g. services)')||'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
    if(!id)return;if(S.tabs.some(t=>t.id==id))return alert('A tab with that id already exists.');
    const label=prompt('Tab label - what visitors see','New tab')||'New tab';
    S.tabs.push({id,l:label,b:[{k:'text',t:label,p:'New tab. Edit this text, or use "+ Add block" to add sections.'}]});
    saveStructure(false);
  };
  $$('.xt').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();
    if(S.tabs.length<=1)return alert('Keep at least one tab.');
    if(!confirm('Delete this tab and everything on it?'))return;
    S.tabs=S.tabs.filter(t=>t.id!=b.dataset.rmtab);
    saveStructure(false);
  });
  $$('.addb').forEach(b=>b.onclick=()=>{
    const types=Object.keys(SKEL).join(', ');
    const type=(prompt('Block type to add: '+types)||'').trim().toLowerCase();
    if(!SKEL[type])return alert('Unknown block type. Choose one of: '+types);
    const tab=S.tabs.find(t=>t.id==b.dataset.tab);tab.b.push(SKEL[type]());
    saveStructure(false);
  });
  $$('.xb').forEach(b=>b.onclick=()=>{
    if(!confirm('Remove this block?'))return;
    const tab=S.tabs.find(t=>t.id==b.dataset.tab);tab.b.splice(+b.dataset.idx,1);
    saveStructure(false);
  });
  $$('.adt').forEach(b=>b.onclick=()=>{adPanel=b.dataset.p;$$('.adt').forEach(x=>x.classList.toggle('on',x==b));fillAdPanel()});
  const lockBtn=$('#lockBtn');if(lockBtn)lockBtn.onclick=()=>{CODE='';admin=false;setEdit(false);render();route()};
  const pinEl=$('#pin');
  if(pinEl){
    const unlock=()=>{
      const code=$('#pin').value;if(!code)return;
      if(!sb)return alert("Can't verify right now - the backend hasn't loaded. Check your connection and try again.");
      sb.rpc('verify_admin',{p_code:code}).then(({data,error})=>{
        if(error||!data){SFX.error();return alert('Wrong code.')}
        SFX.success();CODE=code;admin=true;render();route();
      }).catch(()=>{SFX.error();alert('Could not reach the backend. Try again.')});
    };
    $('#unlockBtn').onclick=unlock;
    pinEl.onkeydown=e=>{if(e.key=='Enter')unlock()};
  }
  $('#sv').onclick=async()=>{$$('[data-k]').forEach(e=>{if(e.classList.contains('eicon'))return;C[e.dataset.k]=e.textContent});
    $$('.eicon').forEach(e=>{const img=e.querySelector('img');C[e.dataset.k]=img?img.src:e.textContent});
    $$('.cat').forEach(g=>C['L.'+g.dataset.lid]=JSON.stringify($$('.cd',g).map(c=>{const f=k=>$(`[data-f=${k}]`,c).textContent;const emDiv=$('[data-f=e]',c);const imgTag=emDiv.querySelector('img');return{e:imgTag?(c.dataset.efallback||'🆕'):emDiv.textContent,img:imgTag?imgTag.src:'',c:f('c'),n:f('n'),p:f('p')}})));
    if(sb&&CODE){
      const{error}=await sb.rpc('save_content',{p_site:S.id,p_items:C,p_code:CODE});
      error?SFX.error():SFX.success();
      alert(error?error.message:'Saved to Supabase');
    }else if(sb){
      SFX.error();alert('Enter the admin code again (session expired) before saving.');
    }else{
      localStorage['ftl_'+S.id]=JSON.stringify(C);SFX.success();alert('Saved in this browser (demo mode)');
    }};
  let q=0;setInterval(()=>{const a=$$('.pg.on .qt');if(a.length){a.forEach((e,i)=>e.classList.toggle('on',i==q%a.length));q++}},4000);
  const q0=$('.pg.on .qt');if(q0)q0.classList.add('on');
}
function setEdit(on,demo){document.body.classList.toggle('edit',on);$('#ab').style.display=on?'flex':'none';$$('[data-k],[data-f]').forEach(e=>e.contentEditable=on);
  if(on&&demo)alert('Demo mode: Supabase is not connected, edits save in this browser only.')}
function fx(c){const x=c.getContext('2d');let W,H,P;const rs=()=>{W=c.width=c.offsetWidth;H=c.height=c.offsetHeight;P=Array.from({length:60},()=>({x:Math.random()*W,y:Math.random()*H,v:Math.random()*2+.5,r:Math.random()*4+1}))};rs();addEventListener('resize',rs);
  const m=S.fx,col=getComputedStyle(document.documentElement).getPropertyValue('--ac').trim()||'#fff';
  (function f(){if(c.offsetParent){x.clearRect(0,0,W,H);x.fillStyle=x.strokeStyle=col;P.forEach((a,i)=>{
    if(m=='rise'){a.y-=a.v;if(a.y<-10)a.y=H+10;x.beginPath();x.arc(a.x,a.y,a.r,0,7);x.globalAlpha=.4;x.fill()}
    else if(m=='speed'){a.x+=a.v*6;if(a.x>W)a.x=-80;x.globalAlpha=.5;x.fillRect(a.x,a.y,a.v*30,2)}
    else{a.x+=a.v-1.2;a.y+=Math.sin(a.x/60);if(a.x<0||a.x>W)a.x=Math.random()*W;x.globalAlpha=.8;x.fillRect(a.x,a.y,3,3);P.slice(i+1).forEach(b=>{const d=Math.hypot(a.x-b.x,a.y-b.y);if(d<110){x.globalAlpha=1-d/110;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}})}});x.globalAlpha=1}requestAnimationFrame(f)})()}
addEventListener('scroll',()=>{const h=document.documentElement;$('#bar').style.width=scrollY/(h.scrollHeight-innerHeight)*100+'%';$('#top').style.display=scrollY>600?'block':'none'},{passive:true});
addEventListener('hashchange',route);
function playIntro(force){
  if(!force){if(C.introOn==='0')return;if(sessionStorage.ftlIntro)return}
  sessionStorage.ftlIntro='1';
  const cur=document.createElement('div');
  cur.className='curtain';
  const hasImg=typeof C.logomark==='string'&&/^https?:\/\//.test(C.logomark);
  cur.innerHTML=`${hasImg?`<span class="cmk cmki"><img src="${C.logomark}"></span>`:`<span class="cmk">${(S.mark||'\u2726')}</span>`}<b>${S.name||''}</b>`;
  document.body.appendChild(cur);
  requestAnimationFrame(()=>requestAnimationFrame(()=>cur.classList.add('go')));
  setTimeout(()=>{cur.classList.add('out');setTimeout(()=>cur.remove(),750)},900);
}
(async()=>{try{
  if(sb){
    const[{data:cd},{data:sd},{data:gd},{data:pd}]=await Promise.all([
      sb.from('site_content').select('*').eq('site',S.id),
      sb.from('site_structure').select('config').eq('site',S.id).maybeSingle(),
      sb.from('site_structure').select('config').eq('site','_global').maybeSingle(),
      sb.from('products').select('*').eq('site',S.id).eq('active',true).order('sort_order')
    ]);
    (cd||[]).forEach(r=>C[r.key]=r.value);
    if(sd&&sd.config)S=sd.config;
    if(gd&&gd.config&&gd.config.net)NET=gd.config.net;
    if(pd)PRODUCTS=pd;
  }else{
    C=JSON.parse(localStorage['ftl_'+S.id]||'{}');
    const ls=localStorage['ftl_struct_'+S.id];if(ls)try{S=JSON.parse(ls)}catch(e){}
    const ln=localStorage.ftl_net;if(ln)try{NET=JSON.parse(ln)}catch(e){}
  }
}catch(e){console.error(e)}NET=NET.map(n=>[normNetHref(n[0]),n[1],n[2]]);playIntro();render();checkPaymentReturn();initAuth()})();
})();
