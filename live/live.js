/* LIVE:START */
/* Live data layer: public chain RPCs, Montra public API and GeckoTerminal, straight from the browser.
   Every call has a timeout and a cache; when a source is unreachable the page keeps its sample data. */
const LIVE=(()=>{
  const RPC={ely:'https://rpc.elysium.kinetiq.xyz',base:'https://mainnet.base.org',rh:'https://rpc.mainnet.chain.robinhood.com',sol:'https://solana-rpc.publicnode.com',hyp:'https://rpc.hyperliquid.xyz/evm',
    bnb:'https://bsc-rpc.publicnode.com',eth:'https://ethereum-rpc.publicnode.com',arb:'https://arbitrum-one-rpc.publicnode.com',poly:'https://polygon-bor-rpc.publicnode.com',avax:'https://avalanche-c-chain-rpc.publicnode.com',op:'https://optimism-rpc.publicnode.com'};
  const GT={ely:'elysium',base:'base',rh:'robinhood',sol:'solana',hyp:'hyperevm',bnb:'bsc',eth:'eth',arb:'arbitrum',poly:'polygon_pos',avax:'avax',op:'optimism'};
  const MON='https://api.montramarkets.xyz',GTA='https://api.geckoterminal.com/api/v2';
  const ALIAS={elysium:'ely',robinhood:'rh',solana:'sol',hyperevm:'hyp',bsc:'bnb',bnbchain:'bnb',ethereum:'eth',arbitrum:'arb',polygon:'poly',avalanche:'avax',optimism:'op'};
  const META={
    ely:{id:'99901',idNote:'',native:'HYPE',exp:'https://elysium.kinetiq.xyz/explorer',expL:'elysium.kinetiq.xyz/explorer',docs:'https://elysium.kinetiq.xyz/docs/what-is-elysium',
      desc:`Kinetiq's Hyperliquid L2 (chain 99901, HYPE gas). Read-only in the app: market data and Terminal read tools. The app holds no Elysium wallet and never signs here. Market data comes from the Elysium RPC and a merged catalog of Boxa, Montra and GeckoTerminal.`,
      cust:['Read-only','The app holds no Elysium wallet'],
      caps:[['App wallet',0,'None: the app holds no Elysium wallet'],['Trading in the app',0,'Read-only. Trade on Montra.'],['Launch in the app',0,'Not available in Wren.'],['Market data and read tools',1,'Live pools, prices and token pages, and the Terminal read tools'],['MCP tools',1,'Read-only: market data and honeypot checks. It holds no wallet.']]},
    base:{id:'8453',idNote:'',native:'ETH',exp:'https://basescan.org',expL:'basescan.org',
      desc:'Custodial in the app: the server holds an encrypted key for you. Sending and trading from the app wallet are coming; signing is off on the hosted server today.',cust:['Custodial','Who holds the keys in the app'],
      caps:[['App wallet',1,'Custodial: the server holds an encrypted key'],['Trading in the app',0,'Coming soon: signing is off on the hosted server'],['Launch in the app',0,'Not available in Wren.'],['Market data and read tools',1,'Live pools, prices and token pages, and the Terminal read tools'],['MCP tools',1,'Read-only: market data and honeypot checks. It holds no wallet.']]},
    rh:{id:'4663',idNote:'',native:'ETH',exp:'https://robinhoodchain.blockscout.com',expL:'robinhoodchain.blockscout.com',
      desc:'Custodial in the app: the server holds an encrypted key for you. Sending and trading from the app wallet are coming; signing is off on the hosted server today.',cust:['Custodial','Who holds the keys in the app'],
      caps:[['App wallet',1,'Custodial: the server holds an encrypted key'],['Trading in the app',0,'Coming soon: signing is off on the hosted server'],['Launch in the app',0,'Not available in Wren.'],['Market data and read tools',1,'Live pools, prices and token pages, and the Terminal read tools'],['MCP tools',1,'Read-only: market data and honeypot checks. It holds no wallet.']]},
    sol:{id:'n/a',idNote:'Not an EVM chain',native:'SOL',exp:'https://solscan.io',expL:'solscan.io',
      desc:'Custodial in the app: the server holds an encrypted key for you. Sending and trading from the app wallet are coming; signing is off on the hosted server today.',cust:['Custodial','Who holds the keys in the app'],
      caps:[['App wallet',1,'Custodial: the server holds an encrypted key'],['Trading in the app',0,'Coming soon: signing is off on the hosted server'],['Launch in the app',0,'Not available in Wren.'],['Market data and read tools',1,'Live pools, prices and token pages, and the Terminal read tools'],['MCP tools',1,'Read-only: market data and honeypot checks. It holds no wallet.']]},
    hyp:{id:'999',idNote:'HyperEVM',native:'HYPE',exp:'https://hyperevmscan.io',expL:'hyperevmscan.io',
      desc:'Read-only in the app: live markets, token pages and the honeypot screen on HyperEVM (chain 999, HYPE gas). The app holds no wallet here and never signs. Market data comes from the HyperEVM RPC and GeckoTerminal; the honeypot screen simulates a holder selling into the pool on the chain RPC.',
      cust:['Read-only','The app holds no wallet here'],
      caps:[['App wallet',0,'None: the app holds no wallet on this chain'],['Trading in the app',0,'Read-only. Each token links to its market.'],['Launch in the app',0,'Not available in Wren.'],['Market data and read tools',1,'Live pools, prices and token pages, and the Terminal read tools'],['Honeypot screen',1,'A sell into the pool simulated on the HyperEVM RPC, with the sell tax it measures'],['MCP tools',1,'Read-only: market data and honeypot checks. It holds no wallet.']]},
  };
  // six more EVM chains, read-only: market data, token pages and the GoPlus honeypot screen. No wallet, nothing signs.
  [['bnb','56','BNB','https://bscscan.com','bscscan.com','BNB Chain'],['eth','1','ETH','https://etherscan.io','etherscan.io','Ethereum'],['arb','42161','ETH','https://arbiscan.io','arbiscan.io','Arbitrum One'],
   ['poly','137','POL','https://polygonscan.com','polygonscan.com','Polygon PoS'],['avax','43114','AVAX','https://snowtrace.io','snowtrace.io','Avalanche C-Chain'],['op','10','ETH','https://optimistic.etherscan.io','optimistic.etherscan.io','OP Mainnet']]
   .forEach(([k,id,nat,exp,expL,full])=>{META[k]={id,idNote:full,native:nat,exp,expL,
    desc:`Read-only in the app: live markets, token pages and the honeypot screen on ${full} (chain ${id}, ${nat} gas). The app holds no wallet here and never signs. Market data comes from the chain RPC, GeckoTerminal and DexScreener; the honeypot screen from GoPlus${k==='bnb'||k==='eth'?' and honeypot.is':''}.`,
    cust:['Read-only','The app holds no wallet here'],
    caps:[['App wallet',0,'None: the app holds no wallet on this chain'],['Trading in the app',0,'Read-only. Each token links to its market.'],['Launch in the app',0,'Not available in Wren.'],['Market data and read tools',1,'Live pools, prices and token pages, and the Terminal read tools'],['Honeypot screen',1,'GoPlus token security'+(k==='bnb'||k==='eth'?', plus a honeypot.is sell simulation':'')],['MCP tools',1,'Read-only: market data and honeypot checks. It holds no wallet.']]}});
  const XRO=new Set(['bnb','eth','arb','poly','avax','op']);   // read-only EVM chains added later
  const SRC={};            // source health: name -> {ok, at, ms, rows, err}
  const cache={},inflight={};let geckoCool=0;
  // public chain RPCs rate-limit browsers: after an HTTP 429 a host gets a cooldown, shared by every call to it
  const RPCCOOL={},wait=ms=>new Promise(r=>setTimeout(r,ms));
  const hostOf=u=>{try{return new URL(u).host}catch(e){return String(u)}};
  const coolRpc=h=>{RPCCOOL[h]=Date.now()+8000+Math.random()*4000};
  async function j(url,opt,ttl=30000,src){
    const key=url+(opt&&opt.body||'');const c=cache[key];
    if(c&&Date.now()-c.t<ttl)return c.v;
    // a chain RPC in a 429 cooldown: keep the last value instead of asking again
    if(c&&src&&src.startsWith('rpc:')&&(RPCCOOL[hostOf(url)]||0)>Date.now())return c.v;
    if(inflight[key])return inflight[key];
    const t0=performance.now();
    return inflight[key]=(async()=>{
      // after a GeckoTerminal rate limit, later calls wait out the cooldown instead of failing together
      if(src==='gecko'){const w=geckoCool-Date.now();if(w>0)await new Promise(r=>setTimeout(r,w))}
      const isRpc=!!src&&src.startsWith('rpc:'),host=isRpc?hostOf(url):'';
      if(isRpc){const w=(RPCCOOL[host]||0)-Date.now();if(w>0)await wait(w)}
      const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),10000);
      try{const r=await fetch(url,{...(opt||{}),signal:ctl.signal,headers:{accept:'application/json',...((opt&&opt.headers)||{})}});
        if(!r.ok)throw new Error('HTTP '+r.status);const v=await r.json();cache[key]={t:Date.now(),v};
        if(src)SRC[src]={ok:true,at:Date.now(),ms:Math.round(performance.now()-t0)};return v}
      catch(e){
        // GeckoTerminal rate-limits (~30/min) and its 429 replies carry no CORS header: wait and retry once
        const n=(opt&&opt._retry)|0;
        if(src==='gecko'&&n<2&&e.name!=='AbortError'){const d=(n?6000:2500)+Math.random()*1500;geckoCool=Math.max(geckoCool,Date.now()+d);await new Promise(r=>setTimeout(r,d));delete inflight[key];try{return await j(url,{...(opt||{}),_retry:n+1},ttl,src)}catch(e2){e=e2}}
        // chain RPCs: after a 429 wait out the cooldown (or keep the last value); after a dropped request retry once.
        // Robinhood Chain's public RPC now and then sends its CORS header twice ("*,*"), which the browser rejects.
        else if(isRpc&&!n&&(e.message==='HTTP 429'||e instanceof TypeError||/^HTTP 5/.test(e.message))){const lim=e.message==='HTTP 429';if(lim)coolRpc(host);
          if(!(lim&&c)){await wait(lim?RPCCOOL[host]-Date.now():400+Math.random()*600);delete inflight[key];try{return await j(url,{...(opt||{}),_retry:1},ttl,src)}catch(e2){e=e2}}}
        if(src)SRC[src]={ok:false,at:Date.now(),err:e.name==='AbortError'?'timeout':e.message==='Failed to fetch'?'rate-limited or blocked':e.message};if(c)return c.v;throw e}
      finally{clearTimeout(to);delete inflight[key]}})();
  }
  const rpc=(k,method,params=[],ttl=4000)=>j(RPC[k],{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})},ttl,'rpc:'+k).then(r=>{if(r.error)throw new Error(r.error.message);return r.result});
  async function status(k){
    if(k==='sol'){const [slot,fees]=await Promise.all([rpc('sol','getSlot'),rpc('sol','getRecentPrioritizationFees').catch(()=>null)]);
      const f=Array.isArray(fees)&&fees.length?Math.round(fees.reduce((a,x)=>a+x.prioritizationFee,0)/fees.length):null;return {block:slot,gas:f,gasU:'µLamports/CU',blockL:'SLOT'}}
    const [b,g]=await Promise.all([rpc(k,'eth_blockNumber'),rpc(k,'eth_gasPrice')]);
    return {block:parseInt(b,16),gas:parseInt(g,16)/1e9,gasU:'gwei',blockL:'BLOCK'};
  }
  const health=()=>j(MON+'/health',null,5000,'montra');
  const stats=()=>j(MON+'/api/stats',null,60000,'montra');
  // ---- GeckoTerminal pools -> rows ----
  const KIND={trending:'trending_pools',new:'new_pools',mcap:'pools',volume:'pools',gainers:'pools'};
  async function pools(k,kind,pages=1){
    const out=[];
    for(let p=1;p<=pages;p++){
      const d=await j(`${GTA}/networks/${GT[k]}/${kind}?include=base_token,dex&page=${p}`+(kind==='pools'?'&sort=h24_volume_usd_desc':''),null,90000,'gecko');
      const inc={};(d.included||[]).forEach(x=>inc[x.id]=x);
      (d.data||[]).forEach(x=>{const r=toRow(x,inc);r.ch=k;out.push(r)});
    }
    const seen=new Set();return screen(k,out.filter(r=>{const id=r.addr||r.pool;if(seen.has(id))return false;seen.add(id);return true}));
  }
  const DEXN={montra:'Montra','boxa':'Boxa','uniswap-v3-base':'Uniswap','uniswap-v4-base':'Uniswap','aerodrome-base':'Aerodrome','aerodrome-slipstream':'Aerodrome',raydium:'Raydium','raydium-clmm':'Raydium','pumpswap':'PumpSwap','pump-fun':'pumpfun',meteora:'Meteora','meteora-dbc':'met-dbc','orca':'Orca'};
  const dexName=id=>DEXN[id]||(id||'').replace(/_/g,'-').split('-').map(w=>w[0]?w[0].toUpperCase()+w.slice(1):w).join(' ').replace(/ (Base|Solana|Elysium|Robinhood|Hyperevm|Bsc|Bnb|Eth|Ethereum|Arbitrum|Polygon|Pos|Avalanche|Avax|Optimism)+$/,'').replace(/ (Bsc|Polygon|Arbitrum|Avalanche|Optimism|Ethereum)$/,'');
  function toRow(p,inc){
    const a=p.attributes||{},rel=p.relationships||{};const bt=(inc[rel.base_token&&rel.base_token.data&&rel.base_token.data.id]||{}).attributes||{};
    const dex=rel.dex&&rel.dex.data&&rel.dex.data.id||'';const num=v=>v==null||v===''?null:+v;
    const tx=a.transactions&&a.transactions.h24;const pc=a.price_change_percentage||{};
    const mc=num(a.market_cap_usd),fdv=num(a.fdv_usd);
    return {sym:bt.symbol||String(a.name||'?').split(' / ')[0],name:bt.name||'',addr:bt.address||'',img:bt.image_url&&!/missing/.test(bt.image_url)?bt.image_url:'',
      price:num(a.base_token_price_usd),native:num(a.base_token_price_native_currency),ch1:num(pc.h1),ch24:num(pc.h24),vol:num(a.volume_usd&&a.volume_usd.h24),
      liq:num(a.reserve_in_usd),mcap:mc||fdv,fdv:!mc&&!!fdv,created:a.pool_created_at?Date.parse(a.pool_created_at):null,dex:dexName(dex),tx:tx?tx.buys+tx.sells:null,traders:tx&&tx.unique_traders!=null?tx.unique_traders:null,pool:a.address};
  }
  const ago=t=>{if(!t)return '';const s=(Date.now()-t)/1e3;return s<3600?Math.max(1,Math.round(s/60))+'m ago':s<86400?Math.round(s/3600)+'h ago':Math.round(s/86400)+'d ago'};
  const short=a=>a?a.slice(0,6)+'…'+a.slice(-4):'';
  function flags(r,counts){const t=[];if(r.created&&Date.now()-r.created<864e5)t.push('New');if(r.liq!=null&&r.liq<10000)t.push('Low liquidity');
    const n=counts&&counts[r.sym.toUpperCase()];if(n>1)t.push('Shared ×'+n);if(r.curve)t.push(r.prog!=null?'Curve '+(r.prog<10?r.prog.toFixed(1):Math.round(r.prog))+'%':'Bonding curve');if(r.dex)t.push(r.dex);if(r.sec)t.push(secTag(r.sec));return t.join('|')}
  const symCounts=L=>{const c={};L.forEach(r=>{const s=r.sym.toUpperCase();c[s]=(c[s]||0)+1});return c};
  // TOK-compatible rows for the existing trade table: [sym,name,addr,price,1h,24h,vol,liq,mcap,age,tags,fdv,img]
  const asTok=(L,k)=>{const c=symCounts(L);return L.map(r=>[r.sym,r.name,short(r.addr),r.price,r.ch1,r.ch24,r.vol,r.liq,r.mcap,ago(r.created),flags(r,c),r.fdv?1:0,r.img,r.addr,k,r.holders])};
  const LIVEROWS={};             // `${chain}:${sort}` -> {rows, at}
  const rows=(k,s)=>{const x=LIVEROWS[k+':'+s];return x?x.tok:null};
  const filters=(k,s)=>{const x=LIVEROWS[k+':'+s];if(!x)return null;const c={};x.raw.forEach(r=>{if(r.dex)c[r.dex]=(c[r.dex]||0)+1});
    return [['all','All',x.raw.length],...Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([d,n])=>[d,d,n])]};
  async function loadBoard(k,s){const raw=s==='new'&&LP[k]?await newest(k):await pools(k,KIND[s]||'trending_pools',1);LIVEROWS[k+':'+s]={raw,tok:asTok(raw,k),at:Date.now()};return raw}
  const avatar=(sym,img,sz=34)=>img?`<span class="av" style="width:${sz}px;height:${sz}px;background:hsl(var(--muted))"><img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" style="width:100%;height:100%;border-radius:50%;object-fit:cover" data-l="${esc((sym||'?')[0])}" data-c="${avc(sym||'?')}" onerror="__ipfsNext(this)"></span>`:`<span class="av" style="width:${sz}px;height:${sz}px;background:${avc(sym||'?')}">${esc((sym||'?')[0])}</span>`;
  const srcName=(k,s)=>s==='new'&&LP[k]?LP[k]:'GeckoTerminal';
  const time=t=>new Date(t).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  function markLive(sel,src){$$(sel||'[data-livelbl]').forEach(e=>{e.textContent='LIVE · '+src+' · '+time(Date.now());e.classList.add('is-live')})}

  /*@LAUNCHPADS*/

  /* ---------- chain detail page ---------- */
  function pageChain(k){
    const m=META[k],c=CH[k];
    const btns=`<div class="ph-btns"><a class="btn ghost" href="${m.exp}" target="_blank" rel="noopener">${I('ext')}Explorer</a>${k==='ely'?`<a class="btn ghost" href="${m.docs}" target="_blank" rel="noopener">${I('ext')}Docs</a><a class="btn ghost" href="https://montramarkets.xyz" target="_blank" rel="noopener">${I('ext')}Montra</a>`:`<a class="btn light" href="#/trade/${k}">${I('swap')}${XRO.has(k)||k==='hyp'?'Markets on':'Trade on'} ${c.n}</a>`}</div>`;
    const info=[['CUSTODY',m.cust[0],m.cust[1]],['CHAIN ID',m.id,m.idNote],['NATIVE TOKEN',m.native,''],['EXPLORER',`<a href="${m.exp}" target="_blank" rel="noopener">${m.expL}</a>`,'']];
    const capRows=m.caps.map(([l,ok,d])=>`<div class="lv-cap"><span class="${ok?'y':'n'}">${ok?I('check'):'—'}</span><b>${l}</b><span class="muted">${ok?'Yes. ':'No. '}${d}</span></div>`).join('');
    const statusCard=`<div class="card lv-status" id="lvStatus"><div class="lv-st-head">${ci(k,30)}<div><b>${c.n}</b><small>${kicon(c.k)}${c.k}</small></div><span class="lv-pill" id="lvOnline"><i></i>Connecting…</span></div>
      <div class="lv-kpis"><div><span id="lvBlockL">${k==='sol'?'SLOT':'BLOCK'}</span><b id="lvBlock">—</b></div><div><span>${k==='sol'?'PRIORITY FEE':'GAS'}</span><b id="lvGas">—</b></div>${k==='ely'?'<div><span>INDEXER LAG</span><b id="lvLag">—</b><small>blocks</small></div>':'<div><span>BLOCK TIME</span><b id="lvBt">—</b></div>'}</div>
      <p class="fine" id="lvUpd">Reading ${c.n} RPC…</p></div>`;
    const montra=k==='ely'?`<div class="card lv-montra"><div class="eyebrow">Montra public API</div><h3>Platform totals</h3><p class="muted">Everything launched and traded through Montra on Elysium, overall and over the last 24 hours.</p><span class="lv-pill" id="lvMonPill"><i></i>Connecting…</span>
      <div class="eyebrow" style="margin-top:16px">Overall</div><div class="lv-grid" id="lvMonAll">${['TOKENS LAUNCHED','HOLDERS','SWAPS','VOLUME','FEES'].map(x=>`<div><span>${x}</span><b>—</b></div>`).join('')}</div>
      <div class="eyebrow" style="margin-top:16px">Last 24 hours</div><div class="lv-grid" id="lvMon24">${['LAUNCHED','SWAPS','VOLUME','FEES'].map(x=>`<div><span>${x}</span><b>—</b></div>`).join('')}</div>
      <p class="fine">Source: api.montramarkets.xyz/api/stats. Volume is the pool's side and leaves out hook fees, so fees over volume can pass 100% inside an anti-snipe window (per Montra docs).</p></div>`:'';
    const cat=(id,t,d)=>`<div class="card lv-cat"><div class="eyebrow">Market catalog</div><h3>${t}</h3><p class="muted">${d}</p><div id="${id}" class="lv-list"><div class="lv-skel"></div><div class="lv-skel"></div><div class="lv-skel"></div></div></div>`;
    return `<div class="page lv-page">
      <div class="ph"><div class="ph-row"><div><div class="eyebrow">CHAIN <span class="badge c-${c.cls}" style="margin-left:6px">${ci(k,16)}${c.n}<span class="k">${kicon(c.k)}${c.k}</span></span></div><h1>${c.n}</h1><p>${m.desc}</p></div>${btns}</div></div>
      <div class="lv-info card">${info.map(([a,b,d])=>`<div><span>${a}</span><b>${b}</b>${d?`<small>${d}</small>`:''}</div>`).join('')}</div>
      <div class="lv-two"><div class="card lv-caps"><div class="eyebrow">Capabilities</div><h3>What the app can do here</h3>${capRows}</div>${statusCard}</div>
      ${montra}
      <div class="lv-two">${cat('lvTop','Top by market cap',`The 8 largest ${c.n} tokens by market cap across the most active pools. Thin pools are listed after the liquid ones.`)}${cat('lvNew','Newest',LP[k]?`The 8 newest tokens launched on <a href="${LPURL[k]}" target="_blank" rel="noopener">${LP[k]}</a>, read live from the launchpad${k==='sol'?' as they are created':''}. New tokens are untested: read the address before the name.`:`The 8 most recently created ${c.n} pools. New tokens are untested: read the liquidity before the price.`)}</div>
      <div class="lv-board"><div class="eyebrow">${c.n.toUpperCase()} TOKENS · LIVE</div><h2>Market board</h2><p class="muted">Live pools from GeckoTerminal. Read-only market data: token names and symbols are chosen by whoever launched the token and are shown as plain text, the address is the identity.${k==='ely'?` ${N} does not sign Elysium transactions in the app.`:XRO.has(k)||k==='hyp'?` ${N} holds no wallet on ${c.n} and never signs here.`:''}</p>
        <div class="tabs" id="lvSort" style="margin-top:14px">${SORTS.map(([s,l,ic])=>`<button data-k="${s}" class="${state.sort===s?'on':''}">${I(ic)}${l}</button>`).join('')}</div>
        <p class="rank">${(SORTS.find(s=>s[0]===state.sort)||SORTS[0])[3]} <span class="sample" data-livelbl>LOADING…</span></p>
        <div class="eyebrow" style="margin-top:12px">Launchpads</div><div class="filters" id="lvLp" style="margin-top:8px"></div>
        <div id="lvBoard"><div class="lv-skel"></div><div class="lv-skel"></div><div class="lv-skel"></div></div></div>
      <div class="card lv-src"><div class="eyebrow">Data sources</div><h3>Where these numbers come from</h3><p class="muted">Every number on this page is read live from a public source in your browser. A failed source keeps its last good figures and is shown here.</p><div id="lvSrc"></div></div>
    </div>`;
  }
  const catRow=r=>`<div class="lv-row"${r.addr&&r.ch?` data-tok="${esc(r.addr)}" data-tch="${r.ch}"`:''}>${avatar(r.sym,r.img,30)}<div class="lv-nm"><b>$${esc(r.sym)}</b><small>${esc(r.name)}</small><div>${tags(flags(r))}</div></div><div class="lv-num"><b>${fp(r.price)}</b><small>${pc(r.ch24)||'n/a'} ${r.mcap?(r.fdv?'FDV ':'Mcap ')+fm(r.mcap):'Liq '+fm(r.liq)}</small></div></div>`;
  function srcHTML(k){
    const rows=[[`${CH[k].n} RPC`,'rpc:'+k,RPC[k].replace('https://','')],['GeckoTerminal','gecko','Public DEX pools, prices, volume and liquidity'],...(k==='ely'?[['Montra','montra','api.montramarkets.xyz: platform totals and indexer health']]:[]),...(k==='base'?[['Bankr','lp:bankr','Newest launches: api.bankr.bot/discover'],['Clanker','lp:clanker','Newest launches: Clanker factory events on base-rpc.publicnode.com']]:LP[k]?[[LP[k]+' launchpad','lp:'+k,'Newest launches: '+LPSRC[k]]]:[]),...(k==='rh'||k==='base'||XRO.has(k)?[['DexScreener','dexscreener','Prices and liquidity for new tokens that already trade on a DEX']]:[]),...(GPID[k]?[['GoPlus','goplus','Honeypot screen: token_security scan of every listed token']]:[]),...(k==='base'||k==='bnb'||k==='eth'?[['honeypot.is','honeypotis','Honeypot screen: buy and sell simulated on a fork']]:[]),...(k==='sol'||k==='rh'?[['CoinGecko','coingecko',(k==='sol'?'SOL':'ETH')+'/USD to price bonding-curve tokens in dollars']]:[])];
    return rows.map(([n,id,d])=>{const s=SRC[id];const st=!s?'<span class="lv-pill">…</span>':s.ok?`<span class="lv-pill ok"><i></i>OK</span>`:`<span class="lv-pill bad"><i></i>${esc(s.err||'failing')}</span>`;
      return `<div class="lv-srcrow"><div><b>${n}</b><small>${d}</small></div>${st}<span class="mono muted">${s&&s.at?'read '+ago(s.at).replace('ago','')+' ago':''}${s&&s.ms?' · '+s.ms+' ms':''}</span></div>`}).join('');
  }
  let chainTimer=null,lastBlk={};
  async function fillChain(k){
    const setT=(id,v)=>{const e=$('#'+id);if(e)e.innerHTML=v};
    const tickStatus=async()=>{
      if(CUR.split('/')[0]!=='chains'){clearInterval(chainTimer);return}
      if(document.hidden)return;
      try{const s=await status(k);const prev=lastBlk[k];
        setT('lvBlock',s.block.toLocaleString('en-US'));setT('lvGas',s.gas==null?'n/a':(k==='sol'?Math.round(s.gas).toLocaleString('en-US'):s.gas<.01?s.gas.toPrecision(2):s.gas.toFixed(3))+` <small>${s.gasU}</small>`);
        if(prev&&s.block>prev.b){const bt=(Date.now()-prev.t)/1e3/(s.block-prev.b);setT('lvBt',bt.toFixed(2)+' <small>s</small>')}
        if(!prev||s.block!==prev.b)lastBlk[k]={b:s.block,t:Date.now()};
        const o=$('#lvOnline');if(o){o.className='lv-pill ok';o.innerHTML='<i></i>Online'}
        setT('lvUpd','Updated '+time(Date.now())+' · refreshes every 6 s');
      }catch(e){const o=$('#lvOnline');if(o){o.className='lv-pill bad';o.innerHTML='<i></i>Unreachable'}setT('lvUpd',`Could not reach the ${CH[k].n} RPC from this page (${esc(e.message||'blocked')}). Nothing is shown rather than a guess.`)}
      if(k==='ely')try{const h=await health();setT('lvLag',h.lag)}catch(e){}
      setT('lvSrc',srcHTML(k));
    };
    clearInterval(chainTimer);tickStatus();chainTimer=setInterval(tickStatus,6000);
    if(k==='ely')stats().then(s=>{const v=(x,f)=>f?fm(x):Math.round(x).toLocaleString('en-US');
      const all=[[s.tokensLaunched],[s.holders],[s.swaps],[s.volumeUsd,1],[s.feesUsd,1]],d=[[s.launched24h],[s.swaps24h],[s.volume24hUsd,1],[s.fees24hUsd,1]];
      $$('#lvMonAll b').forEach((b,i)=>b.textContent=v(...all[i]));$$('#lvMon24 b').forEach((b,i)=>b.textContent=v(...d[i]));
      const p=$('#lvMonPill');if(p){p.className='lv-pill ok';p.innerHTML='<i></i>Live'}}).catch(()=>{const p=$('#lvMonPill');if(p){p.className='lv-pill bad';p.innerHTML='<i></i>Unreachable'}});
    geckoPart(k,0);
  }
  async function geckoPart(k,attempt){
    const setT=(id,v)=>{const e=$('#'+id);if(e)e.innerHTML=v};
    const here=()=>CUR.split('/')[0]==='chains'&&LIVE.chainKey(CUR.split('/')[1])===k;
    let failed=false;
    try{
      const top=await pools(k,'pools',1);const liq=top.filter(r=>(r.liq||0)>=10000),thin=top.filter(r=>(r.liq||0)<10000);
      const bySym={};[...liq.sort((a,b)=>(b.mcap||0)-(a.mcap||0)),...thin].forEach(r=>{if(!bySym[r.sym])bySym[r.sym]=r});
      setT('lvTop',Object.values(bySym).slice(0,8).map(catRow).join('')||'<p class="muted">No pools returned.</p>');
    }catch(e){failed=true;setT('lvTop',`<p class="muted">GeckoTerminal is busy or unreachable${attempt<3?': retrying…':'.'}</p>`)}
    try{const nw=LP[k]?await newest(k):await pools(k,'new_pools',1);setT('lvNew',nw.length?nw.slice(0,8).map(catRow).join(''):k==='sol'?pumpWait():'<p class="muted">No launches returned.</p>')}catch(e){failed=true;setT('lvNew',`<p class="muted">${LP[k]||'GeckoTerminal'} is busy or unreachable${attempt<3?': retrying…':'.'}</p>`)}
    if(!(await fillBoard(k)))failed=true;setT('lvSrc',srcHTML(k));
    if(failed&&attempt<3)setTimeout(()=>{if(here())geckoPart(k,attempt+1)},12000*(attempt+1));
  }
  const CF={};
  document.addEventListener('click',e=>{const b=e.target.closest('#lvLp button');if(!b)return;const k=chainKey(CUR.split('/')[1]);if(!k)return;CF[k]=b.dataset.lp;fillBoard(k)});
  async function fillBoard(k){
    const el=$('#lvBoard');if(!el)return;
    try{await loadBoard(k,state.sort);const keep=[state.tchain,state.filter,state.q];state.tchain=k;const fs=filters(k,state.sort)||[];if(!fs.some(f=>f[0]===(CF[k]||'all')))CF[k]='all';state.filter=CF[k]||'all';
      const lp=$('#lvLp');if(lp)lp.innerHTML=fs.map(([f,l,n])=>`<button data-lp="${esc(f)}" class="${(CF[k]||'all')===f?'on':''}">${esc(l)} <span class="n">${n}</span></button>`).join('');state.q='';el.innerHTML=tradeBody();[state.tchain,state.filter,state.q]=keep;markLive(null,srcName(k,state.sort));return true}
    catch(e){el.innerHTML=`<div class="panel empty"><span class="ib">${I('alert')}</span><b>Live market data is busy</b><p>GeckoTerminal did not answer (it allows about 30 requests a minute). Retrying shortly; nothing is shown rather than a guess.</p></div>`;$$('[data-livelbl]').forEach(x=>x.textContent='RETRYING…');return false}
  }

  /* ---------- token radar ---------- */
  const RCH=[['ely','Elysium'],['rh','Robinhood Chain'],['base','Base'],['sol','Solana'],['hyp','HyperEVM'],['bnb','BNB Chain'],['eth','Ethereum'],['arb','Arbitrum'],['poly','Polygon'],['avax','Avalanche'],['op','Optimism']];
  const R={chain:'ely',age:'7d',liq:'0',sort:'newest',fnew:false,fgrad:false};
  // heuristic risk from on-chain facts the page already has; not a safety verdict
  function riskOf(r,c){let s=0;const why=[];const v=r.sec&&r.sec.v;
    if(v==='na'){s+=25;why.push('no honeypot scanner on this chain')}else if(v!=='ok'){s+=20;why.push('honeypot scan pending')}
    const tx=r.sec&&r.sec.tax;if(tx>=10){s+=20;why.push('sell tax '+Math.round(tx)+'%')}else if(tx>=5){s+=10;why.push('sell tax '+Math.round(tx)+'%')}
    if(r.liq==null){s+=20;why.push('no pool liquidity yet')}else if(r.liq<1000){s+=30;why.push('liquidity under $1k')}else if(r.liq<10000){s+=15;why.push('liquidity under $10k')}
    if(r.created&&Date.now()-r.created<36e5){s+=15;why.push('under 1 hour old')}
    const n=c&&c[String(r.sym).toUpperCase()];if(n>1){s+=15;why.push('symbol shared by '+n+' tokens')}
    if(r.curve&&(r.prog==null||r.prog<100)){s+=5;why.push('still on the bonding curve')}
    s=Math.min(100,s);return {s,why,l:s>=60?'High':s>=35?'Medium':'Low'}}
  const grad=r=>r.curve&&r.prog!=null&&r.prog>=70&&r.prog<100;
  function pageRadar(){
    const sel=(id,label,opts,v)=>`<label class="lv-sel"><span>${label}</span><select data-r="${id}">${opts.map(([k,l])=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`).join('')}</select></label>`;
    return `<div class="page">${head('Markets','radar','Token Radar','Tokens created in the last 7 days on Elysium, Robinhood Chain, Base, Solana, HyperEVM, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism, straight from each chain’s launchpad (Montra, Pons, Bankr, pump.fun) or its newest GeckoTerminal pools, with their liquidity, volume and traders. Risk scores come from real on-chain checks where the app can run them. Research only: nothing here signs.')}
     <div class="eyebrow" style="margin-top:18px">Chains</div><div class="filters" id="rChains" style="margin-top:8px">${RCH.map(([k,l])=>`<button data-rc="${k}" class="${R.chain===k?'on':''}" style="display:inline-flex;align-items:center;gap:7px">${ci(k,16)}${l}</button>`).join('')}</div>
     <div class="lv-sels">${sel('age','Age',[['1h','Last hour'],['24h','Last 24 hours'],['7d','Last 7 days']],R.age)}${sel('liq','Min liquidity',[['0','Any'],['1000','$1k+'],['10000','$10k+'],['50000','$50k+']],R.liq)}${sel('sort','Sort',[['newest','Newest'],['liq','Liquidity'],['vol','Volume 24h'],['mcap','Market cap'],['risk','Risk (highest first)']],R.sort)}</div>
     <div class="eyebrow" style="margin-top:12px">Flags</div><div class="filters" id="rFlags" style="margin-top:8px"><button data-rf="fnew" class="${R.fnew?'on':''}">New</button><button data-rf="fgrad" class="${R.fgrad?'on':''}">Graduating</button></div>
     <p class="rank">Market facts are public. Risk is a heuristic from on-chain facts (honeypot scan, liquidity, age, shared symbol), not a guarantee. <a href="#" data-signin>Sign in</a> to save scores. <span class="sample" data-livelbl>LOADING…</span></p>
     <p class="fine" id="rHp" style="margin-top:6px"></p>
     <div class="note" id="rShared" style="display:none">${I('alert')}<span></span></div>
     <div id="rBody" style="margin-top:14px"><div class="lv-skel"></div><div class="lv-skel"></div><div class="lv-skel"></div></div></div>`;
  }
  async function fillRadar(){
    const el=$('#rBody');if(!el)return;
    try{
      const lp=LP[R.chain];let raw=lp?await newest(R.chain):await pools(R.chain,'new_pools',1);let srcL=lp||'GeckoTerminal';
      // pump.fun only streams launches from the moment the page connects: fill the gap with the newest Solana pools
      if(R.chain==='sol'&&raw.length<8){try{const g=await pools('sol','new_pools',1);const have=new Set(raw.map(r=>r.addr));const add=g.filter(r=>r.addr&&!have.has(r.addr));if(add.length){raw=raw.concat(add);srcL='pump.fun + GeckoTerminal'}}catch(e){}}
      const maxAge={'1h':36e5,'24h':864e5,'7d':6048e5}[R.age];
      const c=symCounts(raw);raw.forEach(r=>r.risk=riskOf(r,c));
      let L=raw.filter(r=>!r.created||Date.now()-r.created<=maxAge).filter(r=>(r.liq||0)>=+R.liq).filter(r=>!R.fnew||(r.created&&Date.now()-r.created<864e5)).filter(r=>!R.fgrad||grad(r));
      const key={newest:r=>r.created||0,liq:r=>r.liq||0,vol:r=>r.vol||0,mcap:r=>r.mcap||0,risk:r=>r.risk.s}[R.sort];L.sort((a,b)=>key(b)-key(a));
      const shared=Object.entries(c).filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,5);
      const sh=$('#rShared');if(sh){sh.style.display=shared.length?'':'none';sh.querySelector('span').innerHTML=`<b>Several tokens share a symbol: ${shared.map(([s,n])=>`${esc(s)} (${n} tokens)`).join(', ')}</b><br>Anyone can launch a token with any name or symbol. Only the contract address identifies a token: compare addresses before you trade.`}
      if(!L.length){el.innerHTML=`<div class="panel empty"><span class="ib">${I('radar')}</span><b>No tokens match</b><p>${R.chain==='sol'&&!raw.length?'Listening to pump.fun: new tokens appear here the second they are created.':R.fgrad?'No launch is between 70% and 99% of its bonding curve right now. Launches show up here as they get close to graduating.':'Loosen the age or liquidity filter.'}</p></div>`;markLive(null,srcL);return}
      const risk=r=>`<span class="lv-rk ${r.risk.l}" title="${esc(r.risk.why.join(', ')||'no red flags found')}">${r.risk.s} · ${r.risk.l}</span><small class="muted">${esc(r.risk.why.slice(0,2).join(', ')||'no red flags found')}</small>`;
      el.innerHTML=`<div class="tbl-wrap ttable" style="margin-top:0"><table><thead><tr><th>TOKEN</th><th class="num">CREATED</th><th class="num">LIQUIDITY</th><th class="num">VOL 24H</th><th class="num">${raw.some(r=>r.holders!=null)?'HOLDERS':'TRADERS 24H'}</th><th class="num">MCAP</th><th class="num">RISK</th></tr></thead><tbody>
        ${L.map(r=>`<tr data-tok="${esc(r.addr)}" data-tch="${R.chain}"><td><div class="tok">${avatar(r.sym,r.img)}<div><b>$${esc(r.sym)}</b><span class="nm">${esc(r.name)}</span><div class="addr">${ci(R.chain,14)} ${short(r.addr)} ${tags(flags(r,c))}</div></div></div></td><td class="num">${ago(r.created)||'n/a'}</td><td class="num">${r.liq==null?'n/a':fm(r.liq)}</td><td class="num">${r.vol==null?'n/a':fm(r.vol)}</td><td class="num">${(r.holders!=null?r.holders:r.traders)==null?'n/a':(r.holders!=null?r.holders:r.traders).toLocaleString()}</td><td class="num">${r.mcap?fm(r.mcap):'n/a'}</td><td class="num lv-risk">${risk(r)}</td></tr>`).join('')}</tbody></table></div>
        <div class="tcards">${L.map(r=>`<div class="tcard" data-tok="${esc(r.addr)}" data-tch="${R.chain}"><div class="top"><div class="tok">${avatar(r.sym,r.img)}<div><b>$${esc(r.sym)}</b><div class="muted" style="font-size:12px">${esc(r.name)}</div></div></div><div class="price">${fp(r.price)}<small>${pc(r.ch24)||'n/a'}</small></div></div>
          <div class="stats"><div><span>LIQUIDITY</span><b>${fm(r.liq)}</b></div><div><span>VOLUME 24H</span><b>${fm(r.vol)}</b></div><div><span>MCAP</span><b>${r.mcap?fm(r.mcap):'n/a'}</b></div></div>
          <div class="meta">${short(r.addr)} · ${ago(r.created)} ${tags(flags(r,c))}</div><div style="margin-top:10px" class="lv-risk">${risk(r)}</div></div>`).join('')}</div>`;
      markLive(null,srcL);fillRadar.n=0;
      const hp=$('#rHp');if(hp){const st=raw.reduce((o,r)=>{const v=r.sec&&r.sec.v||'pend';o[v]=(o[v]||0)+1;return o},{});const hid=HIDS[R.chain]?HIDS[R.chain].size:0;
        hp.innerHTML=GPID[R.chain]||SIMCH[R.chain]||R.chain==='sol'?`<b>Honeypot screen:</b> ${hid} honeypot${hid===1?'':'s'} hidden · ${st.ok||0} passed · ${st.pend||0} still scanning. ${R.chain==='sol'?'Checked on the Solana mint account.':SIMCH[R.chain]?'Montra template check, then a holder→pool transfer simulated on the chain RPC, with the sell tax measured.':R.chain==='base'||R.chain==='bnb'||R.chain==='eth'?'Checked with GoPlus and honeypot.is simulations.':'Checked with GoPlus.'}`:`<b>Honeypot screen:</b> no scanner covers ${CH[R.chain]?CH[R.chain].n:'HyperEVM'} yet, so these tokens are unscanned (tag HP n/a). Unknown is not safe.`}
    }catch(e){el.innerHTML=`<div class="panel empty"><span class="ib">${I('alert')}</span><b>Live market data is busy</b><p>${LP[R.chain]||'GeckoTerminal'} did not answer (it allows about 30 requests a minute). Retrying shortly; nothing is shown rather than a guess.</p></div>`;$$('[data-livelbl]').forEach(x=>x.textContent='RETRYING…');
      if((fillRadar.n=(fillRadar.n||0)+1)<4)setTimeout(()=>{if(CUR==='radar')fillRadar()},12000*fillRadar.n)}
  }
  document.addEventListener('click',e=>{
    const rc=e.target.closest('[data-rc]');if(rc){R.chain=rc.dataset.rc;$$('#rChains button').forEach(b=>b.classList.toggle('on',b===rc));$('#rBody').innerHTML='<div class="lv-skel"></div><div class="lv-skel"></div>';fillRadar();return}
    const ls=e.target.closest('#lvSort button');if(ls){state.sort=ls.dataset.k;$$('#lvSort button').forEach(b=>b.classList.toggle('on',b===ls));const r=SORTS.find(s=>s[0]===state.sort);const rk=ls.closest('.lv-board').querySelector('.rank');if(rk&&r)rk.firstChild.textContent=r[3]+' ';$('#lvBoard').innerHTML='<div class="lv-skel"></div><div class="lv-skel"></div>';fillBoard(CUR.split('/')[1]&&(ALIAS[CUR.split('/')[1]]||CUR.split('/')[1]));}
  });
  document.addEventListener('click',e=>{const f=e.target.closest('[data-rf]');if(f){R[f.dataset.rf]=!R[f.dataset.rf];f.classList.toggle('on',R[f.dataset.rf]);fillRadar()}});
  document.addEventListener('change',e=>{const s=e.target.closest('[data-r]');if(s){R[s.dataset.r]=s.value;fillRadar()}});

  /* ---------- trade page: swap sample rows for live pools ---------- */
  let tradeKey='';
  async function fillTrade(){
    if(state.wallet!=='trade')return;const k=state.tchain,s=state.sort,key=k+':'+s;
    if(LIVEROWS[key]&&Date.now()-LIVEROWS[key].at<(s==='new'&&LP[k]?20000:90000)){markLive(null,srcName(k,s));const n=$('#provNote');if(n)n.style.display='none';return}
    if(tradeKey===key)return;tradeKey=key;
    try{await loadBoard(k,s);tradeKey='';if(CUR.split('/')[0]==='trade'||(CUR==='wallet'&&state.wallet==='trade'))rerender()}catch(e){tradeKey='';$$('[data-livelbl]').forEach(x=>x.textContent='LIVE SOURCE UNREACHABLE · RETRYING');const tb=$('#tbody');if(tb&&!LIVE.rows(state.tchain,state.sort))tb.innerHTML=`<div class="panel empty"><span class="ib">${I('alert')}</span><b>Live market data is busy</b><p>The market sources did not answer. Retrying shortly; nothing is shown rather than a guess.</p></div>`;setTimeout(()=>{if(CUR.split('/')[0]==='trade'||(CUR==='wallet'&&state.wallet==='trade'))rerender()},15000)}
  }

  /* ---------- top bar block ticker (Elysium RPC + Montra indexer lag) ---------- */
  function ticker(){
    // only real values: the block comes from the Elysium RPC, the lag from the Montra indexer. No guesses in between.
    let blk=null,fails=0,tt=0;
    const later=ms=>{clearTimeout(tt);tt=setTimeout(pull,ms)};
    const paint=()=>{const s=blk==null?'—':blk.toLocaleString('en-US');const b=$('#blockNo');if(b)b.textContent=blk!=null?'#'+s:fails>2?'RPC unreachable':'—';$$('[data-block]').forEach(e=>e.textContent=s)};
    const pull=async()=>{if(document.hidden)return later(30000);   // no polling from a background tab
      try{const b=await rpc('ely','eth_blockNumber',[],1500);blk=parseInt(b,16);fails=0;paint();
        const h=await health().catch(()=>null);const l=$('#lag');if(l)l.textContent=h&&h.lag!=null?h.lag:'—'}
      catch(e){fails++;if(fails>2){blk=null;paint();const l=$('#lag');if(l)l.textContent='—'}}
      // every 5 s; while the RPC fails or rate-limits, back off to 10, 20, 40 and at most 60 s
      later(fails?Math.min(60000,5000*2**fails):5000)};
    paint();pull();document.addEventListener('visibilitychange',()=>{if(!document.hidden)later(300)});
  }

  function after(base,arg){
    if(base!=='token')stopToken();else{fillToken();return}
    if(base==='chains'&&arg)fillChain(ALIAS[arg]||arg);
    else if(base==='chains')fillChains();
    else if(base==='radar'){fillRadar();if(typeof pumpStart==='function')pumpStart()}
    else if(base==='trade'||(base==='wallet'&&state.wallet==='trade'))fillTrade();
  }
  const chainKey=a=>{a=ALIAS[a]||a;return META[a]?a:null};
  setTimeout(pumpStart,1500);
  return {after,rows,filters,pageChain,pageRadar,ticker,chainKey,avatar,check:runCheck,pageToken,
    x:{XRO,META,j,rpc,status,pools,newest,stats,health,catRow,flags,symCounts,short,ago,time,SRC,LP,GT,GTA,MON,RPC,secOf,want,screen,markLive,R,fillRadar,loadBoard,LIVEROWS,HIDS}};
})();
ROUTES.chains=a=>LIVE.chainKey(a)?LIVE.pageChain(LIVE.chainKey(a)):pageChains();
ROUTES.radar=LIVE.pageRadar;
ROUTES.token=LIVE.pageToken;TITLES.token=['MARKETS','Token'];
/* LIVE:END */
