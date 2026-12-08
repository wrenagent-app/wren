/* REAL:START */
/* Real data for the pages that used to be demonstrations: the Wren API (live server status), the MCP tools
   (what the package really ships), Billing and Usage (free beta, your real AI usage), Stake (honest status),
   Agents templates, activity and graph (your own agents, vault and memory), Profile (your account), and the
   Trade board (no sample rows: it waits for live data). Nothing on these pages is invented. */
const REAL=(()=>{
  const ls=k=>{try{return localStorage.getItem('wren.'+k)}catch(e){return null}};
  const API=()=>{const v=ls('api');return (v==null?(/(^|\.)wrenagent\.app$/.test(location.hostname)?'https://api.wrenagent.app/api':''):v).replace(/\/+$/,'')};
  const signed=()=>BE.on();
  const when=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  const fail=e=>`<div class="note">${I('alert')}<span>${esc(e&&e.message||String(e))}</span></div>`;
  const skel='<div class="lv-skel"></div><div class="lv-skel"></div>';
  const signBox=(ic,t,d)=>`<div class="panel empty" style="margin-top:18px"><span class="ib">${I(ic)}</span><b>${t}</b><p>${d}</p><button class="btn light" style="margin-top:12px" data-signin>${I('wallet')}Sign in</button></div>`;
  let HEALTH=null,HAT=0;
  async function health(){if(HEALTH&&Date.now()-HAT<60000)return HEALTH;const b=API();if(!b)return null;const t0=performance.now();
    const r=await fetch(b+'/health');const j=await r.json();j._ms=Math.round(performance.now()-t0);HEALTH=j;HAT=Date.now();return j}

  /* ---------- Trade board: live rows only ---------- */
  Object.keys(TOK).forEach(k=>{TOK[k]=[]});
  Object.keys(FILTERS).forEach(k=>{FILTERS[k]=[['all','All','']]});
  const _tb=tradeBody;
  tradeBody=function(){
    if(!LIVE.rows(state.tchain,state.sort))return `<div class="panel empty"><span class="ib">${I('activity')}</span><b>Loading live markets…</b><p>Reading ${CH[state.tchain]?CH[state.tchain].n:''} pools from the live sources. Nothing is shown until real data arrives.</p></div>`;
    return _tb();
  };
  for(const r of ['wallet','trade']){const f=ROUTES[r];ROUTES[r]=a=>String(f(a)).replace('SAMPLE DATA · NOT LIVE','LOADING…')}

  /* ---------- API (the real Wren server API) ---------- */
  const EPS=[
    ['Public','GET','/health','Server status: version, AI and signing switches.'],
    ['Public','GET','/ipfs/:cid','Token logos stored on IPFS (raster images only).'],
    ['Public','GET','/ipfs-meta/:cid','The logo link from token metadata stored on IPFS.'],
    ['Public','GET','/plans','Price, $WREN tiers, AI allowance, rate limits and API key limits on this server.'],
    ['Sign-in','GET','/auth/nonce','Nonce for Sign-In with Ethereum.'],
    ['Sign-in','POST','/auth/verify','Verify the signed message, get a session token.'],
    ['Account','GET','/me','Your account, app wallet addresses and AI usage today.'],
    ['Memory','GET POST','/memory','List, search and save facts.'],
    ['Vault','GET POST','/vault','Documents with every version kept.'],
    ['Agents','GET POST','/agents','Agents, notes and runs. POST /agents/:id/run runs one now.'],
    ['Account','GET','/usage','AI messages and requests per API key, by UTC day.'],
    ['Keys','GET POST PATCH','/keys','API keys (wren_sk_…) for the MCP and scripts, with requests today and an optional daily limit.'],
    ['Terminal','POST','/terminal/chat','AI chat as Server-Sent Events, with read-only market tools.'],
    ['Wallet','GET POST','/wallet','App wallet, history, quotes. Sends and swaps need signing on.']];
  function pageApiReal(){
    const b=API();
    return `<div class="page">${head('Developers','code',`${N} API`,`The same API the app uses. Public endpoints need nothing; everything else takes a session or an API key. Base URL: ${b?`<span class="mono">${esc(b)}</span>`:'set a server in Settings'}.`,`<a class="btn light" href="#/settings">${I('key')}API keys</a>`)}
     <div class="card stepc" style="margin-top:18px" id="apiStatus"><div class="eyebrow">Live status</div>${b?skel:'<p class="muted">No server set for this copy of the app. Add one in Settings.</p>'}</div>
     ${b?`<div class="card stepc" style="margin-top:14px" id="apiLimits"><div class="eyebrow">Limits on this server</div>${skel}</div>`:''}
     <div class="card stepc" style="margin-top:14px"><div class="eyebrow">Endpoints</div><h3>Everything under <span class="mono">/api</span></h3>
      <div class="rl-list">${EPS.map(([g,m,p,d])=>`<div class="rl-row"><span class="mtag">${g}</span><span class="mono rl-m">${m}</span><span class="mono rl-p">${p}</span><span class="muted rl-d">${d}</span></div>`).join('')}</div>
      <p class="fine">Full reference with request and response bodies: <a href="https://github.com/wrenagent-app/wren/blob/main/server/README.md" target="_blank" rel="noopener">server/README.md</a>.</p></div>
     <div class="card stepc" style="margin-top:14px"><div class="eyebrow">Try it</div><h3>Call it with an API key</h3><p class="muted" style="font-size:14px">Create a key in Settings (shown once), then:</p>
      <div class="cmd"><span class="t">curl -H "Authorization: Bearer wren_sk_…" ${esc(b||'https://api.wrenagent.app/api')}/memory</span><button data-copy="curl -H &quot;Authorization: Bearer YOUR_KEY&quot; ${esc(b||'https://api.wrenagent.app/api')}/memory">${I('copy')}</button></div>
      <p class="fine">Keys act as your account for memory, vault and agents. A key can never sign a transaction. Each response to a key carries <span class="mono">x-wren-key-used-today</span>, and <span class="mono">x-wren-key-daily-limit</span> when the key has one.</p></div></div>`;
  }
  async function fillApi(){const el=$('#apiStatus');if(!el||!API())return;
    try{const h=await health();const row=(k,v,ok)=>`<div class="lv-srcrow"><div><b>${k}</b></div><span class="mtag ${ok?'new':''}">${v}</span></div>`;
      el.innerHTML=`<div class="eyebrow">Live status</div>${row('Server',`online · v${esc(h.version)} · ${h._ms} ms`,h.ok)}${row('AI terminal',h.ai&&h.ai.configured?`on · ${h.ai.perDay?h.ai.perDay+' messages a day per user':'no daily limit'}`:'off on this server',h.ai&&h.ai.configured)}${row('Scheduled agents',h.agentRuns?'running':'off (needs the AI)',!!h.agentRuns)}${row('Wallet signing',h.signingEnabled?'on':'off',h.signingEnabled)}<p class="fine">Checked ${when(Date.now())} from this page.</p>`}
    catch(e){el.innerHTML=`<div class="eyebrow">Live status</div>${fail({message:'The server did not answer from this page.'})}`}
    const lm=$('#apiLimits');if(lm){try{const p=await plans();const r=p.rateLimits,k=p.apiKeys;
      lm.innerHTML=`<div class="eyebrow">Limits on this server</div><h3>${p.pricing.paid?'Paid plans':'Free during the beta'}</h3>${[
        ['API requests',(+r.generalPerMin).toLocaleString('en-US')+' a minute per account (per IP when signed out)'],['AI chat and agent runs',(+r.chatPerMin).toLocaleString('en-US')+' a minute'],['Wallet',(+r.walletPerMin).toLocaleString('en-US')+' a minute'],
        ['AI messages a day',!p.ai.configured?'AI is off on this server':p.tiers.enabled?'Set by your $'+N.toUpperCase()+' tier: see Billing':(p.ai.perDay||'No limit')],
        ['API keys',`Up to ${k.max} per account. Each key can have its own daily request limit (1 to ${(+k.dailyLimitMax).toLocaleString('en-US')}).`]]
        .map(([a,v])=>`<div class="lv-srcrow"><div><b>${a}</b></div><span class="muted" style="text-align:right">${esc(String(v))}</span></div>`).join('')}
        <p class="fine">Read live from <span class="mono">GET /plans</span>. Over a limit the API answers 429.</p>`}catch(e){lm.innerHTML=`<div class="eyebrow">Limits on this server</div>${fail(e)}`}}}
  let PLANS=null,PAT=0;
  async function plans(){if(PLANS&&Date.now()-PAT<60000)return PLANS;const b=API();if(!b)throw new Error('No server set for this copy of the app.');
    const r=await fetch(b+'/plans');if(!r.ok)throw new Error('This server does not publish its plans yet ('+r.status+').');PLANS=await r.json();PAT=Date.now();return PLANS}

  /* ---------- MCP tools (what the package really ships) ---------- */
  const TOOLS=[
    ['Market','get_token','Live price, market cap, liquidity, volume and top pools for one token (GeckoTerminal, DexScreener, Montra on Elysium).'],
    ['Market','newest_tokens','The newest pools or launches on a chain.'],
    ['Market','check_token','Honeypot and contract-risk screen: GoPlus and a honeypot.is sell simulation on Base, GoPlus on Robinhood Chain and Solana.'],
    ['Account','whoami','Which Wren account the MCP is signed in as.'],
    ['Memory','memory_add','Save a fact. It shows on the Memory page and in the Terminal.'],
    ['Memory','memory_search','Search saved memories by words or tag.'],
    ['Memory','memory_delete','Delete one memory.'],
    ['Vault','vault_list','List vault documents, newest first.'],
    ['Vault','vault_get','Read the current version of a document.'],
    ['Vault','vault_save','Create a document or save a new version. Every version is kept.'],
    ['Vault','vault_versions','Every saved version of a document.'],
    ['Agents','agent_list','Your agents with goal, status and schedule.'],
    ['Agents','agent_create','Create an agent with a goal and an optional schedule.'],
    ['Agents','agent_note','Add a note, learning or run log to an agent.'],
    ['Agents','agent_notes','Read an agent\'s notes, newest first.']];
  let toolCat='All';
  function pageTools(){
    const cats=['All','Market','Account','Memory','Vault','Agents'];const L=TOOLS.filter(t=>toolCat==='All'||t[0]===toolCat);
    return `<div class="page">${head('Developers','boxes','MCP tools',`The ${TOOLS.length} tools in ${CFG.pkg}@${CFG.ver}. Install once and your AI client (Claude, Cursor, Windsurf or any MCP client) can call them. No tool moves funds.`,`<a class="btn light" href="#/connect">${I('plug')}Install</a>`)}
     <div class="card" style="margin-top:18px;padding:18px"><div class="eyebrow">Install · ${CFG.pkg}@${CFG.ver}</div><div class="cmd"><span class="t">$ ${INSTALL}</span><button data-copy="${esc(INSTALL)}">${I('copy')}</button></div><p class="fine">Market tools work without an account. Memory, vault and agent tools need an API key from Settings. Source: <a href="https://github.com/wrenagent-app/wren/tree/main/mcp" target="_blank" rel="noopener">mcp/</a>.</p></div>
     <div class="filters" id="toolCats" style="margin-top:16px">${cats.map(c=>`<button data-tcat="${c}" class="${toolCat===c?'on':''}">${c} <span>${c==='All'?TOOLS.length:TOOLS.filter(t=>t[0]===c).length}</span></button>`).join('')}</div>
     <div class="skills">${L.map(([c,n,d])=>`<div class="card skill"><div class="h"><b class="mono">${n}</b><span class="chip">${c}</span>${c==='Market'?'<span class="badge" style="padding:0 9px">No account</span>':''}</div><p>${d}</p></div>`).join('')}</div></div>`;
  }

  /* ---------- Billing and Usage ---------- */
  let billTab='billing';
  function pageBilling(){
    const tb=tabs('rbTabs',[['billing','Billing','card'],['usage','Usage','activity']],billTab);
    const body=billTab==='billing'
      ?`<div class="card stepc" style="margin-top:18px"><div class="eyebrow">Plan</div><h3 id="billHead">Free during the beta</h3><p class="muted" style="font-size:14px" id="billNote">There is no payment, no balance and nothing to top up. Markets, honeypot checks, the Watchlist and the MCP are free. The AI terminal and scheduled agent runs share one daily allowance per account.</p>
         <div id="billPlan" class="stat-grid" style="margin-top:12px">${skel}</div></div>
       <div class="card stepc" style="margin-top:14px" id="billTiers"><div class="eyebrow">Limits by plan</div>${skel}</div>`
      :(signed()?`<div class="card stepc" style="margin-top:18px" id="usageBox"><div class="eyebrow">Usage</div>${skel}</div>`:signBox('activity','Sign in to see your usage','Your AI messages and agent runs, per day.'));
    return `<div class="page">${head('Account','card','Billing','What Wren costs you today, and what you have used.')}${tb}${body}</div>`;
  }
  const stat=([a,b,c])=>`<div class="card stat"><span>${a}</span><b>${b}</b><small>${c}</small></div>`;
  async function fillBilling(){
    const p=$('#billPlan');if(p){try{const P=await plans();const me=signed()?await BE.call('/me').catch(()=>null):null;const cur=me&&me.tier&&me.tier.enabled?me.tier.current:null;
      const h=$('#billHead'),nt=$('#billNote');if(h)h.textContent=P.pricing.paid?'Paid plans':'Free during the beta';if(nt&&P.pricing.note)nt.textContent=P.pricing.note+' Markets, honeypot checks, the Watchlist and the MCP market tools are free for everyone. The AI terminal and scheduled agent runs share one daily allowance per account.';
      const per=cur?cur.aiPerDay:P.ai.perDay;
      p.innerHTML=[['PRICE',P.pricing.price?'$'+P.pricing.price:'$0',P.pricing.paid?'Per month':'Free during the beta'],
        ['YOUR PLAN',cur?esc(cur.name):P.tiers.enabled?(signed()?'…':'Sign in'):'Standard',P.tiers.enabled?'Set by your $'+N.toUpperCase()+' balance':'Same limits for everyone'],
        ['AI MESSAGES',!P.ai.configured?'Off':per?per+' / day':'No limit','Terminal and agent runs, per account'],['MARKET DATA','Free','No account needed']].map(stat).join('')}
      catch(e){p.innerHTML=[['PRICE','$0','Free during the beta'],['MARKET DATA','Free','No account needed']].map(stat).join('')}}
    const tt=$('#billTiers');if(tt){try{const P=await plans();const me=signed()?await BE.call('/me').catch(()=>null):null;const cid=me&&me.tier&&me.tier.enabled?me.tier.current.id:null;
      const L=P.tiers.enabled?P.tiers.tiers:[P.tiers.standard];const n=x=>(+x).toLocaleString('en-US');
      tt.innerHTML=`<div class="eyebrow">Limits by plan</div><h3>${P.tiers.enabled?'Plans follow your $'+N.toUpperCase()+' balance':'One plan for everyone on this server'}</h3>
        <div class="wr-grid">${L.map(t=>`<div class="wr-tier${t.id===cid?' on':''}"><div class="eyebrow">${esc(t.name)}${t.id===cid?' · You':''}</div><h3>${P.tiers.enabled?(t.min?n(t.min)+'+':'0')+` <small>$${N.toUpperCase()}</small>`:'Everyone'}</h3>
          <div class="lv-srcrow"><span>AI messages</span><b>${!P.ai.configured?'AI off':t.aiPerDay?n(t.aiPerDay)+' / day':'No limit'}</b></div>
          <div class="lv-srcrow"><span>Agents</span><b>${t.maxAgents==null?'No limit':t.maxAgents}</b></div>
          <div class="lv-srcrow"><span>Fastest schedule</span><b>${t.minIntervalH<=1?'Hourly':'Every '+t.minIntervalH+' hours'}</b></div></div>`).join('')}</div>
        <p class="fine">Read live from <span class="mono">GET /plans</span>.${P.tiers.enabled?` Holding is enough: the server reads your balance. <a href="#/wren">How tiers work</a>.`:''}</p>`}
      catch(e){tt.innerHTML=`<div class="eyebrow">Limits by plan</div>${fail(e)}`}}
    const u=$('#usageBox');if(u){try{const g=await BE.call('/usage');const per=g.ai.perDay,used=g.ai.used||0;const bar=(v,m)=>m?`<div class="rl-bar"><i style="width:${Math.min(100,v/m*100)}%"></i></div>`:'';
      const keys=g.keys||[];
      u.innerHTML=`${g.tier&&g.tier.enabled?`<p class="fine" style="margin:0 0 8px">Plan: <b>${esc(g.tier.name)}</b> · <a href="#/wren">$${N.toUpperCase()} tiers</a></p>`:''}<div class="eyebrow">Today (UTC)</div><h3>${used}${per?' of '+per:''} AI messages</h3>${bar(used,per)}<p class="fine">Terminal chat and agent runs count here. Resets at 00:00 UTC.</p>
        <div class="eyebrow" style="margin-top:14px">API keys today</div>${keys.length?keys.map(k=>`<div class="lv-srcrow"><div><b>${esc(k.name||'key')}</b><small class="mono">${esc(k.display)}</small></div><span class="mono">${k.usedToday.toLocaleString('en-US')}${k.dailyLimit?' / '+k.dailyLimit.toLocaleString('en-US'):''} requests</span></div>${bar(k.usedToday,k.dailyLimit)}`).join('')+`<p class="fine">Every key is also limited to ${(+g.ratePerMin).toLocaleString('en-US')} requests a minute for the account. Set a daily limit per key in <a href="#/settings">Settings</a>.</p>`:'<p class="muted">No API keys. Create one in <a href="#/settings">Settings</a> for the MCP or a script.</p>'}
        <div class="eyebrow" style="margin-top:14px">AI messages, last 30 days</div>${(g.ai.recent||[]).length?g.ai.recent.map(d=>`<div class="lv-srcrow"><div><b class="mono">${esc(d.day)}</b></div><span class="mono">${d.count}</span></div>`).join(''):'<p class="muted">No AI use yet.</p>'}`}
      catch(e){u.innerHTML=fail(e)}}
  }

  /* ---------- Stake: honest status ---------- */
  function pageStakeReal(){
    const z=a=>/^0x0{40}$/i.test(a);
    const card=(eb,t,d,ch,addr,meta)=>`<div class="card stepc"><div class="eyebrow">${eb}</div><h3>${t}</h3><p class="muted" style="font-size:13px">${d}</p><div style="margin:12px 0">${cbadge(ch)}</div>${z(addr)?'<div class="cmd"><span class="t">Soon</span></div>':`<div class="cmd"><span class="t">${addr}</span><button data-copy="${addr}">${I('copy')}</button></div>`}<p class="mono muted" style="font-size:11px">${meta}</p></div>`;
    const live=!z(CFG.stakeToken);
    return `<div class="page">${head('Account','coins','Stake',`Staking for the ${N.toUpperCase()} token.`)}${tabs('pTabs',PTABS,'stake','sm')}
     <div class="card stepc" style="margin-top:20px"><div class="eyebrow">Status</div><h3>${live?'Staking contract announced':'Staking has not started'}</h3><p class="muted" style="font-size:14px">${live?'The staking token address is below. Staking from the app wallet needs signing, which is off on the hosted server today.':`Staking for $${N.toUpperCase()} has not opened, so no positions exist. Holding $${N.toUpperCase()} already raises your limits in ${N}: see the <a href="#/wren">$${N.toUpperCase()}</a> page. This page will show the staking contract and your positions once staking opens.`}</p></div>
     <div class="trust-grid two">${card('Official token',`$${N.toUpperCase()} on Robinhood Chain`,'The official $'+N.toUpperCase()+' contract. Staking will use this token once it opens.','rh',CFG.officialToken,'ERC-20 · chain 4663 · 18 decimals')}${card('Staking contract','Not deployed','Announced here and on @wrenagentapp when staking opens.','rh',CFG.stakeToken,'Robinhood Chain · chain 4663')}</div>
     <p class="fine">No APR, rewards or lock terms are promised until staking opens. Contract addresses are only ever announced here and on <a href="https://x.com/wrenagentapp" target="_blank" rel="noopener">@wrenagentapp</a>.</p></div>`;
  }

  /* ---------- Profile ---------- */
  function pageProfile(){
    const h=`<div class="page">${head('Account','user','Profile','Your identity, wallet addresses and connected accounts.')}${tabs('pTabs',PTABS,'profile','sm')}`;
    if(!signed())return h+`<div class="panel empty" style="margin-top:24px"><span class="ib">${I('user')}</span><b>Sign in to view your profile</b><p>Your sign-in address, your app wallet addresses and your usage.</p><button class="btn light" style="margin-top:14px" data-signin>Sign In / Sign Up</button></div></div>`;
    return h+`<div class="card stepc" style="margin-top:20px" id="profBox"><div class="eyebrow">Account</div>${skel}</div></div>`;
  }
  async function fillProfile(){const el=$('#profBox');if(!el)return;
    try{const me=await BE.call('/me');const row=(k,v)=>v?`<div class="lv-srcrow"><div><b>${k}</b></div><button class="tk-addr mono" data-copy="${esc(v)}">${esc(v)} ${I('copy')}</button></div>`:'';
      el.innerHTML=`<div class="eyebrow">Account</div>${row('Signed in as',me.user.address)}${row('App wallet · Base and Robinhood Chain',me.wallet&&me.wallet.base)}${row('App wallet · Solana',me.wallet&&me.wallet.sol)}
        <div class="lv-srcrow"><div><b>Signed in with</b></div><span class="mono">${esc(me.auth&&me.auth.via||me.auth&&me.auth.kind||'wallet')}</span></div>
        <div class="lv-srcrow"><div><b>AI messages today</b></div><span class="mono">${me.usage?me.usage.aiUsedToday+(me.usage.aiPerDay?' / '+me.usage.aiPerDay:''):'n/a'}</span></div>
        <div class="lv-srcrow"><div><b>Wallet signing</b></div><span class="mono">${me.signingEnabled?'on':'off on this server'}</span></div>`}
    catch(e){el.innerHTML=fail(e)}}
  // the Leaderboard tab never existed: drop it
  for(let i=PTABS.length-1;i>=0;i--)if(PTABS[i][0]==='lb')PTABS.splice(i,1);

  /* ---------- Agents: real templates, activity, graph and automations ---------- */
  TPL.length=0;
  [['Elysium launch watcher','Check the newest Montra launches on Elysium and report which ones gained liquidity or volume since the last run.',['ely'],['newest_tokens','get_token'],'Read-only. It reports on launches; it cannot buy or sell.','elysium-launch-watcher','every 6h'],
   ['Base new-launch scout','Check the newest pools on Base and flag brand-new ones with thin liquidity or a symbol copied from a known token.',['base'],['newest_tokens','get_token'],'Read-only. A flag is a signal, not a safety verdict.','base-launch-scout','every 6h'],
   ['Robinhood Chain watcher','Check the newest pools on Robinhood Chain and note the biggest liquidity and volume changes since the last run.',['rh'],['newest_tokens','get_token'],'Read-only. Scheduled runs never trade.','rh-chain-watcher','every 12h'],
   ['Solana launch monitor','Check the newest Solana pools and note the ones that reached real volume and liquidity.',['sol'],['newest_tokens','get_token'],'Read-only. Brand-new pump.fun mints are seen once they have a pool.','solana-launch-monitor','every 6h'],
   ['Token position check','Check the tokens I list in this goal (chain and contract address each) and report price, liquidity and anything unusual.',['base','rh','sol'],['get_token'],'Edit the goal to list your own addresses before you create it.','position-check','daily'],
   ['Cross-chain daily digest','One daily briefing: the newest launches on Elysium, Base, Robinhood Chain and Solana, with anything worth a closer look.',['ely','base','rh','sol'],['newest_tokens','get_token'],'Uses up to six tool calls a run, so it counts more toward the daily AI allowance.','daily-digest','daily']].forEach(t=>TPL.push(t));
  const ACT={};
  function agentsTab(tab){
    if(tab==='templates')return `<div class="card howto"><div class="eyebrow">Templates</div><h3>How templates work</h3><p class="muted" style="font-size:14px;margin-top:4px">Each template is a goal written for the tools ${N}'s agents can really call (<span class="mono">get_token</span>, <span class="mono">newest_tokens</span>). Create one and the server runs it on its schedule while the AI is on, and saves every report as a note.</p></div>
      <div class="tpl-grid">${TPL.map(([t,d,chs,tools,cav,slug,sch],i)=>`<div class="card tpl"><h3>${t}</h3><p class="desc">${d}</p>
       <div class="chips">${chs.map(k=>`<span class="badge c-${CH[k].cls}">${ci(k,16)}${CH[k].s}</span>`).join('')}</div>
       <div class="tools"><div class="eyebrow">${I('wrench')}Tools it calls</div><div class="chips" style="margin-top:8px">${tools.map(x=>`<span class="chip mono">${x}</span>`).join('')}</div></div>
       <p class="caveat">${cav}</p>
       <div class="tpl-foot"><div><div class="slug">${slug}</div><div class="sched">${I('clock')}${sch}</div></div><button class="btn light" data-tplmake="${i}">${I('bot')}Create</button></div></div>`).join('')}</div>`;
    if(tab==='fleet'&&!signed())return signBox('bot','Sign in to see your agents','An agent has a name, a goal and a schedule. The server runs it while the AI is on and saves each report as a note. Agents only read: they never move funds.')
      +`<div class="eyebrow" style="margin-top:22px">Start from a template</div><div class="trust-grid three" style="margin-top:10px">${TPL.slice(0,3).map(([t,d,chs,,,,sch])=>`<div class="card stepc"><div class="chips" style="margin:0 0 8px">${chs.map(k=>`<span class="badge c-${CH[k].cls}">${ci(k,14)}${CH[k].s}</span>`).join('')}</div><h3 style="font-size:18px">${t}</h3><p class="muted" style="font-size:13px">${d}</p><p class="mono muted" style="font-size:11px;margin-top:8px">${I('clock')} ${sch}</p></div>`).join('')}</div>`
      +`<div style="margin-top:14px"><button class="btn ghost" data-agtab="templates" type="button">${I('layout')}See all ${TPL.length} templates</button></div>`;
    if(tab==='activity')return signed()?`<div class="card stepc" style="margin-top:16px" id="agAct"><div class="eyebrow">Recent runs and notes</div>${skel}</div>`:signBox('activity','Sign in to see agent activity','Every run report and note from your agents, newest first.');
    if(tab==='graph')return signed()?`<div class="card stepc" style="margin-top:16px"><div class="eyebrow">Your workspace</div><p class="muted" style="font-size:13px">You, your agents, your vault documents and your memories, read from your account.</p><canvas id="rgcv" style="width:100%;height:420px;display:block;margin-top:10px"></canvas><p class="fine" id="rgStat">Loading…</p></div>`:signBox('share','Sign in to see your graph','Your agents, vault documents and memories, drawn from your account.');
    if(tab==='automations')return `<div class="trust-grid two" style="margin-top:16px">
       <div class="card stepc"><div class="eyebrow">Live</div><h3>Price and honeypot alerts</h3><p class="muted" style="font-size:13px">Watch any token and get an alert on a honeypot flag or a 20% move while ${N} is open.</p><a class="btn light" href="#/watchlist">${I('star')}Open Watchlist</a></div>
       <div class="card stepc"><div class="eyebrow">Live when the AI is on</div><h3>Scheduled reports</h3><p class="muted" style="font-size:13px">Give an agent a schedule (hourly, every 6h, daily…) and the server runs it and saves the report.</p><a class="btn ghost" href="#/agents" data-agtab="fleet">${I('bot')}Open Fleet</a></div>
       <div class="card stepc"><div class="eyebrow">Not available</div><h3>Recurring buys and limit orders</h3><p class="muted" style="font-size:13px">These need the app wallet to sign, and signing is off on the hosted server. Nothing here trades for you.</p></div></div>`;
    return null;
  }
  const _ag=ROUTES.agents;
  ROUTES.agents=a=>{let h=String(_ag(a)).replace(/a schedule you switch on runs one unattended, and an unattended run never moves funds\./,'give one a schedule and the server runs it while the AI is on; a run only reads and never moves funds.');
    const body=agentsTab(state.agents);if(body==null)return h;
    const i=h.indexOf('</div>',h.lastIndexOf('class="tabs'));if(i<0)return h;
    return h.slice(0,i+6)+body+'</div>'};
  async function fillActivity(){const el=$('#agAct');if(!el)return;
    try{const d=await BE.call('/agents');const L=d.items.slice(0,12);const all=[];
      await Promise.all(L.map(async a=>{try{const n=await BE.call('/agents/'+a.id+'/notes');n.items.slice(0,10).forEach(x=>all.push({...x,agent:a.name}))}catch(e){}}));
      all.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
      el.innerHTML=`<div class="eyebrow">Recent runs and notes</div>`+(all.length?all.slice(0,40).map(x=>`<div class="be-item" style="display:block;padding:10px 0;border-bottom:1px solid hsl(var(--border))"><div class="be-row" style="margin:0"><b>${esc(x.agent)}</b><span class="mtag ${x.kind==='run'?'new':''}">${esc(x.kind)}</span><span class="muted mono" style="margin-left:auto;font-size:12px">${when(x.createdAt)}</span></div><p class="muted" style="font-size:13px;margin:6px 0 0;white-space:pre-wrap">${esc(x.text)}</p></div>`).join(''):'<p class="muted">No runs or notes yet.</p>')}
    catch(e){el.innerHTML=fail(e)}}
  async function drawGraph(){const cv=$('#rgcv');if(!cv)return;
    let ag=[],vd=[],mm=[];try{[ag,vd,mm]=await Promise.all([BE.call('/agents').then(d=>d.items),BE.call('/vault').then(d=>d.items||[]),BE.call('/memory?limit=200').then(d=>d.items||[])])}catch(e){const s=$('#rgStat');if(s)s.textContent=e.message;return}
    const s=$('#rgStat');if(s)s.textContent=`${ag.length} agents · ${vd.length} vault documents · ${mm.length} memories`;
    const dpr=devicePixelRatio||1,w=cv.clientWidth,h=cv.clientHeight;cv.width=w*dpr;cv.height=h*dpr;const c=cv.getContext('2d');c.scale(dpr,dpr);
    const css=getComputedStyle(document.documentElement);const fg=`hsl(${css.getPropertyValue('--foreground')})`,mu=`hsl(${css.getPropertyValue('--muted-foreground')})`;
    const groups=[[ag,'Agents','#e2c08d',0],[vd,'Vault','#8fb8de',2.1],[mm,'Memory','#9ccf8b',4.2]];const cx=w/2,cy=h/2;
    c.font='12px Inter,sans-serif';c.textAlign='center';
    groups.forEach(([L,lab,col,a0])=>{const n=Math.min(L.length,24);const R=Math.min(w,h)*.36;
      const gx=cx+Math.cos(a0)*R*.55,gy=cy+Math.sin(a0)*R*.55;c.strokeStyle=mu;c.globalAlpha=.35;c.beginPath();c.moveTo(cx,cy);c.lineTo(gx,gy);c.stroke();
      for(let i=0;i<n;i++){const a=a0-.7+(n>1?1.4*i/(n-1):.7),x=cx+Math.cos(a)*R,y=cy+Math.sin(a)*R;c.beginPath();c.moveTo(gx,gy);c.lineTo(x,y);c.stroke();}
      c.globalAlpha=1;for(let i=0;i<n;i++){const a=a0-.7+(n>1?1.4*i/(n-1):.7),x=cx+Math.cos(a)*R,y=cy+Math.sin(a)*R;c.fillStyle=col;c.beginPath();c.arc(x,y,5,0,7);c.fill()}
      c.fillStyle=col;c.beginPath();c.arc(gx,gy,9,0,7);c.fill();c.fillStyle=fg;c.fillText(`${lab} · ${L.length}`,gx,gy-14)});
    c.fillStyle=fg;c.beginPath();c.arc(cx,cy,12,0,7);c.fill();c.fillStyle=mu;c.fillText('You',cx,cy+28)}

  /* ---------- Terminal: only controls that work ---------- */
  // suggestions are commands the Terminal really answers (built-in commands, or the AI when it is on)
  Object.assign(SUG_CHAIN,{ely:['new elysium','trending elysium','health elysium'],base:['new base','trending base','price AERO'],
    rh:['new robinhood','trending robinhood','health robinhood'],sol:['new solana','trending solana','price BONK']});
  state.term='chat';
  chatView=function(){
    const row=t=>`<button data-ask="${esc(t)}"><span>${esc(t)}</span><span class="rk">${I('eye')}READ</span></button>`;
    const cards=['ely','base','rh','sol'].map(k=>`<div class="cc ${CH[k].cls}">${cbadge(k)}${SUG_CHAIN[k].map(row).join('')}</div>`).join('');
    const intro=`<div class="bigicon">${LOGO_W}</div><h1>${N} here. What do you need?</h1><p class="sub">Live markets and honeypot checks on eleven chains. Paste a contract address to check it, or try a command below.</p>
     <div class="lbl">FOR YOU</div><button class="sug" data-ask="help">${I('sparkles')}What can you do?</button><button class="sug" data-ask="watchlist">${I('star')}My watchlist</button>
     <div class="lbl">START WITH A CHAIN</div><div class="chain-cards">${cards}</div>`;
    const msgs=`<div class="msgs">${state.msgs.map(m=>m.r==='u'?`<div class="msg u">${esc(m.t)}</div>`:`<div class="msg a"><span class="av">${LOGO}</span><div>${m.t==='…'?'<span class="typing"><span></span><span></span><span></span></span>':m.h||esc(m.t)}</div></div>`).join('')}</div>`;
    const ai=HEALTH&&HEALTH.ai&&HEALTH.ai.configured;
    return `<div class="chat">${state.msgs.length?msgs:intro}</div>
    <div class="composer-wrap"><div class="composer"><textarea id="prompt" rows="1" placeholder="Message ${N}, or paste a contract address…"></textarea>
     <div class="comp-row">${signed()?`<button class="tg ${state.toggles.memory?'on':''}" data-tg="memory" title="Let the AI use your saved memories">${I('brain')}Memory</button>`:''}<span style="flex:1"></span><button class="send" id="sendBtn">${I('up')}</button></div>
     <div class="comp-foot"><span>${ai?(signed()?'AI on: answers use live market tools.':'AI on: <a href="#" data-signin style="color:inherit;text-decoration:underline">sign in</a> to ask in plain language.'):'Built-in commands: type <b>help</b> to see them.'}</span><span class="hide-m">${I('shield','width:12px;height:12px;vertical-align:-2px')} Read-only: nothing here signs</span></div></div>
     <div class="comp-hint">Enter to send · Shift+Enter for a new line</div></div>`;
  };
  pageTerminal=function(){
    state.term='chat';
    return `<div class="term-head"><div class="eyebrow" style="margin:0">${I('msg')}Terminal</div>
     <div class="term-tools"><span class="x hide-m"><span class="chainstack">${['ely','base','rh','sol','hyp'].map(k=>ci(k,16)).join('')}</span>All chains</span><button class="iconbtn" data-newchat title="New chat">${I('plus')}</button><button class="iconbtn" data-clear title="Clear">${I('trash')}</button></div></div>`+chatView();
  };
  ROUTES.terminal=pageTerminal;
  health().then(()=>{if(CUR==='terminal'&&!state.msgs.length)rerender()}).catch(()=>{});


  /* ---------- $WREN: holder tiers (server/src/services/tiers.js) ---------- */
  let TOKEN=null,TAT=0;
  async function tokenInfo(){if(TOKEN&&Date.now()-TAT<60000)return TOKEN;const b=API();if(!b)return null;const r=await fetch(b+'/token');if(!r.ok)throw new Error('The server did not answer ('+r.status+').');TOKEN=await r.json();TAT=Date.now();return TOKEN}
  const fmtN=n=>Number(n).toLocaleString('en-US');
  const aiTxt=t=>t.aiPerDay?fmtN(t.aiPerDay)+' / day':'No daily limit';
  const aiLong=t=>t.aiPerDay?fmtN(t.aiPerDay)+' AI messages a day':'no daily AI limit';
  function wrenCa(){const a=CFG.officialToken;if(/^0x0{40}$/i.test(a))return '';
    return `<div class="card stepc" style="margin-top:18px"><div class="eyebrow">Contract</div><h3>$${N.toUpperCase()} on Robinhood Chain</h3>
      <div class="cmd" style="margin:12px 0"><span class="t" style="overflow-wrap:anywhere">${a}</span><button data-copy="${a}" aria-label="Copy contract address">${I('copy')}</button></div>
      <p class="mono muted" style="font-size:11px">ERC-20 · chain 4663 · 18 decimals · supply 1,000,000,000</p>
      <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn ghost" href="#/token/rh/${a.toLowerCase()}">${I('chart')}Token page</a><a class="btn ghost" href="https://dexscreener.com/robinhood/${a.toLowerCase()}" target="_blank" rel="noopener">${I('ext')}DexScreener</a></div>
      <p class="fine" style="margin-top:10px">This is the only official $${N.toUpperCase()} contract. Check the address before you buy.</p></div>`}
  function pageWren(){
    return `<div class="page">${head('Account','coins','$'+N.toUpperCase(),`Hold $${N.toUpperCase()} to raise your limits in ${N}. Holding is enough: nothing is sent or locked, the server only reads your balance.`)}${tabs('pTabs',PTABS,'wren','sm')}
     ${wrenCa()}
     <div id="wrTiers" style="margin-top:14px">${skel}</div>
     <div id="wrMine" style="margin-top:14px"></div>
     <div class="card stepc" style="margin-top:14px"><div class="eyebrow">How it works</div>
      <div class="lv-srcrow"><div><b>Where the balance comes from</b><small class="muted" style="display:block">$${N.toUpperCase()} on Robinhood Chain, in the wallet you sign in with plus your ${N} app wallet${typeof STAKE!=='undefined'&&STAKE.live()?`, and $${N.toUpperCase()} those wallets have <a href="#/stake">staked</a>`:''}. Read with balanceOf, refreshed every few minutes.</small></div></div>
      <div class="lv-srcrow"><div><b>What a tier changes</b><small class="muted" style="display:block">The daily allowance for the AI terminal and agent runs, how many agents you can keep, and how often an agent may run. Markets, honeypot checks, the Watchlist and the MCP stay free for everyone.</small></div></div>
      <div class="lv-srcrow"><div><b>What it never does</b><small class="muted" style="display:block">Holding moves nothing and locks nothing, and holding pays no reward or yield. Sell or move your $${N.toUpperCase()} and the tier follows the new balance. <a href="#/stake">Staking</a> is separate and optional.</small></div></div>
      <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn light" href="https://ponsfamily.com" target="_blank" rel="noopener">${I('ext')}Get $${N.toUpperCase()} on Pons</a><a class="btn ghost" href="docs.html#/app/wren">${I('book')}Read the docs</a></div></div></div>`;
  }
  async function fillWren(){
    const el=$('#wrTiers');if(!el)return;
    let info;try{info=await tokenInfo()}catch(e){el.innerHTML=fail(e);return}
    if(!info){el.innerHTML=`<div class="note">${I('info')}<span>Holder tiers live on the ${N} server. Add a server in Settings to see them.</span></div>`;return}
    const st=info.enabled?`<span class="mtag" style="color:hsl(var(--green));border-color:hsl(var(--green)/.4)">ACTIVE</span>`:`<span class="mtag">NOT ACTIVE YET</span>`;
    el.innerHTML=`<div class="card stepc"><div class="eyebrow">Holder tiers ${st}</div>
      ${info.enabled?'':`<p class="muted" style="font-size:13px;margin:4px 0 10px">The tiers switch on once the $${N.toUpperCase()} contract is set on the server. Until then everyone gets the standard limits: ${esc(aiLong(info.standard||{aiPerDay:0}))}, any number of agents, hourly schedules.</p>`}
      <div class="wr-grid">${info.tiers.map(t=>`<div class="wr-tier" data-tier="${esc(t.id)}"><div class="eyebrow">${esc(t.name)}</div><h3>${t.min?fmtN(t.min)+'+':'0'} <small>$${N.toUpperCase()}</small></h3>
        <div class="lv-srcrow"><span>AI messages</span><b>${aiTxt(t)}</b></div>
        <div class="lv-srcrow"><span>Agents</span><b>${t.maxAgents==null?'No limit':t.maxAgents}</b></div>
        <div class="lv-srcrow"><span>Fastest schedule</span><b>${t.minIntervalH<=1?'Hourly':'Every '+t.minIntervalH+' hours'}</b></div></div>`).join('')}</div></div>`;
    const m=$('#wrMine');if(!m)return;
    if(!signed()){m.innerHTML=signBox('coins','Sign in to see your tier','Your $'+N.toUpperCase()+' balance and the limits it gives you.').replace('margin-top:18px','margin-top:0');return}
    m.innerHTML=`<div class="card stepc">${skel}</div>`;
    try{const me=await BE.call('/me');const t=me.tier;
      if(!t||!t.enabled){m.innerHTML=`<div class="card stepc"><div class="eyebrow">Your limits</div><h3>Standard</h3><p class="muted" style="font-size:13px">${esc(aiLong({aiPerDay:me.usage&&me.usage.aiPerDay}))} · used today: ${me.usage?me.usage.aiUsedToday:0}</p></div>`;return}
      const c=t.current,b=t.balance||{},nx=t.next;
      const need=nx?Math.max(0,nx.min-Number(b.amount||0)):0;
      $$('.wr-tier').forEach(x=>x.classList.toggle('on',x.dataset.tier===c.id));
      m.innerHTML=`<div class="card stepc"><div class="eyebrow">Your tier</div><h3>${esc(c.name)}</h3>
        <div class="stat-grid" style="margin-top:10px">${[['BALANCE',fmtN(b.amount||0)+' $'+N.toUpperCase(),b.error?'Balance could not be read just now; counted as 0 until it can':'Checked '+when(b.checkedAt)],['AI MESSAGES',aiTxt(c),(me.usage?me.usage.aiUsedToday:0)+' used today'],['AGENTS',c.maxAgents==null?'No limit':c.maxAgents,'Fastest: '+(c.minIntervalH<=1?'hourly':'every '+c.minIntervalH+' hours')]].map(([a,v,s])=>`<div class="card stat"><span>${a}</span><b>${esc(String(v))}</b><small>${esc(s)}</small></div>`).join('')}</div>
        ${nx?`<p class="fine" style="margin-top:10px">${fmtN(Math.ceil(need))} more $${N.toUpperCase()} reaches <b>${esc(nx.name)}</b>: ${esc(aiLong(nx))} and up to ${nx.maxAgents} agents.</p>`:'<p class="fine" style="margin-top:10px">This is the highest tier.</p>'}
        <p class="fine">Counted wallets: ${(b.addresses||[]).map(a=>`<span class="mono">${esc(a.slice(0,6)+'…'+a.slice(-4))}</span>`).join(', ')}</p></div>`}
    catch(e){m.innerHTML=fail(e)}
  }
  ROUTES.wren=pageWren;
  if(!PTABS.some(t=>t[0]==='wren'))PTABS.splice(Math.max(0,PTABS.findIndex(t=>t[0]==='stake')),0,['wren','$'+N.toUpperCase()]);
  NAV.forEach(g=>{const i=g.items.findIndex(it=>it[0]==='profile');if(i>=0&&!g.items.some(it=>it[0]==='wren'))g.items.splice(i,0,['wren','$'+N.toUpperCase(),'coins'])});

  /* ---------- server status in the sidebar ---------- */
  async function paintConn(){const els=$$('.conn');if(!els.length)return;
    const set=(t,cls)=>els.forEach(e=>{e.textContent=t;e.classList.toggle('off',cls!=='on');e.classList.toggle('bad',cls==='bad')});
    if(!API())return set('Public read-only','off');
    try{const h=await health();set(h&&h.ok?'Server online':'Server unreachable',h&&h.ok?'on':'bad')}catch(e){set('Server unreachable','bad')}}

  /* ---------- install the app (PWA) ---------- */
  P.download=P.download||'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>';
  let bip=null;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();bip=e;if(CUR==='settings')rerender()});
  addEventListener('appinstalled',()=>{bip=null;toast('Wren is installed');if(CUR==='settings')rerender()});
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const ios=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  function installRow(){
    const row=(t,d,b)=>`<div class="setting" id="instRow"><div><b>${t}</b><div class="muted" style="font-size:13px">${d}</div></div>${b||''}</div>`;
    if(standalone())return row('Installed','You are using the installed app.');
    if(bip)return row('Install app',`Open ${N} in its own window, from your home screen or dock.`,`<button class="btn light sm" id="instBtn">${I('download')}Install</button>`);
    if(ios())return row('Install app','In Safari, tap Share, then <b>Add to Home Screen</b>.');
    return row('Install app','Use your browser menu: <b>Install app</b> or <b>Add to Home Screen</b> (Chrome, Edge, Safari). <a href="docs.html#/app/install">How</a>');
  }
  const R1=ROUTES.settings;ROUTES.settings=a=>R1(a).replace('<!--settings: appearance-->','<!--settings: appearance-->'+installRow());
  document.addEventListener('click',async e=>{if(!e.target.closest('#instBtn')||!bip)return;
    const ev=bip;bip=null;try{await ev.prompt();await ev.userChoice}catch(er){}rerender()});

  ROUTES.apimarket=pageApiReal;ROUTES.skills=pageTools;ROUTES.billing=pageBilling;ROUTES.stake=pageStakeReal;ROUTES.profile=pageProfile;
  Object.assign(TITLES,{apimarket:['DEVELOPERS','API'],skills:['DEVELOPERS','MCP tools'],billing:['ACCOUNT','Billing'],stake:['ACCOUNT','Stake'],profile:['ACCOUNT','Profile'],wren:['ACCOUNT','$'+N.toUpperCase()]});
  NAV.forEach(g=>g.items.forEach(it=>{if(it[0]==='apimarket')it[1]='API';if(it[0]==='skills')it[1]='MCP tools'}));
  document.addEventListener('click',async e=>{
    let x;
    if(x=e.target.closest('#rbTabs button')){e.preventDefault();e.stopPropagation();billTab=x.dataset.k;rerender();return}
    if(x=e.target.closest('#pTabs [data-k="wren"]')){e.preventDefault();e.stopPropagation();go('wren');return}
    if(x=e.target.closest('[data-tcat]')){toolCat=x.dataset.tcat;rerender();return}
    if(x=e.target.closest('[data-agtab]')){state.agents=x.dataset.agtab;if(x.tagName==='BUTTON'){e.preventDefault();rerender()}return}
    if(x=e.target.closest('[data-tplmake]')){e.preventDefault();e.stopPropagation();const t=TPL[+x.dataset.tplmake];
      if(!signed()){toast('Sign in to create an agent');return}
      try{let sch=t[6];const hrs=s=>{const m=/(\d+)\s*h/i.exec(s);return m?+m[1]:/daily/i.test(s)?24:/weekly/i.test(s)?168:/hourly/i.test(s)?1:0};
        // a template faster than the account's $WREN tier allows is created at the tier's fastest schedule
        try{const d=await BE.call('/agents');if(d.minIntervalH&&hrs(sch)<d.minIntervalH)sch='every '+d.minIntervalH+'h'}catch(x){}
        await BE.call('/agents',{method:'POST',body:JSON.stringify({name:t[5],goal:t[1],schedule:sch})});toast(sch===t[6]?`Created ${t[5]}`:`Created ${t[5]}, ${sch} on your tier`);state.agents='fleet';rerender()}catch(er){toast(er.message)}}
  },true);
  const _la=LIVE.after;LIVE.after=(b,a)=>{_la(b,a);paintConn();
    if(b==='apimarket')fillApi();if(b==='wren')fillWren();if(b==='billing')fillBilling();if(b==='profile'&&signed())fillProfile();
    if(b==='agents'&&state.agents==='activity'&&signed())fillActivity();if(b==='agents'&&state.agents==='graph'&&signed())drawGraph()};
  return {health,API};
})();
/* REAL:END */
