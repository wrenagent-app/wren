/* BACKEND:START */
/* Client for the Wren server (server/README.md). Set the server URL in Settings; sign-in is SIWE with a browser
   wallet; the session token is a bearer token so it also works from a file:// page. Without a server the app stays
   in its read-only public mode. */
const BE=(()=>{
  const ls={get:k=>{try{return localStorage.getItem('wren.'+k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem('wren.'+k):localStorage.setItem('wren.'+k,v)}catch(e){}}};
  // On wrenagent.app the hosted server is the default; a URL saved in Settings (or an empty one) overrides it.
  const DEF_API=/(^|\.)wrenagent\.app$/.test(location.hostname)?'https://api.wrenagent.app/api':'';
  const base=()=>{const v=ls.get('api');return (v==null?DEF_API:v).replace(/\/+$/,'')};
  const tok=()=>ls.get('session');const on=()=>!!(base()&&tok());
  /* Privy login (vendor/privy/, loaded only when someone clicks Sign in). PRIVY_APP_ID is the public app id from
     dashboard.privy.io; leave it empty to keep the plain browser-wallet flow. Privy only runs on http(s) origins
     listed under "Allowed origins" in the Privy dashboard. */
  const PRIVY_APP_ID='cmxa0p58k01wk0gjmw72uc4c9';
  const pvOn=()=>!!PRIVY_APP_ID&&/^https?:$/.test(location.protocol);
  // with a server, only a server session counts as signed in; a Privy wallet alone counts only when there is no server
  const linked=()=>on()||(!base()&&!!(ls.get('pv')&&ls.get('addr')));
  let PV=null;
  async function privy(){if(!PV){await import(new URL('vendor/privy/privy.js',location.href).href);PV=window.WrenPrivy;await Promise.race([PV.init({appId:PRIVY_APP_ID,logo:new URL('brand/wren-logo-512.png',location.href).href,rpc:{rh:base()?base()+'/rpc/rh':null}}),new Promise((_,no)=>setTimeout(()=>no(new Error('Privy did not start. Check the app id and that this site is in the allowed origins.')),20000))])}return PV}
  async function call(path,opts={}){
    const b=base();if(!b)throw Object.assign(new Error(`No ${N} server set: add its URL in Settings.`),{error:'no_api'});
    const r=await fetch(b+path,{...opts,headers:{'Content-Type':'application/json',...(tok()?{Authorization:'Bearer '+tok()}:{}),...(opts.headers||{})}});
    const j=await r.json().catch(()=>({}));
    if(r.status===401&&tok()){signOut(true)}
    if(!r.ok)throw Object.assign(new Error(j.message||('HTTP '+r.status)),j,{status:r.status});return j;
  }
  const short=a=>a?a.slice(0,6)+'…'+a.slice(-4):'';
  function paintBtn(){$$('.btn-signin').forEach(b=>{if(linked()){b.textContent=short(ls.get('addr'));b.title='Signed in. Click to sign out.';b.dataset.be='out'}else{b.textContent='Sign in';b.title='';delete b.dataset.be}})}
  async function signIn(){
    if(pvOn())return privyLogin();
    if(!base()){toast(`Add your ${N} server URL in Settings first.`);go('settings');return}
    const eth=window.ethereum;if(!eth){toast('No browser wallet found. Install MetaMask or Coinbase Wallet, then try again.');return}
    try{const [addr]=await eth.request({method:'eth_requestAccounts'});await siwe(eth,addr)}catch(e){toast('Sign-in failed: '+(e.message||e))}
  }
  async function privyLogin(){
    try{toast('Opening sign-in…');const p=await privy();const u=await p.login();ls.set('pv','1');
      if(base())await siwe(await p.provider(),u.address);else{ls.set('addr',u.address);paintBtn();toast('Connected '+short(u.address));rerender()}
    }catch(e){toast('Sign-in failed: '+(e.message||e))}
  }
  // Sign-In with Ethereum against the server, with any EIP-1193 provider (browser wallet or Privy wallet)
  async function siwe(eth,addr){
      const {nonce}=await call('/auth/nonce');
      const dom=location.host||ls.get('siweDomain')||'localhost:5173',uri=location.protocol==='file:'?'http://'+dom:location.origin;
      const msg=[`${dom} wants you to sign in with your Ethereum account:`,addr,'',`Sign in to ${N}.`,'',`URI: ${uri}`,'Version: 1','Chain ID: 8453',`Nonce: ${nonce}`,`Issued At: ${new Date().toISOString()}`,`Expiration Time: ${new Date(Date.now()+6e5).toISOString()}`].join('\n');
      const signature=await eth.request({method:'personal_sign',params:[msg,addr]});
      const r=await call('/auth/verify',{method:'POST',body:JSON.stringify({message:msg,signature})});
      ls.set('session',r.token);ls.set('addr',r.user.address);paintBtn();toast('Signed in as '+short(r.user.address));rerender();
  }
  function signOut(quiet){if(!quiet&&on())call('/auth/logout',{method:'POST'}).catch(()=>{});if(!quiet&&ls.get('pv')&&pvOn())privy().then(p=>p.logout()).catch(()=>{});if(!quiet)ls.set('pv',null);ls.set('session',null);ls.set('addr',null);paintBtn();if(!quiet)toast('Signed out');rerender()}
  // sign-in buttons: real flow when a server is set, the explainer modal otherwise
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-signin],.btn-signin');if(!b)return;
    if(b.dataset.be==='out'){e.preventDefault();e.stopImmediatePropagation();if(confirm('Sign out of '+N+'?'))signOut();return}
    if(pvOn()||base()){e.preventDefault();e.stopImmediatePropagation();signIn()}
  },true);

  /* ---------- pages when signed in ---------- */
  const box=(id,inner)=>`<div class="card be-card" id="${id}">${inner}</div>`;
  const loading='<div class="lv-skel"></div><div class="lv-skel"></div>';
  const when=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  const fail=e=>`<div class="note">${I('alert')}<span>${esc(e.message||String(e))}</span></div>`;
  function pageMemory(){return `<div class="page">${head('Developers','brain','Memory',`Facts your AI clients saved through the ${N} MCP, and the ones you add here. Terminal recalls them when Memory is on.`)}
    ${box('beMemAdd',`<div class="be-row"><input id="memText" placeholder="Add a fact, e.g. I only trade on Base" maxlength="4000"><input id="memTags" placeholder="tags, comma separated" style="max-width:220px"><button class="btn light" id="memAdd">${I('plus')}Save</button></div>`)}
    <div class="pa-search" style="margin-top:14px"><span>${I('search')}</span><input id="memQ" placeholder="Search memories"></div><div id="memList" style="margin-top:12px">${loading}</div></div>`}
  async function fillMemory(){const el=$('#memList');if(!el)return;
    try{const q=($('#memQ')||{}).value||'';const d=await call('/memory?limit=100'+(q?'&q='+encodeURIComponent(q):''));
      el.innerHTML=d.items.length?d.items.map(m=>`<div class="card be-item"><div><p>${esc(m.text)}</p><small class="muted">${m.tags.map(t=>'#'+esc(t)).join(' ')} · ${esc(m.source)} · ${when(m.createdAt)}</small></div><button class="iconbtn" data-memdel="${m.id}" title="Delete">${I('trash')}</button></div>`).join('')+`<p class="fine">${d.total} memor${d.total===1?'y':'ies'}</p>`
        :`<div class="panel empty"><span class="ib">${I('brain')}</span><b>No memories yet</b><p>Add one above, or save from Claude or Cursor with memory_add.</p></div>`}catch(e){el.innerHTML=fail(e)}}
  let VDOC=null;
  function pageVault(){return `<div class="page">${head('Developers','vault','Vault','Versioned documents: every save is a new version, and any version can be restored.')}
    ${box('beVaultNew',`<div class="be-row"><input id="vTitle" placeholder="New document title"><button class="btn light" id="vNew">${I('plus')}Create</button></div>`)}
    <div class="be-two"><div id="vList">${loading}</div><div id="vDoc"></div></div></div>`}
  async function fillVault(){const el=$('#vList');if(!el)return;
    try{const d=await call('/vault?limit=100');el.innerHTML=d.items.length?d.items.map(v=>`<button class="card be-item be-pick ${VDOC===v.id?'on':''}" data-vopen="${v.id}"><div><b>${esc(v.title)}</b><small class="muted">v${v.version} · ${when(v.updatedAt)}</small></div>${I('chevr')}</button>`).join('')
      :`<div class="panel empty"><span class="ib">${I('vault')}</span><b>Your vault is empty</b><p>Create a document above, or save one from your AI client with vault_save.</p></div>`;if(VDOC)openDoc(VDOC)}catch(e){el.innerHTML=fail(e)}}
  async function openDoc(id){VDOC=id;const el=$('#vDoc');if(!el)return;el.innerHTML=loading;$$('[data-vopen]').forEach(b=>b.classList.toggle('on',b.dataset.vopen===id));
    try{const [d,v]=await Promise.all([call('/vault/'+id),call('/vault/'+id+'/versions')]);
      el.innerHTML=`<div class="card" style="padding:16px"><div class="be-row"><input id="vdTitle" value="${esc(d.title)}"><span class="mtag">v${d.version}</span></div>
        <textarea id="vdBody" rows="12" class="be-ta">${esc(d.content||'')}</textarea><div class="be-row"><input id="vdNote" placeholder="What changed (optional)"><button class="btn light" id="vdSave" data-v="${d.version}">Save as v${d.version+1}</button><button class="iconbtn" id="vdDel" title="Delete">${I('trash')}</button></div>
        <div class="eyebrow" style="margin-top:14px">Versions</div>${v.versions.map(x=>`<div class="lv-srcrow"><div><b>v${x.version}</b><small>${esc(x.note||x.title)} · ${esc(x.source||'')}</small></div><span class="mono muted">${when(x.createdAt)}</span>${x.version===v.currentVersion?'<span class="mtag new">current</span>':`<button class="btn ghost sm" data-vrest="${x.version}">Restore</button>`}</div>`).join('')}</div>`;
    }catch(e){el.innerHTML=fail(e)}}
  function pageAgentsFleet(){return `${box('beAgNew',`<div class="eyebrow">Spawn an agent</div><div class="be-row" style="margin-top:8px"><input id="agName" placeholder="name, e.g. base-launch-watcher"><select id="agSched" style="max-width:220px"><option value="">No schedule (notes only)</option><option>hourly</option><option>every 6h</option><option selected>every 12h</option><option>daily</option><option>weekly</option></select></div><textarea id="agGoal" rows="2" class="be-ta" placeholder="Goal: what should it keep watching or researching?"></textarea><div class="be-row"><span class="fine" style="flex:1">With a schedule, the server runs the agent while its AI is on and saves each report as a note. Runs only read; they never move funds, and each run counts toward your daily AI allowance.</span><button class="btn light" id="agAdd">${I('bot')}Spawn</button></div>`)}<div id="agList" style="margin-top:12px">${loading}</div>`}
  async function fillAgents(){const el=$('#agList');if(!el)return;
    try{const d=await call('/agents');el.innerHTML=d.items.length?d.items.map(a=>`<div class="card be-item" style="display:block"><div class="be-row" style="margin:0"><b style="flex:1">${esc(a.name)}</b><span class="mtag ${a.status==='active'?'new':''}">${a.status}</span>${a.schedule?`<span class="mtag">${I('clock','width:11px;height:11px')} ${esc(a.schedule)}${a.scheduleIntervalMs?'':' (not a supported schedule)'}</span>`:''}<button class="btn ghost sm" data-agrun="${a.id}">${I('zap')}Run now</button><button class="btn ghost sm" data-agst="${a.id}" data-s="${a.status==='active'?'paused':'active'}">${a.status==='active'?'Pause':'Resume'}</button><button class="iconbtn" data-agdel="${a.id}">${I('trash')}</button></div>
        <p class="muted" style="font-size:14px;margin:6px 0">${esc(a.goal||'')}</p><p class="fine" style="margin:0 0 6px">${a.lastRunAt?`Last run ${when(a.lastRunAt)} · ${esc(a.lastRunStatus||'')}`:'Not run yet'}${a.nextRunAt?` · next ${when(a.nextRunAt)}`:a.schedule&&a.status==='active'?' · runs start when the server AI is on':''}</p><div data-aglast="${a.id}"></div><div class="be-row"><input data-agnote="${a.id}" placeholder="Add a note or learning"><button class="btn ghost sm" data-agnoteb="${a.id}">Add note</button></div></div>`).join('')
      :`<div class="panel empty"><span class="ib">${I('bot')}</span><b>No agents yet</b><p>Create one above, or start from a template.</p></div>`}catch(e){el.innerHTML=fail(e)}}
  function serverCard(){return box('beSrv',`<div class="eyebrow">${N} server</div><h3>Connect this app to your server</h3><p class="muted" style="font-size:14px">Run the server from the <span class="mono">server/</span> folder (see its README), then paste its API URL here. Sign-in, Memory, Vault, Agents, API keys, the AI Terminal and the app wallet all go through it.</p>
    <div class="be-row"><input id="srvUrl" placeholder="https://api.example.com/api  or  http://127.0.0.1:8787/api" value="${esc(base())}"><button class="btn light" id="srvSave">Save</button><button class="btn ghost" id="srvTest">Test</button></div>
    ${location.protocol==='file:'?`<div class="be-row"><input id="srvDom" placeholder="sign-in domain (one of WREN_SIWE_DOMAINS)" value="${esc(ls.get('siweDomain')||'localhost:5173')}"><span class="fine">Opened as a file: the signed message uses this domain.</span></div>`:''}
    <p class="fine" id="srvMsg">${base()?(on()?'Signed in as '+short(ls.get('addr')):'Server set. Sign in with your wallet.'):'No server set: the app runs in public read-only mode.'}</p>`)}
  function keysCard(){return on()?box('beKeys',`<div class="eyebrow">API keys</div><h3>Keys for your MCP client</h3><p class="muted" style="font-size:14px">A key lets the ${N} MCP act as your account (memory, vault, agents). Keys can never sign transactions. Up to 8.</p>
    <div class="be-row"><input id="keyName" placeholder="name, e.g. laptop cursor"><input id="keyLim" inputmode="numeric" placeholder="daily limit (optional)" style="max-width:190px"><button class="btn light" id="keyAdd">${I('key')}Create key</button></div><div id="keyNew"></div><div id="keyList">${loading}</div>`):''}
  async function fillKeys(){const el=$('#keyList');if(!el)return;
    try{const d=await call('/keys');const n=v=>(+v||0).toLocaleString('en-US');
      el.innerHTML=(d.items.length?d.items.map(k=>`<div class="lv-srcrow"><div><b>${esc(k.name||'key')}</b><small class="mono">${esc(k.display||k.prefix+'…'+k.last4)} · ${k.lastUsedAt?'used '+when(k.lastUsedAt):'never used'}</small></div><span class="mono muted">${k.usedToday!=null?n(k.usedToday)+(k.dailyLimit?' / '+n(k.dailyLimit):'')+' today':''}</span><span style="display:flex;gap:6px;flex:none"><button class="btn ghost sm" data-keylim="${k.id}" data-cur="${k.dailyLimit||''}">Limit</button><button class="btn ghost sm" data-keydel="${k.id}">Revoke</button></span></div>`).join(''):'<p class="muted">No keys yet.</p>')
        +`<p class="fine">${d.items.length} of ${d.max} keys. Requests today are counted per key (UTC). A daily limit stops a key for the rest of the day once reached, which caps a leaked key or a runaway script.</p>`}catch(e){el.innerHTML=fail(e)}}
  // wallet connected through Privy, no server: the address and its live native balances, read from public RPCs
  const PVCH=[['base','ETH'],['rh','ETH'],['ely','HYPE'],['hyp','HYPE']];
  function pvWalletCard(){const a=ls.get('addr');return box('bePv',`<div class="eyebrow">Connected wallet · live</div>
    <div class="be-row" style="align-items:center;margin-top:8px"><button class="tk-addr mono" data-copy="${esc(a)}">${esc(a)} ${I('copy')}</button><span style="flex:1"></span><button class="btn ghost sm" data-signin data-be="out">Disconnect</button></div>
    <div class="be-wal" id="pvBal">${PVCH.map(([c,sym])=>`<div class="card" style="padding:14px"><div style="display:flex;gap:8px;align-items:center">${ci(c,18)}<b>${CH[c].n}</b></div><div class="lv-srcrow"><span>${sym}</span><b data-pvb="${c}"><span class="muted">reading…</span></b></div></div>`).join('')}</div>
    <p class="fine">Signed in with Privy. Balances are read live from each chain. Memory, Vault, Agents and the app wallet need the ${N} server: add it in <a href="#/settings">Settings</a>.</p>`)}
  function fillPvWallet(){const a=ls.get('addr');if(!a||!$('#pvBal'))return;
    PVCH.forEach(([c])=>LIVE.x.rpc(c,'eth_getBalance',[a,'latest'],15000).then(h=>{const v=Number(BigInt(h))/1e18;const el=$(`[data-pvb="${c}"]`);if(el)el.textContent=v===0?'0':v<1e-4?'<0.0001':v.toLocaleString('en-US',{maximumFractionDigits:4})}).catch(()=>{const el=$(`[data-pvb="${c}"]`);if(el)el.innerHTML='<span class="muted">unreadable</span>'}))}
  function walletCard(){return on()?box('beWal',`<div class="eyebrow">Your app wallet · live</div><div id="walBody">${loading}</div>`):''}
  async function fillWallet(){const el=$('#walBody');if(!el)return;
    try{const d=await call('/wallet');el.innerHTML=`<div class="be-wal">${['base','rh','sol'].map(c=>{const b=d.balances.filter(x=>x.chain===c);return `<div class="card" style="padding:14px"><div style="display:flex;gap:8px;align-items:center">${ci(c,18)}<b>${CH[c].n}</b></div><button class="tk-addr mono" data-copy="${esc(d.addresses[c])}" style="margin-top:8px">${short(d.addresses[c])} ${I('copy')}</button>${b.map(x=>`<div class="lv-srcrow"><span>${esc(x.symbol)}</span><b>${x.error?'<span class="muted">unreadable</span>':esc(x.balance)}</b></div>`).join('')}</div>`}).join('')}</div>
      <p class="fine">Signing is ${d.signingEnabled?`<b>on</b>: limit $${d.limits.perTxUsd}/tx and $${d.limits.dailyUsd}/day ($${(+d.limits.usedTodayUsd||0).toFixed(2)} used today). Every send and swap needs a fresh quote and your confirmation.`:'<b>off</b> on this server (WREN_ENABLE_SIGNING is not set), so nothing can be sent or swapped. Balances are read live.'} Elysium and HyperEVM are read-only.</p>${opsCard(d)}<div class="eyebrow" style="margin-top:18px">Recent activity</div><div id="walHist">${loading}</div>`;fillHist()}catch(e){el.innerHTML=fail(e)}}
  /* Send and swap: the server quotes and returns a confirm message; the wallet you signed in with signs that message
     (personal_sign, free, no transaction) and only then does the server sign and broadcast with the app wallet. */
  let OPS={tab:'send',q:null,d:null};
  const optCh=(list,sel)=>list.map(c=>`<option value="${c}"${c===sel?' selected':''}>${CH[c].n}</option>`).join('');
  // quick picks for the token to receive; every address is shown in full in the quote before anything is signed
  const PRESET={rh:[['$'+N.toUpperCase(),CFG.officialToken]],base:[['USDC','0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913']],sol:[['USDC','EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v']]};
  function opsCard(d){OPS.d=d;const t=OPS.tab,off=!d.signingEnabled,dis=off?' disabled':'';
    const swapCh=['base','rh','sol'].filter(c=>d.swap&&d.swap[c]);const list=t==='send'?['base','rh','sol']:swapCh;
    if(!list.includes(OPS.ch))OPS.ch=list[0];const ch=OPS.ch;
    const pre=(PRESET[ch]||[]).filter(([,a])=>a&&!/^0x0{40}$/i.test(a));
    return `<div class="card" id="walOps" style="padding:16px;margin-top:14px"><div class="tk-bs"><button data-wtab="send" class="${t==='send'?'on buy':''}">Send</button><button data-wtab="swap" class="${t==='swap'?'on buy':''}">Swap</button></div>
    ${off?`<div class="note" style="margin-top:12px">${I('info')}<span><b>Signing is off on this server.</b> You can fill the form and see the limits, but quotes and transactions are refused until the server operator sets WREN_ENABLE_SIGNING=true.</span></div>`:''}
    ${t==='send'?`<div class="be-row" style="margin-top:12px"><select id="wCh"${dis}>${optCh(list,ch)}</select><input id="wTok" placeholder="Token address (empty = native coin)"${dis}></div>
      <div class="be-row"><input id="wTo" placeholder="Recipient address"${dis}><input id="wAmt" inputmode="decimal" placeholder="Amount" style="max-width:160px"${dis}></div>`
    :`<div class="be-row" style="margin-top:12px"><select id="wCh"${dis}>${optCh(list,ch)}</select><input id="wAmt" inputmode="decimal" placeholder="Amount" style="max-width:160px"${dis}></div>
      <div class="be-row"><input id="wFrom" placeholder="From token (empty = native coin)"${dis}><input id="wTo" placeholder="To token address"${dis}></div>
      ${pre.length?`<div class="chips" style="margin:2px 0 8px">${pre.map(([l,a])=>`<button class="chip" type="button" data-wpre="${esc(a)}"${dis}>Receive ${esc(l)}</button>`).join('')}</div>`:''}`}
    <div class="be-row"><button class="btn light" id="wQuote"${dis}>${I('search')}Get quote</button></div><div id="wQ"></div>
    <p class="fine">Limit $${d.limits.perTxUsd} per transaction and $${d.limits.dailyUsd} per day. A quote is valid for a short time and nothing is signed until you confirm it with the wallet you signed in with. Swaps use ${swapCh.map(c=>`${CH[c].n} (${esc(d.swap[c])})`).join(', ')||'no aggregator'}.</p></div>`}
  const qrow=(k,v)=>v==null||v===''?'':`<div class="lv-srcrow"><span>${k}</span><b style="text-align:right;overflow-wrap:anywhere">${v}</b></div>`;
  const usdS=v=>v==null||!Number.isFinite(+v)?'':` <small class="muted">≈ $${(+v).toLocaleString('en-US',{maximumFractionDigits:2})}</small>`;
  function paintQuote(){const el=$('#wQ');if(!el)return;const q=OPS.q;if(!q){el.innerHTML='';return}
    const sum=OPS.tab==='swap'
      ?qrow('You pay',`${esc(q.amount)} ${esc(q.fromSymbol||'')}${usdS(q.usd)}`)+qrow('You receive (estimate)',`${esc(q.amountOut||'')} ${esc(q.toSymbol||'')}${usdS(q.amountOutUsd)}`)
        +qrow('Minimum you receive',`${esc(q.minAmountOut||'')} ${esc(q.toSymbol||'')} <small class="muted">(${(q.slippageBps||0)/100}% slippage cap)</small>`)
        +qrow('Price impact',q.priceImpactPct==null?'n/a':`<span class="${q.priceImpactPct<-3?'dn':''}">${q.priceImpactPct}%</span>`)
        +qrow('Route',esc([q.aggregator,...(q.route||[])].filter(Boolean).join(' · ')))+qrow('Network fee (estimate)',q.gasUsd!=null?'$'+q.gasUsd:'')
      :qrow('You send',`${esc(q.amount)} ${esc(q.symbol||'')}${usdS(q.usd)}`)+qrow('To',`<span class="mono">${esc(q.to)}</span>`)+qrow('Network',esc(CH[q.chain]?CH[q.chain].n:q.chain));
    const warn=OPS.tab==='swap'&&q.priceImpactPct!=null&&q.priceImpactPct<-3?`<div class="note" style="margin-top:10px">${I('alert')}<span>Price impact is ${q.priceImpactPct}%: the pool is thin for this size. Consider a smaller amount.</span></div>`:'';
    el.innerHTML=`<div class="card stepc" style="margin-top:12px;padding:14px"><div class="eyebrow">Quote · check before you sign</div>${sum}${warn}
      <details style="margin-top:10px"><summary class="muted" style="cursor:pointer;font-size:13px">The exact text your wallet will sign</summary><pre class="mono" style="white-space:pre-wrap;font-size:12px;margin:8px 0">${esc(q.confirmMessage)}</pre></details>
      <div class="be-row" style="margin-top:12px"><button class="btn light" id="wExec">${I('wallet')}Sign and ${OPS.tab}</button><button class="btn ghost" id="wCancel">Cancel</button></div>
      <p class="fine">Your wallet asks you to sign this text. Signing it is free; the app wallet then signs and sends the transaction.</p></div>`}
  async function signer(){if(ls.get('pv')&&pvOn())return (await privy()).provider();if(window.ethereum)return window.ethereum;throw new Error('No wallet available to sign the confirmation. Sign in again.')}
  async function quoteOps(){const v=id=>(($('#'+id)||{}).value||'').trim();OPS.ch=v('wCh');
    const body=OPS.tab==='send'?{chain:OPS.ch,to:v('wTo'),token:v('wTok')||undefined,amount:v('wAmt')}:{chain:OPS.ch,from:v('wFrom')||undefined,to:v('wTo')||undefined,amount:v('wAmt')};
    if(!body.amount||!body.to){toast(OPS.tab==='send'?'Enter a recipient and an amount.':'Enter the token to receive and an amount.');return}
    const b=$('#wQuote');b.disabled=true;try{OPS.q=await call(`/wallet/${OPS.tab}/quote`,{method:'POST',body:JSON.stringify(body)});paintQuote()}finally{b.disabled=false}}
  async function execOps(){const q=OPS.q;if(!q)return;if(Date.now()>Date.parse(q.expiresAt)){OPS.q=null;paintQuote();toast('The quote expired. Get a new one.');return}
    const b=$('#wExec');b.disabled=true;
    try{let walletSignature;if(q.walletSignatureRequired!==false){const eth=await signer();walletSignature=await eth.request({method:'personal_sign',params:[q.confirmMessage,ls.get('addr')]})}
      const r=await call(`/wallet/${OPS.tab}`,{method:'POST',body:JSON.stringify({confirm:true,confirmToken:q.confirmToken,walletSignature})});
      OPS.q=null;$('#wQ').innerHTML=`<div class="note" style="margin-top:12px">${I('check')}<span>Sent. ${r.explorer?`<a href="${esc(r.explorer)}" target="_blank" rel="noopener">View transaction</a>`:esc(r.txHash||'')}</span></div>`;fillHist()}
    catch(e){if(b)b.disabled=false;throw e}}
  document.addEventListener('change',e=>{if(e.target.id==='wCh'&&OPS.d){OPS.ch=e.target.value;OPS.q=null;const keep={};['wAmt','wFrom','wTok'].forEach(k=>{const i=$('#'+k);if(i)keep[k]=i.value});const w=$('#walOps');if(w){w.outerHTML=opsCard(OPS.d);Object.entries(keep).forEach(([k,v])=>{const i=$('#'+k);if(i)i.value=v})}}});
  const HST={broadcast:'up',failed:'dn',refused:'dn'};
  async function fillHist(){const el=$('#walHist');if(!el)return;
    try{const d=await call('/wallet/history?limit=20');const it=d.items.filter(x=>!/:quote$/.test(x.kind));
      el.innerHTML=it.length?it.map(x=>`<div class="lv-srcrow"><div><b>${esc(x.kind)}</b> <small class="muted">${esc(CH[x.chain]?CH[x.chain].n:x.chain||'')} · ${when(x.createdAt)}${x.detail&&x.detail.reason?' · '+esc(x.detail.reason):''}</small></div><span class="${HST[x.status]||''}">${esc(x.status)}${x.usd!=null?' · $'+x.usd:''}</span></div>`).join('')
        :'<p class="fine">No sends or swaps yet.</p>'}catch(e){el.innerHTML=fail(e)}}

  // swap in the real pages when signed in
  const R0={memory:ROUTES.memory,vault:ROUTES.vault,settings:ROUTES.settings,wallet:ROUTES.wallet,agents:ROUTES.agents};
  ROUTES.memory=a=>on()?pageMemory():R0.memory(a);
  ROUTES.vault=a=>on()?pageVault():R0.vault(a);
  ROUTES.settings=a=>{let h=R0.settings(a);const add=serverCard()+keysCard();const i=h.lastIndexOf('</div>');return h.slice(0,i)+add+h.slice(i)};
  ROUTES.wallet=a=>{let h=R0.wallet(a);if(!linked()||state.wallet==='trade')return h;return h.replace(/<div class="gate">[\s\S]*$/,(on()?walletCard():pvWalletCard())+'</div>')};
  ROUTES.agents=a=>{let h=R0.agents(a);if(!on()||state.agents!=='fleet')return h;return h.replace(/<div class="gate">[\s\S]*$/,pageAgentsFleet()+'</div>')};
  function after(base){
    paintBtn();
    if(base==='settings'){const s=$('#srvSave');if(s){s.onclick=()=>{const v=$('#srvUrl').value.trim();ls.set('api',v);const d=$('#srvDom');if(d)ls.set('siweDomain',d.value.trim()||null);toast(v?'Server saved':'Server cleared');rerender()};
      $('#srvTest').onclick=async()=>{const m=$('#srvMsg');const v=$('#srvUrl').value.trim().replace(/\/+$/,'');m.textContent='Testing…';try{const r=await fetch(v+'/health');const j=await r.json();m.textContent=r.ok?'Reachable: '+JSON.stringify(j).slice(0,120):'Answered '+r.status}catch(e){m.textContent='Not reachable from this page: '+e.message+' (check the URL, HTTPS and the server’s CORS origin).'}}}
      fillKeys()}
    if(!on()){if(base==='wallet'&&state.wallet!=='trade'&&linked())fillPvWallet();return}
    if(base==='memory'){fillMemory();const q=$('#memQ');let t;q.oninput=()=>{clearTimeout(t);t=setTimeout(fillMemory,300)}}
    if(base==='vault')fillVault();
    if(base==='agents'&&state.agents==='fleet')fillAgents();
    if(base==='wallet'&&state.wallet!=='trade')fillWallet();
  }
  document.addEventListener('click',async e=>{const t=e.target;const c=(s)=>t.closest(s);let x;
    try{
      if(c('#memAdd')){const text=$('#memText').value.trim();if(!text)return;await call('/memory',{method:'POST',body:JSON.stringify({text,tags:$('#memTags').value.split(',').map(s=>s.trim()).filter(Boolean)})});$('#memText').value='';fillMemory()}
      else if(x=c('[data-memdel]')){await call('/memory/'+x.dataset.memdel,{method:'DELETE'});fillMemory()}
      else if(c('#vNew')){const title=$('#vTitle').value.trim();if(!title)return;const d=await call('/vault',{method:'POST',body:JSON.stringify({title,content:''})});VDOC=d.id;fillVault()}
      else if(x=c('[data-vopen]'))openDoc(x.dataset.vopen);
      else if(x=c('#vdSave')){await call('/vault/'+VDOC,{method:'PUT',body:JSON.stringify({title:$('#vdTitle').value,content:$('#vdBody').value,note:$('#vdNote').value||undefined,baseVersion:+x.dataset.v})});toast('Saved as a new version');fillVault()}
      else if(x=c('[data-vrest]')){await call('/vault/'+VDOC+'/restore',{method:'POST',body:JSON.stringify({version:+x.dataset.vrest})});toast('Restored as a new version');fillVault()}
      else if(c('#vdDel')){if(!confirm('Delete this document and every version?'))return;await call('/vault/'+VDOC,{method:'DELETE'});VDOC=null;$('#vDoc').innerHTML='';fillVault()}
      else if(c('#agAdd')){const name=$('#agName').value.trim();if(!name)return;await call('/agents',{method:'POST',body:JSON.stringify({name,goal:$('#agGoal').value.trim()||undefined,schedule:$('#agSched').value.trim()||undefined})});ls.set('agent','1');fillAgents()}
      else if(x=c('[data-agrun]')){x.disabled=true;x.textContent='Running…';try{const r=await call('/agents/'+x.dataset.agrun+'/run',{method:'POST'});toast('Run finished');fillAgents()}catch(er){x.disabled=false;x.textContent='Run now';throw er}}
      else if(x=c('[data-agst]')){await call('/agents/'+x.dataset.agst,{method:'PATCH',body:JSON.stringify({status:x.dataset.s})});fillAgents()}
      else if(x=c('[data-agdel]')){if(!confirm('Delete this agent?'))return;await call('/agents/'+x.dataset.agdel,{method:'DELETE'});fillAgents()}
      else if(x=c('[data-agnoteb]')){const i=$(`[data-agnote="${x.dataset.agnoteb}"]`);if(!i.value.trim())return;await call(`/agents/${x.dataset.agnoteb}/notes`,{method:'POST',body:JSON.stringify({text:i.value.trim()})});i.value='';toast('Note saved')}
      else if(c('#keyAdd')){const lim=($('#keyLim')||{}).value;const k=await call('/keys',{method:'POST',body:JSON.stringify({name:$('#keyName').value.trim()||undefined,dailyLimit:lim&&lim.trim()?Number(lim.trim().replace(/[ ,]/g,'')):undefined})});ls.set('mcp','1');
        $('#keyNew').innerHTML=`<div class="note" style="margin:10px 0">${I('key')}<span><b>Copy this key now: it is shown only once.</b><br><span class="mono" style="word-break:break-all">${esc(k.key)}</span> <button class="btn ghost sm" data-copy="${esc(k.key)}">${I('copy')}Copy</button></span></div>`;fillKeys()}
      else if(x=c('[data-wtab]')){OPS={tab:x.dataset.wtab,q:null,ch:OPS.ch,d:OPS.d};const w=$('#walOps');if(w){const d=OPS.d||await call('/wallet');w.outerHTML=opsCard(d)}}
      else if(x=c('[data-wpre]')){const i=$('#wTo');if(i){i.value=x.dataset.wpre;i.focus()}}
      else if(c('#wQuote'))await quoteOps();
      else if(c('#wExec'))await execOps();
      else if(c('#wCancel')){OPS.q=null;paintQuote()}
      else if(x=c('[data-keylim]')){const v=prompt('Daily request limit for this key (empty = no limit)',x.dataset.cur||'');if(v===null)return;const t=v.trim().replace(/[ ,]/g,'');
        await call('/keys/'+x.dataset.keylim,{method:'PATCH',body:JSON.stringify({dailyLimit:t?Number(t):null})});toast(t?'Limit set to '+Number(t).toLocaleString('en-US')+' a day':'Daily limit removed');fillKeys()}
      else if(x=c('[data-keydel]')){if(!confirm('Revoke this key? Clients using it stop working.'))return;await call('/keys/'+x.dataset.keydel,{method:'DELETE'});fillKeys()}
    }catch(er){toast(er.message||String(er))}
  });

  /* ---------- Terminal: real AI over SSE when signed in ---------- */
  // the hosted server may run without an AI key: then the Terminal keeps answering with built-in commands
  let AI=null;const aiProbe=()=>{if(!base())return;fetch(base()+'/health').then(r=>r.json()).then(h=>{AI=!!(h&&h.ai&&h.ai.configured)}).catch(()=>{})};aiProbe();
  ask=function(v){
    if(!on()||AI===false)return CMD.run(v,AI===true&&!on());
    state.term='chat';if(CUR!=='terminal')CUR='terminal';
    const hist=state.msgs.filter(m=>m.t&&m.t!=='…').map(m=>({role:m.r==='u'?'user':'assistant',content:m.t})).slice(-40);
    state.msgs.push({r:'u',t:v},{r:'a',t:'…'});rerender();scrollTo(0,document.body.scrollHeight);
    const out=state.msgs[state.msgs.length-1];let acc='',tools=[];
    const paint=()=>{out.t=(tools.length?tools.map(t=>'['+t+']').join(' ')+'\n':'')+(acc||'…');const el=$$('.msg.a').pop();if(el){el.lastElementChild.textContent=out.t}scrollTo(0,document.body.scrollHeight)};
    (async()=>{
      try{const r=await fetch(base()+'/terminal/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok()},body:JSON.stringify({messages:hist.concat({role:'user',content:v}),chain:chainSel!=='all'?chainSel:undefined,memory:!!state.toggles.memory})});
        if(!r.ok){const j=await r.json().catch(()=>({}));if(r.status===401)signOut(true);throw new Error(j.message||'HTTP '+r.status)}
        const rd=r.body.pipeThrough(new TextDecoderStream()).getReader();let buf='';
        for(;;){const {value,done}=await rd.read();if(done)break;buf+=value;let i;
          while((i=buf.indexOf('\n\n'))>=0){const ch=buf.slice(0,i);buf=buf.slice(i+2);const ev=(/^event: (.*)$/m.exec(ch)||[])[1];let d=null;try{d=JSON.parse((/^data: (.*)$/m.exec(ch)||[])[1]||'null')}catch(e){}
            if(ev==='text')acc+=d.text;else if(ev==='tool_use')tools.push('reading '+d.name.replace('_',' ')+(d.input&&d.input.chain?' · '+d.input.chain:''));
            else if(ev==='refusal')acc+=(acc?'\n\n':'')+d.message;else if(ev==='error')acc+=(acc?'\n\n':'')+'Error: '+d.message;paint()}}
        if(!acc)acc='(no answer)';paint();
      }catch(e){acc='Could not reach the AI: '+e.message;paint()}
    })();
  };
  paintBtn();
  // the user's own wallet for transactions they sign themselves ($WREN staking): the Privy wallet when signed in
  // with Privy, otherwise a browser wallet
  async function wallet(){if(ls.get('pv')&&pvOn())return (await privy()).provider();if(window.ethereum)return window.ethereum;
    if(pvOn()){await privyLogin();if(ls.get('pv'))return (await privy()).provider()}
    throw new Error('No wallet found. Sign in, or open this page in a wallet app such as MetaMask.')}
  const usesPrivy=()=>!!(ls.get('pv')&&pvOn());
  // true only for Privy's own embedded wallet; an external wallet (MetaMask, Bitget…) connected through Privy signs on its own
  const privyEmbedded=()=>{try{const w=usesPrivy()&&window.WrenPrivy&&window.WrenPrivy.state().wallet;return !!(w&&w.walletClientType==='privy')}catch(e){return false}};
  // Privy refused to sign with its current session: sign in to Privy again and hand back the fresh wallet
  async function walletAgain(){const p=await privy();const u=await p.relogin();ls.set('pv','1');if(!base()){ls.set('addr',u.address);paintBtn()}return p.provider()}
  return {after,base,call,on,privyEmbedded,signIn,signOut,usesPrivy,wallet,walletAgain};
})();
{const _la2=LIVE.after;LIVE.after=(b,a)=>{_la2(b,a);BE.after(b,a)}}
/* BACKEND:END */
