/* PARITY:START */
/* Layout of the current reference app: Home / Terminal / Markets / Agents / Wallet / Developers / Account,
   a Home page with a self-ticking checklist and live market movers, a Markets page with live token search,
   a Developers hub and an All-chains overview with per-chain cards. Every number is read live. */
const PARITY=(()=>{
  const X=LIVE.x;
  const st={get:k=>{try{return localStorage.getItem('wren.'+k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem('wren.'+k,v)}catch(e){}}};
  const signedIn=()=>!!(st.get('session')||(st.get('pv')&&st.get('addr')));

  /* ---------- navigation ---------- */
  NAV.length=0;
  NAV.push({g:'',items:[['overview','Home','grid'],['terminal','Terminal','msg'],['markets','Markets','bars'],['agents','Agents','bot'],['wallet','Wallet','wallet'],['developers','Developers','code'],['profile','Account','user']]});
  const SECT={watchlist:'markets',chains:'markets',radar:'markets',check:'markets',token:'markets',trade:'wallet',connect:'developers',apimarket:'developers',skills:'developers',memory:'developers',vault:'developers',billing:'profile',stake:'profile',settings:'profile'};
  Object.assign(TITLES,{overview:['HOME','Home'],markets:['MARKETS','Markets'],developers:['DEVELOPERS','Developers'],terminal:['TERMINAL','Terminal'],agents:['AGENTS','Agents'],wallet:['WALLET','Wallet'],trade:['WALLET','Trading'],
    memory:['DEVELOPERS','Memory'],vault:['DEVELOPERS','Vault'],apimarket:['DEVELOPERS','API'],skills:['DEVELOPERS','MCP tools'],connect:['DEVELOPERS','Connect MCP']});
  navItem=function(r,label,ic,sub,cur){
    const b=cur.split('/')[0];const active=cur===r||b===r||SECT[b]===r;
    return `<a class="nav-item ${active?'active':''}" href="#/${r}">${I(ic)}<span>${label}</span>${sub?I('chevr','margin-left:auto;width:14px;height:14px'):''}</a>`;
  };
  renderSidebar=function(cur){
    $('#sidebar').innerHTML=`<div class="sb-head"><span class="logo">${LOGO}</span><b>${N}</b><span class="beta">BETA</span></div>
    <a class="newchat" href="#/terminal" data-newchat>${I('plus')}New chat</a>
    <div class="sb-scroll"><div class="sb-group"><div class="sb-items">${NAV[0].items.map(i=>navItem(i[0],i[1],i[2],0,cur)).join('')}
      <a class="nav-item" href="${CFG.docs}">${I('book')}<span>Docs</span>${I('ext','margin-left:auto;width:14px')}</a></div></div>
      <a class="pa-blk" href="#/chains/ely">${ci('ely',14)}<span class="mono" data-block>—</span><small>Elysium block</small></a></div>
    <div class="sb-foot"><button class="nav-item" style="width:100%" data-home>${I('arrow','transform:rotate(180deg)')}Back to home</button><div class="conn">Connected</div><div class="sb-legal"><a href="privacy.html">Privacy</a><span>·</span><a href="terms.html">Terms</a></div></div>`;
  };
  renderBnav=function(cur){
    const b=cur.split('/')[0],sec=SECT[b]||b;
    const items=[['overview','Home','grid'],['terminal','Terminal','msg'],['markets','Markets','bars'],['wallet','Wallet','wallet']];
    $('#bnav').innerHTML=items.map(([r,l,ic])=>`<a href="#/${r}" class="${sec===r?'on':''}"><span class="ic">${I(ic)}</span>${l}</a>`).join('')
     +`<button id="moreBtn" class="${!items.some(i=>i[0]===sec)?'on':''}"><span class="ic">${I('menu')}</span>More</button>`;
    $('#moreBtn').onclick=()=>openSheet(cur);
  };
  // the mobile "More" sheet keeps the deeper pages one tap away
  NAV.push({g:'PAGES',items:[['watchlist','Watchlist','star'],['chains','All chains','layers'],['radar','Token Radar','radar'],['check','Checks','shield'],['connect','Connect MCP','plug'],['memory','Memory','brain'],['vault','Vault','vault'],['billing','Billing','card'],['stake','Stake','coins'],['settings','Settings','settings']],sheetOnly:1});

  /* ---------- Home ---------- */
  const card3=[['msg','Ask the Terminal','Research, trade or build in plain language','#/terminal'],['bars','Browse markets','Find a token, check its risk, then trade it','#/markets'],['plug','Connect your AI tools',`Use ${N} from Claude or Cursor`,'#/connect']];
  function steps(){
    const si=signedIn();
    return [[si,'Sign in with your wallet','Free. On wrenagent.app it creates your app wallet and saves your agents, memory and vault.',si?'':'<button class="btn light sm" data-signin>Sign in</button>'],
      [!!st.get('chainPicked'),'Pick a chain','Choose where you work. The selector in the top bar filters the whole app.','<a class="btn ghost sm" href="#/chains">Choose a chain</a>'],
      [!!st.get('sawMarket'),'Look at a market','Search a token, open its page or scan new launches.','<a class="btn ghost sm" href="#/markets">Open Markets</a>'],
      [si&&!!st.get('agent'),'Spawn an agent',si?'Ask Terminal to spawn one: it keeps its own goal and notes.':'Sign in first.',si?'<a class="btn ghost sm" href="#/terminal">Open Terminal</a>':''],
      [si&&!!st.get('mcp'),'Connect your AI tools',si?`Install the ${N} MCP and sign it in with an API key.`:'Sign in first.',si?'<a class="btn ghost sm" href="#/connect">Connect</a>':'']];
  }
  const MOV=[['radar','Token Radar'],['stocks','Stocks'],['crypto','Crypto'],['sol','Solana']];let mov='radar';
  function pageHome(){
    const S=steps(),done=S.filter(s=>s[0]).length;
    return `<div class="page pa-home">${head('Home','grid',`Welcome to ${N}`,'Markets, agents and a wallet in one place. Start with any of these.')}
     <div class="pa-acts">${card3.map(([ic,t,d,h])=>`<a class="card pa-act" href="${h}"><span class="ib">${I(ic)}</span><div><b>${t}</b><span>${d}</span></div>${I('arrow','margin-left:auto;width:16px;opacity:.6')}</a>`).join('')}</div>
     <div class="pa-two">
      <div class="card pa-gs"><div class="eyebrow">Get started</div><div class="pa-gsh"><h3>${done} of 5 done</h3><div class="pa-bar"><i style="width:${done*20}%"></i></div></div>
       <p class="muted">Five quick steps. Each one ticks itself when it is true.</p>
       ${S.map(([ok,t,d,b])=>`<div class="pa-step ${ok?'ok':''}"><span class="pa-tick">${ok?I('check'):''}</span><div><small>${ok?'Done:':'To do:'}</small><b>${t}</b><p>${d}</p></div>${ok?'':b}</div>`).join('')}</div>
      <div class="card pa-mov"><div class="eyebrow">Markets</div><h3>Market movers</h3>
       <div class="tabs sm" id="movTabs" style="margin-top:10px">${MOV.map(([k,l])=>`<button data-k="${k}" class="${mov===k?'on':''}">${l}</button>`).join('')}</div>
       <div id="movBody" class="lv-list" style="margin-top:10px"><div class="lv-skel"></div><div class="lv-skel"></div><div class="lv-skel"></div></div>
       <p class="fine" id="movSrc"></p></div>
     </div></div>`;
  }
  async function fillMovers(){
    const el=$('#movBody'),src=$('#movSrc');if(!el)return;const k=mov;
    const put=(h,s)=>{if(mov!==k||!$('#movBody'))return;$('#movBody').innerHTML=h;if(src)src.innerHTML=s};
    try{
      if(k==='radar'){
        const all=await Promise.allSettled(['ely','base','rh','sol'].map(c=>X.newest(c)));
        const L=all.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(r=>r.created).sort((a,b)=>b.created-a.created).slice(0,7);
        put(L.length?L.map(X.catRow).join(''):'<p class="muted">Waiting for the first launches…</p>',`Newest launches across Montra, Bankr, Clanker, Pons and pump.fun · honeypots hidden · <a href="#/radar">Open Token Radar</a>`);
      }else if(k==='stocks'){
        const L=await X.pools('rh','pools',1);const s=L.filter(r=>/robinhood token|stock/i.test(r.name));
        put((s.length?s:L).slice(0,7).map(X.catRow).join(''),`Tokenized stocks on Robinhood Chain by 24h volume · GeckoTerminal · <a href="#/chains/rh">Open Robinhood Chain</a>`);
      }else if(k==='crypto'){
        const d=await X.j('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,solana,hyperliquid,binancecoin,ripple,dogecoin&price_change_percentage=24h',null,60000,'coingecko');
        put(d.map(c=>`<div class="lv-row">${LIVE.avatar(c.symbol.toUpperCase(),c.image,30)}<div class="lv-nm"><b>${esc(c.symbol.toUpperCase())}</b><small>${esc(c.name)}</small></div><div class="lv-num"><b>${fp(c.current_price)}</b><small>${pc(c.price_change_percentage_24h)} Mcap ${fm(c.market_cap)}</small></div></div>`).join(''),'Majors by market cap · CoinGecko');
      }else{
        const L=await X.pools('sol','trending_pools',1);
        put(L.slice(0,7).map(X.catRow).join(''),`Trending on Solana right now · GeckoTerminal · honeypots hidden · <a href="#/chains/sol">Open Solana</a>`);
      }
    }catch(e){put(`<p class="muted">The source is busy (public rate limits). Retrying…</p>`,'');setTimeout(()=>{if(CUR==='overview'&&mov===k)fillMovers()},10000)}
  }

  /* ---------- Markets ---------- */
  const TOOLS=[['swap','Trade','Live markets on every chain, charts and honeypot checks. Trading from the app wallet is coming.','#/trade/base'],
    ['radar','Token Radar','New tokens from the last 7 days with liquidity, volume and a risk score where one can be computed.','#/radar'],
    ['layers','Chains','All eleven chains side by side: who signs, what works, live status.','#/chains'],
    ['shield','Token check','Robinhood Chain (Pons): deployer launch history and a live GoPlus scan. For any chain, paste the address in Terminal.','#/check'],
    ['eye','Wallet check','Robinhood Chain (Pons): the launches a wallet deployed and its GoPlus address flags.','#/check']];
  let lastQ='';
  function pageMarkets(){
    return `<div class="page">${head('Markets','bars','Find a token','Search by name or paste a contract address. Then check it for risk and trade it.')}
     <div class="pa-search"><span>${I('search')}</span><input id="mq" placeholder="Token name, symbol or contract address" value="${esc(lastQ)}" autocomplete="off" spellcheck="false"><button class="btn light" id="mqBtn">Search</button></div>
     <p class="fine">Name search covers Elysium (Montra) and Base, Robinhood Chain, Solana, HyperEVM, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism (DexScreener). Paste an address to open it or check it. Honeypots are left out.</p>
     <div id="mqOut"></div>
     ${typeof WLIST!=='undefined'?`<a class="card wl-entry" href="#/watchlist"><span class="ib">${I('star')}</span><span><b>Watchlist</b><small>${WLIST.count()?WLIST.count()+' token'+(WLIST.count()>1?'s':'')+' watched · live price and honeypot status':'Star tokens to follow their price and honeypot status, with alerts'}</small></span>${I('chevr','margin-left:auto;width:16px')}</a>`:''}
     <div class="eyebrow" style="margin-top:26px">Tools</div>
     <div class="pa-grid">${TOOLS.map(([ic,t,d,h])=>`<a class="card pa-tool" href="${h}"${t==='Wallet check'?' data-chkwallet':''}><span class="ib">${I(ic)}</span><b>${t}</b><p>${d}</p></a>`).join('')}</div>
     <div class="eyebrow" style="margin-top:26px">Chains</div><p class="muted" style="font-size:14px;margin-top:4px">Custodial chains: the server holds an app wallet key for you; signing is off on the hosted server today. Read-only chains: browse and check, nothing here spends.</p>
     <div class="pa-grid">${['ely','base','rh','sol','hyp','bnb','eth','arb','poly','avax','op'].map(k=>`<a class="card pa-tool" href="#/chains/${k}"><span style="display:flex;gap:8px;align-items:center">${ci(k,22)}<b>${CH[k].n}</b><span class="badge c-${CH[k].cls}" style="margin-left:auto">${CH[k].k}</span></span><p>${k==='ely'?'Browse markets. Trade on Montra.':(k==='hyp'||LIVE.x.XRO.has(k))?'Browse markets and check tokens. Read-only.':'Browse markets and check tokens. Trading from the app wallet is coming.'}</p></a>`).join('')}</div></div>`;
  }
  const DSCH={base:'base',robinhood:'rh',solana:'sol',hyperevm:'hyp',bsc:'bnb',ethereum:'eth',arbitrum:'arb',polygon:'poly',avalanche:'avax',optimism:'op'};
  const fromDs=p=>({sym:p.baseToken.symbol,name:p.baseToken.name,addr:p.chainId==='solana'?p.baseToken.address:String(p.baseToken.address).toLowerCase(),img:p.info&&p.info.imageUrl||'',price:+p.priceUsd||null,ch24:p.priceChange&&p.priceChange.h24,vol:p.volume&&p.volume.h24,liq:p.liquidity&&p.liquidity.usd,mcap:p.marketCap||p.fdv,created:p.pairCreatedAt,dex:p.dexId,ch:DSCH[p.chainId]});
  const fromMon=x=>({sym:x.symbol||'?',name:x.name||'',addr:String(x.address).toLowerCase(),img:x.imageUrl||'',price:x.priceUsd,ch24:x.change24hPct,vol:x.volume24hUsd,liq:null,mcap:x.marketCapUsd,created:x.launchedAt,dex:'Montra',holders:x.holders,ch:'ely'});
  function bestPerToken(L){const m={};L.forEach(r=>{if(!r.ch||!r.addr)return;const k=r.ch+':'+r.addr;if(!m[k]||(r.liq||0)>(m[k].liq||0))m[k]=r});return Object.values(m)}
  function resRow(r){return `<div class="lv-row" data-tok="${esc(r.addr)}" data-tch="${r.ch}">${LIVE.avatar(r.sym,r.img,30)}<div class="lv-nm"><b>$${esc(r.sym)} <span class="badge c-${CH[r.ch].cls}" style="font-size:10px;padding:1px 6px;margin-left:4px">${ci(r.ch,12)}${CH[r.ch].n}</span></b><small>${esc(r.name)} · <span class="mono">${X.short(r.addr)}</span></small><div>${tags(X.flags(r))}</div></div><div class="lv-num"><b>${fp(r.price)}</b><small>${pc(r.ch24)||''} ${r.liq!=null?'Liq '+fm(r.liq):r.mcap?'Mcap '+fm(r.mcap):''}</small></div></div>`}
  async function search(q){
    q=(q||'').trim();lastQ=q;const out=$('#mqOut');if(!out||!q)return;st.set('sawMarket','1');
    out.innerHTML='<div class="lv-skel" style="margin-top:12px"></div><div class="lv-skel"></div>';
    try{
      if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)&&!/^0x/.test(q)){go('token/sol/'+q);return}
      let L=[];
      if(/^0x[0-9a-fA-F]{40}$/.test(q)){
        const a=q.toLowerCase();
        const [ds,mon]=await Promise.allSettled([X.j('https://api.dexscreener.com/latest/dex/tokens/'+a,null,30000,'dexscreener'),X.j(X.MON+'/api/tokens/'+a,null,30000,'montra')]);
        if(ds.status==='fulfilled')L.push(...(ds.value.pairs||[]).filter(p=>DSCH[p.chainId]&&String(p.baseToken.address).toLowerCase()===a).map(fromDs));
        if(mon.status==='fulfilled'&&mon.value&&(mon.value.address||mon.value.token))L.push(fromMon(mon.value.token||mon.value));
        L=bestPerToken(L);
        if(L.length===1){go('token/'+L[0].ch+'/'+a);return}
        if(!L.length){out.innerHTML=`<div class="card" style="margin-top:14px;padding:18px"><b>No trading pair found for this address yet</b><p class="muted" style="font-size:14px">It may be brand new or still on a bonding curve. Open it on a chain to read it straight from the launchpad and the chain:</p>
          <div class="chips" style="margin-top:10px">${['base','rh','ely'].map(c=>`<a class="btn ghost sm" href="#/token/${c}/${a}">${ci(c,14)}${CH[c].n}</a>`).join('')}<a class="btn ghost sm" href="#/check">${I('shield')}Run a check</a></div></div>`;return}
      }else{
        const [ds,mon]=await Promise.allSettled([X.j('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(q),null,30000,'dexscreener'),X.j(X.MON+'/api/tokens?search='+encodeURIComponent(q)+'&limit=12',null,30000,'montra')]);
        if(q!==lastQ)return; // a newer search started while this one was loading
        if(mon.status==='fulfilled')L.push(...(mon.value.tokens||[]).map(fromMon));
        if(ds.status==='fulfilled')L.push(...(ds.value.pairs||[]).filter(p=>DSCH[p.chainId]).map(fromDs));
        L=bestPerToken(L);
      }
      const by={};L.forEach(r=>(by[r.ch]=by[r.ch]||[]).push(r));
      L=Object.entries(by).flatMap(([c,rows])=>X.screen(c,rows));
      const ql=q.toLowerCase();L.sort((a,b)=>((b.sym||'').toLowerCase()===ql)-((a.sym||'').toLowerCase()===ql)||(b.liq||b.mcap||0)-(a.liq||a.mcap||0));
      out.innerHTML=L.length?`<div class="card lv-cat" style="margin-top:14px"><div class="eyebrow">${L.length} result${L.length>1?'s':''} · live</div><div class="lv-list">${L.slice(0,25).map(resRow).join('')}</div>
        <p class="fine">Anyone can launch a token with any name or symbol. Only the contract address identifies a token: compare addresses before you trade.</p></div>`
        :`<div class="panel empty" style="margin-top:14px"><span class="ib">${I('search')}</span><b>No tokens match “${esc(q)}”</b><p>Try the symbol, or paste the contract address.</p></div>`;
    }catch(e){out.innerHTML=`<div class="note" style="margin-top:12px">${I('alert')}<span>Search sources did not answer. Try again in a moment.</span></div>`}
  }

  /* ---------- Developers ---------- */
  function pageDevelopers(){
    const C=[['plug','Connect MCP',`Use ${N} tools from Claude, Cursor or any MCP client. One command to install.`,'#/connect'],['code','API',`The ${N} server API: live status, endpoints and API keys.`,'#/apimarket'],['boxes','MCP tools','The 15 tools the MCP gives your AI client. None of them moves funds.','#/skills'],['brain','Memory','What your agents remember between sessions.','#/memory'],['vault','Vault','Saved research and files, with version history.','#/vault'],['book','Docs',`Install, configure and use ${N} from your own tools.`,CFG.docs]];
    return `<div class="page">${head('Developers','code',`Build with ${N}`,'Connect your own AI tools through the MCP, call the API and keep what your agents learn.',`<a class="btn light" href="#/connect">${I('plug')}Connect MCP</a>`)}
     <div class="pa-grid" style="margin-top:22px">${C.map(([ic,t,d,h])=>`<a class="card pa-tool" href="${h}"><span class="ib">${I(ic)}</span><b>${t}</b><p>${d}</p></a>`).join('')}</div>
     <div class="card" style="margin-top:18px;padding:18px"><div class="eyebrow">Quick start · ${CFG.pkg}@${CFG.ver}</div><h3>Install the MCP server</h3><div class="cmd"><span class="t">$ ${INSTALL}</span><button data-copy="${esc(INSTALL)}">${I('copy')}</button></div><p class="fine">Adds ${N} to Claude Desktop, Cursor and Windsurf. Full guide in the <a href="${CFG.docs}#/install">docs</a>.</p></div></div>`;
  }

  /* ---------- All chains: KPI strip + per-chain cards ---------- */
  const ACH=['ely','base','rh','sol','hyp','bnb','eth','arb','poly','avax','op'];const SEEN={},REFR={};
  const SRCS={ely:['rpc:ely','gecko','montra','lp:ely'],base:['rpc:base','gecko','lp:bankr','lp:clanker','dexscreener'],rh:['rpc:rh','gecko','lp:rh','dexscreener'],sol:['rpc:sol','gecko','lp:sol'],hyp:['rpc:hyp','gecko']};['bnb','eth','arb','poly','avax','op'].forEach(k=>SRCS[k]=['rpc:'+k,'gecko','goplus']);
  function allChains(){
    let h=pageChains();
    h=h.replace(/<p>What the app and the MCP can do on each chain[^<]*<\/p>/,`<p>Custodial on Base, Robinhood Chain and Solana (the server holds an encrypted key). Read-only on Elysium, HyperEVM, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism: market data and the honeypot screen here, no wallet and no trading. The MCP holds no wallet and is read-only on every chain.</p>`);
    const kpi=`<div class="pa-kpis card">${[['TOKENS SEEN','kTok','live, this session'],['LAST REFRESH','kRef','newest of any chain'],['PROVIDERS FAILING','kFail','kept at last good figures'],['ELYSIUM BLOCK','kBlk','read from the RPC']].map(([l,id,s])=>`<div><span>${l}</span><b id="${id}">—</b><small>${s}</small></div>`).join('')}</div>
     <div class="pa-chs">${ACH.map(k=>`<div class="card pa-ch"><div class="pa-chh">${ci(k,24)}<b>${CH[k].n}</b><span class="badge c-${CH[k].cls}">${CH[k].k}</span><span class="lv-pill" data-pst="${k}" style="margin-left:auto"><i></i>…</span></div>
       <div class="pa-chk"><div><span>${k==='sol'?'SLOT':'BLOCK'}</span><b data-pblk="${k}">—</b></div><div><span>${k==='sol'?'FEE':'GAS'}</span><b data-pgas="${k}">—</b></div></div>
       <div class="pa-chk"><div><span>SEEN</span><b data-pidx="${k}">—</b><small>tokens</small></div><div><span>REFRESHED</span><b data-pref="${k}">—</b></div><div><span>SOURCES</span><b data-psrc="${k}">—</b><small>reading ok</small></div></div>
       <div class="eyebrow" style="margin-top:12px">Top by 24h volume</div><div class="lv-list" data-ptop="${k}"><div class="lv-skel"></div></div>
       <div class="act"><a class="btn light sm" href="#/trade/${k}">Open market</a><a class="btn ghost sm" href="#/chains/${k}">Open chain page</a></div></div>`).join('')}</div>
     <div class="eyebrow" style="margin-top:26px">Capabilities</div>`;
    return h.replace('<div class="tbl-wrap">',kpi+'<div class="tbl-wrap">');
  }
  let chT=null;
  async function fillAll(){
    if(CUR!=='chains')return;const set=(sel,v)=>{const e=$(sel);if(e)e.innerHTML=v};
    const paintK=()=>{const tot=ACH.reduce((a,k)=>a+(SEEN[k]?SEEN[k].size:0),0);set('#kTok',tot.toLocaleString('en-US'));
      const r=Math.max(0,...Object.values(REFR));set('#kRef',r?X.ago(r).replace(' ago','')+' ago':'—');
      set('#kFail',String(Object.values(X.SRC).filter(s=>!s.ok).length));
      ACH.forEach(k=>{const ids=SRCS[k].filter(i=>X.SRC[i]);set(`[data-psrc="${k}"]`,ids.length?ids.filter(i=>X.SRC[i].ok).length+'/'+ids.length:'—');if(REFR[k])set(`[data-pref="${k}"]`,X.ago(REFR[k]).replace(' ago','')+' ago')})};
    ACH.forEach(async k=>{
      try{const s=await X.status(k);set(`[data-pst="${k}"]`,'<i></i>Online');const p=$(`[data-pst="${k}"]`);if(p)p.className='lv-pill ok';set(`[data-pblk="${k}"]`,s.block.toLocaleString('en-US'));
        set(`[data-pgas="${k}"]`,s.gas==null?'n/a':(k==='sol'?Math.round(s.gas).toLocaleString('en-US')+' <small>µL/CU</small>':(s.gas<.01?s.gas.toPrecision(2):s.gas.toFixed(3))+' <small>gwei</small>'));if(k==='ely')set('#kBlk',s.block.toLocaleString('en-US'))}
      catch(e){const p=$(`[data-pst="${k}"]`);if(p){p.className='lv-pill bad';p.innerHTML='<i></i>Unreachable'}}
      paintK();
    });
    let fail=0;
    for(const k of ACH){   // one GeckoTerminal call per chain, spaced out for its rate limit
      if(CUR!=='chains')return;
      try{const L=await X.pools(k,'pools',1);SEEN[k]=SEEN[k]||new Set();L.forEach(r=>SEEN[k].add(r.addr));REFR[k]=Date.now();
        if(X.LP[k])(await X.newest(k).catch(()=>[])).forEach(r=>SEEN[k].add(r.addr));
        set(`[data-pidx="${k}"]`,SEEN[k].size.toLocaleString('en-US'));
        const by={};L.filter(r=>r.vol).sort((a,b)=>b.vol-a.vol).forEach(r=>{if(!by[r.sym])by[r.sym]=r});
        set(`[data-ptop="${k}"]`,Object.values(by).slice(0,3).map(X.catRow).join('')||'<p class="muted">No pools returned.</p>');
      }catch(e){fail=1;set(`[data-ptop="${k}"]`,'<p class="muted">GeckoTerminal is busy: retrying.</p>')}
      paintK();
    }
    clearTimeout(chT);chT=setTimeout(fillAll,fail?15000:60000);
  }

  /* ---------- Terminal suggestions (reference wording) ---------- */
  if(!SUG_CHAIN.ely.includes('Top Elysium tokens by 24h volume'))SUG_CHAIN.ely.splice(1,0,'Top Elysium tokens by 24h volume');
  if(!SUG_CHAIN.base.some(s=>s[0]==='Is 0x… on Base priced and liquid?'))SUG_CHAIN.base.splice(1,0,['Is 0x… on Base priced and liquid?','READ']);

  /* ---------- routes ---------- */
  ROUTES.overview=pageHome;ROUTES.markets=pageMarkets;ROUTES.developers=pageDevelopers;
  ROUTES.chains=a=>LIVE.chainKey(a)?LIVE.pageChain(LIVE.chainKey(a)):allChains();
  function after(base,arg){
    if(['markets','chains','radar','token','trade','check'].includes(base))st.set('sawMarket','1');
    if(base==='overview')fillMovers();
    if(base==='chains'&&!arg)fillAll();else clearTimeout(chT);
    if(base==='markets'){const i=$('#mq'),b=$('#mqBtn');if(i){let tq;b.onclick=()=>{clearTimeout(tq);search(i.value)};i.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(tq);search(i.value)}};
      // results follow the typing; pasted addresses still open straight away
      i.oninput=()=>{clearTimeout(tq);const v=i.value.trim();if(v.length>=2&&v!==lastQ)tq=setTimeout(()=>search(v),450)};if(lastQ)search(lastQ)}}
  }
  document.addEventListener('click',e=>{
    const t=e.target.closest('#movTabs button');if(t){mov=t.dataset.k;$$('#movTabs button').forEach(b=>b.classList.toggle('on',b===t));$('#movBody').innerHTML='<div class="lv-skel"></div><div class="lv-skel"></div>';fillMovers();return}
    if(e.target.closest('#chainMenu button,#chainMenu a,[data-c]'))st.set('chainPicked','1');
  });
  const _la=LIVE.after;LIVE.after=(b,a)=>{_la(b,a);after(b,a)};
  return {after,search};
})();
/* PARITY:END */
