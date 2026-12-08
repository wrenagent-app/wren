  /* ---------- token page: live candle chart + live buys and sells ----------
     Montra API (Elysium) · GeckoTerminal pools, OHLCV and trades (any token with a DEX pool) ·
     Pons bonding-curve Buy/Sell events from the Robinhood Chain RPC · pump.fun trades streamed by PumpPortal. */
  const TF=[['1m',60],['5m',300],['15m',900],['1h',3600],['4h',14400],['1d',86400]];
  const GTF={'1m':['minute',1],'5m':['minute',5],'15m':['minute',15],'1h':['hour',1],'4h':['hour',4],'1d':['day',1]};
  const TXU={ely:'https://elysium.kinetiq.xyz/explorer/tx/',base:'https://basescan.org/tx/',rh:'https://robinhoodchain.blockscout.com/tx/',sol:'https://solscan.io/tx/',hyp:'https://hyperevmscan.io/tx/',bnb:'https://bscscan.com/tx/',eth:'https://etherscan.io/tx/',arb:'https://arbiscan.io/tx/',poly:'https://polygonscan.com/tx/',avax:'https://snowtrace.io/tx/',op:'https://optimistic.etherscan.io/tx/'};
  const ADU={ely:'https://elysium.kinetiq.xyz/explorer/address/',base:'https://basescan.org/address/',rh:'https://robinhoodchain.blockscout.com/address/',sol:'https://solscan.io/account/',hyp:'https://hyperevmscan.io/address/',bnb:'https://bscscan.com/address/',eth:'https://etherscan.io/address/',arb:'https://arbiscan.io/address/',poly:'https://polygonscan.com/address/',avax:'https://snowtrace.io/address/',op:'https://optimistic.etherscan.io/address/'};
  const NATIVE={ely:'HYPE',base:'ETH',rh:'ETH',sol:'SOL',hyp:'HYPE',bnb:'BNB',eth:'ETH',arb:'ETH',poly:'POL',avax:'AVAX',op:'ETH'};
  const PONS_BUY='0xec36bf571f136799e8dc0b0b8bea4b04d8bd3d43de838aab0d5fc21d4cbfc455',PONS_SELL='0x8113d738abdcb6b38357e9d53a54a7157861a09031b453651f0fe7fe151f59df';
  let TK=null,TFUSER=false;
  const okAddr=a=>/^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(a||'');
  document.addEventListener('click',e=>{const r=e.target.closest('[data-tok]');if(!r||e.target.closest('a,button,input,select,label'))return;
    const a=r.dataset.tok,c=r.dataset.tch;if(okAddr(a)&&META[c]||okAddr(a)&&c==='hyp')go('token/'+c+'/'+a)});
  const hsl=v=>{try{return 'hsl('+getComputedStyle(document.documentElement).getPropertyValue('--'+v).trim().replace(/ /g,', ').replace(/, \//,' /')+')'}catch(e){return '#888'}};

  function pageToken(){
    const [,ch,addr]=CUR.split('/');
    if(!okAddr(addr)||!(META[ch]||ch==='hyp'))return `<div class="page"><div class="panel empty"><span class="ib">${I('alert')}</span><b>Unknown token</b><p>Open a token from the Radar or a market board.</p></div></div>`;
    const c=CH[ch]||{n:'HyperEVM',cls:'hyp',s:'HyperEVM',k:''};
    return `<div class="page tk-page">
      <a class="tk-back" href="javascript:history.back()">${I('chev')}Back</a>
      <div class="tk-head" id="tkHead"><span class="av" style="width:48px;height:48px;background:hsl(var(--muted))"></span><div><h1>Loading…</h1><div class="tk-sub"><span class="badge c-${c.cls}">${ci(ch,16)}${c.n}</span><span class="mono muted">${esc(short(addr))}</span></div></div></div>
      <div class="tk-kpis" id="tkKpis">${['PRICE','5M','1H','24H','MCAP','LIQUIDITY','VOL 24H'].map(x=>`<div><span>${x}</span><b>—</b></div>`).join('')}</div>
      <div class="tk-grid">
        <div class="card tk-chart"><div class="tk-chart-top"><div class="tabs" id="tkTf">${TF.map(([t])=>`<button data-tf="${t}" class="${(TK&&TK.tf||'5m')===t?'on':''}">${t.toUpperCase()}</button>`).join('')}</div><span class="sample" id="tkLbl">CONNECTING…</span></div>
          <div class="tk-legend mono" id="tkLeg"></div><div class="tk-cv"><canvas id="tkCv"></canvas><div class="tk-cv-msg" id="tkMsg"><div class="lv-skel" style="width:100%"></div></div></div></div>
        <div class="card tk-side" id="tkSide"></div>
      </div>
      <div class="card tk-trades"><div class="tk-tr-head"><div><div class="eyebrow">Live trades</div><h3>Buys and sells</h3></div><div class="tk-press" id="tkPress"></div></div>
        <div class="tbl-wrap" style="margin-top:12px"><table class="tk-tbl"><thead><tr><th>TIME</th><th>TYPE</th><th class="num">PRICE</th><th class="num">VALUE</th><th class="num tk-hm">AMOUNT</th><th class="num">TRADER</th><th class="num tk-hm">TX</th></tr></thead><tbody id="tkRows"><tr><td colspan="7"><div class="lv-skel"></div></td></tr></tbody></table></div>
        <p class="fine" id="tkSrc"></p></div>
    </div>`;
  }

  function stopToken(){if(TK){TK.alive=false;TK.timers.forEach(clearInterval);TK.timers=[];if(TK.ro)TK.ro.disconnect();if(TK.ws){TK.ws.onclose=null;try{TK.ws.close()}catch(e){}TK.ws=null}}}
  async function fillToken(){
    const [,ch,addr]=CUR.split('/');if(!okAddr(addr))return;
    const tf=TK&&TK.tf||'5m';stopToken();
    const st=TK={ch,addr,tf,trades:[],seen:new Set(),candles:[],info:{},src:null,timers:[],alive:true,zoom:9,hover:null,side:'buy'};
    const here=()=>TK===st&&st.alive&&CUR.startsWith('token/');
    want(ch,addr,true);
    try{st.src=await resolveSrc(st)}catch(e){if(here()){st.src={kind:'none',name:'',url:'#'};st.info={sym:'',name:short(addr)};setTimeout(()=>{if(here())paintHead(st)},4000);$('#tkMsg').innerHTML=`<div class="panel empty"><span class="ib">${I('alert')}</span><b>${e.retry?'Market data did not load':'No live market for this token yet'}</b><p>${esc(e.message)}</p></div>`;$('#tkRows').innerHTML=`<tr><td colspan="7" class="muted">${e.retry?'Waiting for GeckoTerminal.':'No trades found.'}</td></tr>`;$('#tkLbl').textContent=e.retry?'RETRYING':'NO MARKET';if(e.retry)st.timers.push(setTimeout(()=>{if(!here())return;$('#tkMsg').innerHTML='<div class="lv-skel" style="width:100%"></div>';$('#tkLbl').textContent='CONNECTING…';fillToken()},20000))}return}
    if(!here())return;
    want(ch,addr,true);
    if(st.src.row){st.info=Object.assign({quote:NATIVE[ch]},st.src.row);paintHead(st);paintSide(st)}
    await refreshInfo(st).catch(()=>{if(st.src.row){st.info=Object.assign({quote:NATIVE[ch]},st.src.row);paintHead(st);paintSide(st)}});
    await Promise.all([loadCandles(st).catch(e=>{st.cErr=e.message}),loadTrades(st).catch(e=>{st.tErr=e.message})]);
    if(!here())return;
    // young tokens: few candles on 5m, so start on 1m unless the user picked a timeframe
    if(!TFUSER&&st.tf!=='1m'&&st.candles.length<15){st.tf='1m';await loadCandles(st).catch(()=>{});$$('#tkTf button').forEach(x=>x.classList.toggle('on',x.dataset.tf==='1m'))}
    if(!here())return;
    drawChart(st);paintTrades(st,true);paintSide(st);bindChart(st);
    if(st.ch==='sol'&&st.src.curve)solStream(st);
    const k=st.src.kind,fast=k==='gecko'?15000:k==='pump'?0:4000;
    if(k==='gecko'&&LOGRPC[st.ch])evmStream(st);
    if(fast)st.timers.push(setInterval(()=>{if(!here())return stopToken();pollTrades(st).catch(()=>{})},fast));
    st.timers.push(setInterval(()=>{if(!here())return stopToken();refreshInfo(st).catch(()=>{})},k==='gecko'?30000:8000));
    if(k==='gecko'||k==='montra')st.timers.push(setInterval(()=>{if(here())loadCandles(st).then(()=>drawChart(st)).catch(()=>{})},60000));
    st.timers.push(setInterval(()=>{if(here())paintTrades(st,false,true)},5000));
  }

  // where this token trades: Montra (Elysium), a GeckoTerminal pool, a Pons curve, or a pump.fun curve
  async function resolveSrc(st){
    const {ch,addr}=st;
    if(ch==='ely'){try{const t=await j(MON+'/api/tokens/'+addr,null,8000,'lp:ely');if(t&&t.address)return {kind:'montra',t,name:'Montra',url:'https://montramarkets.xyz/token/'+addr}}catch(e){}}
    let gDown=false;
    try{const d=await j(`${GTA}/networks/${GT[ch]}/tokens/${addr}/pools?include=base_token,quote_token,dex`,null,30000,'gecko');
      const inc={};(d.included||[]).forEach(x=>inc[x.id]=x);const p=(d.data||[]).find(x=>{const b=x.relationships&&x.relationships.base_token&&x.relationships.base_token.data;return b&&b.id.toLowerCase().endsWith(addr.toLowerCase())})||(d.data||[])[0];
      if(p){const r=toRow(p,inc);const dx=p.relationships.dex&&p.relationships.dex.data&&p.relationships.dex.data.id;const pt=ch==='sol'&&PUMP.find(x=>x.addr===addr);
        return {kind:'gecko',pool:p.attributes.address,row:r,curve:ch==='sol'?(pt&&pt.curve||(dx==='pump-fun'?p.attributes.address:'')):'',name:'GeckoTerminal · '+r.dex,url:`https://www.geckoterminal.com/${GT[ch]}/pools/${p.attributes.address}`,inc,flip:!(p.relationships.base_token.data.id.toLowerCase().endsWith(addr.toLowerCase()))}}}
    catch(e){gDown=e instanceof TypeError||e.name==='AbortError'||e.message==='HTTP 429'||/^HTTP 5/.test(e.message)}
    if(ch==='rh'){let c=CURVES[addr.toLowerCase()];if(!c){const L=(await ponsLogs([PONS_T,pad(addr)]))[0];if(L)c=CURVES[addr.toLowerCase()]={curve:L.curve,block:L.block}}
      if(c)return {kind:'pons',curve:c.curve,block:c.block,name:'Pons bonding curve',url:'https://ponsfamily.com'}}
    if(ch==='sol'){const t=PUMP.find(x=>x.addr===addr);if(t&&t.curve)return {kind:'pump',curve:t.curve,name:'pump.fun (Solana RPC stream)',url:'https://pump.fun/coin/'+addr}}
    // GeckoTerminal rate-limits each browser and its 429 carries no CORS header: say so and try again, rather than report no market
    if(gDown){const e=new Error('GeckoTerminal did not answer. It limits how often one browser can ask, so this page tries again in 20 seconds.');e.retry=true;throw e}
    throw new Error('Neither a launchpad nor GeckoTerminal has a pool for it. Brand-new tokens can take a few minutes to be indexed.');
  }

  async function refreshInfo(st){
    const {ch,addr}=st,s=st.src;let i={};
    if(s.kind==='montra'){const t=await j(MON+'/api/tokens/'+addr,null,6000,'lp:ely');s.t=t;const g=t.graduation||{};
      i={sym:t.symbol,name:t.name,img:ipfs(t.imageUrl),price:t.priceUsd,ch24:t.change24hPct,mcap:t.marketCapUsd,vol:t.volume24hUsd,liq:null,holders:t.holders,prog:g.stage!=='graduated'&&g.progressBps!=null?g.progressBps/100:null,
        quote:t.quote&&t.quote.symbol||'HYPE',qUsd:t.quote&&t.quote.usd,qDec:t.quote&&t.quote.decimals||18};}
    else if(s.kind==='gecko'){const d=await j(`${GTA}/networks/${GT[ch]}/pools/${s.pool}?include=base_token,quote_token,dex`,null,25000,'gecko');
      const inc={};(d.included||[]).forEach(x=>inc[x.id]=x);const r=toRow(d.data,inc);const a=d.data.attributes||{},pcx=a.price_change_percentage||{};
      const q=(inc[d.data.relationships.quote_token&&d.data.relationships.quote_token.data.id]||{}).attributes||{};
      i={sym:r.sym,name:r.name,img:r.img,price:r.price,ch5:pcx.m5!=null?+pcx.m5:null,ch1:r.ch1,ch24:r.ch24,mcap:r.mcap,fdv:r.fdv,vol:r.vol,liq:r.liq,dex:r.dex,quote:q.symbol||NATIVE[ch],qUsd:a.quote_token_price_usd?+a.quote_token_price_usd:null,tx:r.tx}}
    else if(s.kind==='pons'){const [nm,{eth}]=await Promise.all([names(RPC.rh,[addr]),px()]);const c=(await curves([s.curve]))[0];const price=c&&eth?c.pEth*eth:null;
      i={sym:nm(addr)[1],name:nm(addr)[0],img:'',price,mcap:price?price*1e9:null,liq:c&&c.raised!=null&&eth?c.raised*eth:null,prog:c&&c.prog,quote:'ETH',qUsd:eth}}
    else{const {sol}=await px();const t=PUMP.find(x=>x.addr===addr);const last=st.trades[0];
      const mc=t&&t.mcSol&&sol?t.mcSol*sol:last?last.price*1e9:null;
      i={sym:t?t.sym:'?',name:t?t.name:'',img:t?ipfs(pumpMeta[t.uri]||''):'',price:mc?mc/1e9:null,mcap:mc,liq:t&&t.vSol&&sol?(t.vSol-30)*sol:null,prog:t&&t.vSol?Math.max(0,Math.min(100,(t.vSol-30)/85*100)):null,quote:'SOL',qUsd:sol,
        ch24:t&&t.mc0&&t.mcSol?(t.mcSol/t.mc0-1)*100:null,vol:t&&sol?(t.vol||0)*sol:null}}
    // changes the provider does not give, computed from the trades we hold
    const at=ms=>{const o=st.trades.filter(x=>Date.now()-x.t>=ms)[0];return o&&i.price?(i.price/o.price-1)*100:null};
    if(i.ch5==null&&st.trades.length)i.ch5=at(3e5);if(i.ch1==null&&st.trades.length)i.ch1=at(36e5);
    const prev=st.info.price;st.info=i;paintHead(st,prev);paintSide(st);
  }
  function paintHead(st,prev){
    const i=st.info,s=st.src,c=CH[st.ch]||{n:'HyperEVM',cls:'hyp'};const h=$('#tkHead');if(!h||!i||!s)return;   // the honeypot screen can repaint before the market source is known
    h.innerHTML=`${avatar(i.sym,i.img,48)}<div style="min-width:0"><h1>$${esc(i.sym||'?')} <small>${esc(i.name||'')}</small></h1>
      <div class="tk-sub"><span class="badge c-${c.cls}">${ci(st.ch,16)}${c.n}</span><button class="tk-addr mono" data-copy="${esc(st.addr)}">${esc(short(st.addr))} ${I('copy')}</button>${i.prog!=null?`<span class="tk-prog" title="Bonding curve progress"><i style="width:${Math.max(2,i.prog)}%"></i><em>Curve ${i.prog<10?i.prog.toFixed(1):Math.round(i.prog)}%</em></span>`:''}</div></div>
      <div class="tk-links">${typeof WLIST!=='undefined'?WLIST.btn(st.ch,st.addr,i):''}<a class="btn light" href="${s.url}" target="_blank" rel="noopener">${I('ext')}${esc(s.kind==='gecko'?'GeckoTerminal':s.name.split(' ')[0])}</a><a class="btn ghost" href="${ADU[st.ch]+st.addr}" target="_blank" rel="noopener">${I('ext')}Explorer</a></div>`;
    const sv=secOf(st.ch,st.addr);let ban=$('#tkHp');if(!ban){ban=document.createElement('div');ban.id='tkHp';h.after(ban)}
    ban.innerHTML=sv&&sv.v==='hp'?`<div class="note tk-hp">${I('alert')}<span><b>Honeypot detected.</b> ${esc(sv.why)}. Source: ${esc(sv.src)}. This token is hidden from every live list and cannot be bought here.</span></div>`:'';
    const k=$('#tkKpis');if(k){const v=[[fp(i.price),'tk-price'+(prev&&i.price&&prev!==i.price?(i.price>prev?' fl-up':' fl-dn'):'')],[pc(i.ch5)||'n/a'],[pc(i.ch1)||'n/a'],[pc(i.ch24)||'n/a'],[(i.fdv?'<small>FDV</small> ':'')+fm(i.mcap)],[i.liq==null?'n/a':fm(i.liq)],[i.vol==null?'n/a':fm(i.vol)]];
      $$('#tkKpis b').forEach((b,n)=>{b.innerHTML=v[n][0];b.className=v[n][1]||''})}
    document.title=`$${i.sym||'?'} ${fp(i.price)} — ${N}`;
  }

  // ---- trades ----
  const norm={
    montra:(x,st)=>{const q=Number(x.quoteAmount)/10**(st.info.qDec||18),u=st.info.qUsd||0;return {id:'m'+x.id,t:x.t,buy:!!x.isBuy,price:+x.price*u,usd:q*u,amt:Number(x.tokenAmount)/1e18,who:x.sender,tx:x.txHash}},
    gecko:(x,st)=>{const a=x.attributes,mine=a.from_token_address&&a.from_token_address.toLowerCase()===st.addr.toLowerCase();const buy=!mine;
      return {id:'x'+String(a.tx_hash).toLowerCase(),t:Date.parse(a.block_timestamp),buy,price:+(buy?a.price_to_in_usd:a.price_from_in_usd),usd:+a.volume_in_usd,amt:+(buy?a.to_token_amount:a.from_token_amount),who:a.tx_from_address,tx:a.tx_hash}}
  };
  async function loadTrades(st){
    const s=st.src;let L=[];
    if(s.kind==='montra'){const d=await j(MON+`/api/tokens/${st.addr}/trades?limit=100`,null,3000,'lp:ely');L=(d.trades||[]).map(x=>norm.montra(x,st))}
    else if(s.kind==='gecko'){const d=await j(`${GTA}/networks/${GT[st.ch]}/pools/${s.pool}/trades`,null,12000,'gecko');L=(d.data||[]).map(x=>norm.gecko(x,st))}
    else if(s.kind==='pons'){L=await ponsTrades(st,true)}
    else{L=(PTR[st.addr]||[]).slice();if(s.curve)L=L.concat(await solHistory(st).catch(()=>[]))}
    addTrades(st,L,true);
    if(s.kind==='pons'||s.kind==='pump')st.candles=bucket(st.trades,st.tf);
  }
  const pollTrades=async st=>{const s=st.src;let L=[];
    if(s.kind==='montra'){const d=await j(MON+`/api/tokens/${st.addr}/trades?limit=40`,null,2500,'lp:ely');L=(d.trades||[]).map(x=>norm.montra(x,st))}
    else if(s.kind==='gecko'){const d=await j(`${GTA}/networks/${GT[st.ch]}/pools/${s.pool}/trades`,null,12000,'gecko');L=(d.data||[]).map(x=>norm.gecko(x,st))}
    else if(s.kind==='pons')L=await ponsTrades(st,false);
    addTrades(st,L,false)};
  async function ponsTrades(st,full){
    const s=st.src;const head=parseInt(await rpc('rh','eth_blockNumber',[],2000),16);const when=await rhTime(head);const {eth}=await px();
    const from=full?Math.max(s.block||0,head-9999000):(s.last||head-200)+1;if(from>head)return [];
    const logs=await call1(RPC.rh,'eth_getLogs',[{address:s.curve,fromBlock:'0x'+from.toString(16),toBlock:'0x'+head.toString(16),topics:[[PONS_BUY,PONS_SELL]]}],'rpc:rh');s.last=head;
    return logs.map(l=>{const w=words(l.data).map(x=>Number(x)/1e18),buy=l.topics[0]===PONS_BUY;const e=buy?w[0]:w[1],tk=buy?w[1]:w[0];
      return {id:'p'+l.transactionHash+l.logIndex,t:when(parseInt(l.blockNumber,16)),buy,price:tk?e/tk*(eth||0):0,usd:e*(eth||0),amt:tk,who:'0x'+l.topics[1].slice(26),tx:l.transactionHash}});
  }
  function addTrades(st,L,initial){
    const fresh=L.filter(x=>x&&x.t&&!st.seen.has(x.id)&&isFinite(x.price)&&x.price>0);if(!fresh.length){if(initial)paintTrades(st,true);return}
    fresh.forEach(x=>{st.seen.add(x.id);x.isNew=!initial});
    st.trades=st.trades.concat(fresh).sort((a,b)=>b.t-a.t).slice(0,300);
    if(!initial){fresh.slice().sort((a,b)=>a.t-b.t).forEach(x=>liveCandle(st,x));
      if(st.src.kind!=='montra'&&st.src.kind!=='gecko'||st.info){const top=st.trades[0];if(top&&top.price&&st.src.kind!=='gecko'){const prev=st.info.price;st.info.price=top.price;if(st.info.mcap&&prev)st.info.mcap*=top.price/prev;paintHead(st,prev);paintSide(st)}}
      drawChart(st);paintTrades(st,false)}
  }
  function paintTrades(st,first,timesOnly){
    const tb=$('#tkRows');if(!tb)return;
    if(timesOnly){$$('#tkRows [data-t]').forEach(e=>e.textContent=tago(+e.dataset.t));return}
    const L=st.trades.slice(0,80);
    tb.innerHTML=L.length?L.map(x=>`<tr class="${x.isNew?'tk-new ':''}${x.buy?'tk-b':'tk-s'}"><td class="mono" data-t="${x.t}">${tago(x.t)}</td><td><span class="tk-side-tag">${x.buy?'BUY':'SELL'}</span></td><td class="num">${fp(x.price)}</td><td class="num"><b>${fm(x.usd)}</b></td><td class="num tk-hm">${famt(x.amt)}</td>
      <td class="num"><a class="mono" href="${ADU[st.ch]+x.who}" target="_blank" rel="noopener">${esc(short(x.who||''))}</a></td><td class="num tk-hm"><a href="${TXU[st.ch]+x.tx}" target="_blank" rel="noopener">${I('ext')}</a></td></tr>`).join('')
      :`<tr><td colspan="7" class="muted">${st.src&&st.src.kind==='pump'?'Listening to pump.fun: trades appear here the moment they happen.':'No trades yet.'}</td></tr>`;
    st.trades.forEach(x=>x.isNew=false);
    // buy pressure over the last hour of trades we hold
    const h=st.trades.filter(x=>Date.now()-x.t<36e5),b=h.filter(x=>x.buy),sv=h.filter(x=>!x.buy);const bv=b.reduce((a,x)=>a+x.usd,0),svv=sv.reduce((a,x)=>a+x.usd,0),pct=bv+svv?bv/(bv+svv)*100:50;
    const p=$('#tkPress');if(p)p.innerHTML=`<div class="tk-pr-n"><span class="up">${b.length} buys · ${fm(bv)}</span><span class="dn">${sv.length} sells · ${fm(svv)}</span></div><div class="tk-pr-bar"><i style="width:${pct}%"></i></div><small class="muted">Last hour, from the trades loaded here</small>`;
    const lb=$('#tkLbl');if(lb){lb.textContent='LIVE · '+(st.src.kind==='gecko'?'GeckoTerminal':st.src.name.split(' (')[0])+' · '+time(Date.now());lb.classList.add('is-live')}
    const sr=$('#tkSrc');if(sr)sr.textContent=`Source: ${st.src.name}. ${st.src.curve?'Streamed from Solana RPC logs the moment trades land'+(st.src.kind==='gecko'?'; history from GeckoTerminal.':'.'):st.src.kind==='gecko'?(st.rpcLive?`Swaps read from the pool’s logs on the ${(CH[st.ch]||{n:'chain'}).n} RPC every 2.5 s; trader details and history from GeckoTerminal.`:'Polled every 15 s (GeckoTerminal allows about 30 requests a minute).'):'Polled every 4 s.'} Prices in USD.${st.tErr?' Last error: '+st.tErr:''}`;
  }
  // ---- EVM: swaps straight from the pool's logs on the chain RPC (seconds, not GeckoTerminal's 1-2 minute lag) ----
  const LOGRPC={base:'https://base-rpc.publicnode.com',rh:RPC.rh,hyp:RPC.hyp,ely:RPC.ely,bnb:RPC.bnb,eth:RPC.eth,arb:RPC.arb,poly:RPC.poly,avax:RPC.avax,op:RPC.op};
  const V4PM={base:'0x498581ff718922c3f8e6a244956af099b2652b2b',rh:'0x8366a39cc670b4001a1121b8f6a443a643e40951'};   // Uniswap v4 PoolManager (Pons V2 pools live here too)
  const SW={v2:'0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822',v3:'0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67',aero:'0xb3e2773606abfd36b5bd91394b3a54d1398336c65005baf7bf7a05efeffaf75b',v4:'0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f'};
  const sint=h=>{let x=BigInt('0x'+h);if(x>=1n<<255n)x-=1n<<256n;return x};
  function evmStream(st){
    const s=st.src,pool=String(s.pool).toLowerCase(),url=LOGRPC[st.ch];
    const v4=pool.length===66;if(v4&&!V4PM[st.ch])return;
    const inc=s.inc||{},att=id=>(inc[id]||{}).attributes||{};
    const bt=att(Object.keys(inc).find(k=>k.toLowerCase().endsWith(st.addr.toLowerCase()))),qid=Object.keys(inc).find(k=>inc[k].type==='token'&&!k.toLowerCase().endsWith(st.addr.toLowerCase()));const qt=att(qid);
    const tDec=bt.decimals!=null?+bt.decimals:18,qDec=qt.decimals!=null?+qt.decimals:18;
    let qAddr=String(qt.address||'').toLowerCase();if(v4&&/^0x4200000000000000000000000000000000000006$/.test(qAddr))qAddr='0x0000000000000000000000000000000000000000';
    let t0=st.addr.toLowerCase()<qAddr;   // currency0 is the lower address
    const topics=v4?[SW.v4,pool]:[[SW.v2,SW.v3,SW.aero]];const address=v4?V4PM[st.ch]:pool;
    let last=0,busy=false,fails=0,checked=false;
    const call=(m,p)=>raw(url,{jsonrpc:'2.0',id:1,method:m,params:p},'rpc:'+st.ch,6000).then(r=>{if(r.error)throw new Error(r.error.message);return r.result});
    const tick=async()=>{
      if(busy||TK!==st||!st.alive)return;busy=true;
      try{const head=parseInt(await call('eth_blockNumber',[]),16);
        if(!last){last=head;st.rpcLive=true;paintTrades(st,false);busy=false;return}if(head<=last){busy=false;return}
        const from=Math.max(last+1,head-400);
        const logs=await call('eth_getLogs',[{address,topics,fromBlock:'0x'+from.toString(16),toBlock:'0x'+head.toString(16)}]);last=head;fails=0;
        const qUsd=st.info.qUsd||0;const out=[];
        (logs||[]).forEach(l=>{const w=l.data.slice(2).match(/.{64}/g)||[];let a0,a1,buy0;   // a0/a1: amounts of token0/token1 the trader received (+) or paid (-)
          if(l.topics[0]===SW.v3){a0=-sint(w[0]);a1=-sint(w[1])}
          else if(l.topics[0]===SW.v4){a0=sint(w[0]);a1=sint(w[1])}
          else if(w.length>=4){a0=BigInt('0x'+w[2])-BigInt('0x'+w[0]);a1=BigInt('0x'+w[3])-BigInt('0x'+w[1])}else return;
          const tk=t0?a0:a1,qq=t0?a1:a0;if(!tk||!qq)return;
          const amt=Math.abs(Number(tk))/10**tDec,qa=Math.abs(Number(qq))/10**qDec;
          const t=l.blockTimestampMs?+l.blockTimestampMs:l.blockTimestamp?parseInt(l.blockTimestamp,16)*1e3:Date.now();
          out.push({id:'x'+l.transactionHash.toLowerCase(),t,buy:tk>0n,price:qa/amt*qUsd,usd:qa*qUsd,amt,who:'0x'+(l.topics[2]||l.topics[1]||'').slice(26),tx:l.transactionHash,rpc:1})});
        // orientation check against the provider's price, once
        if(!checked&&out.length&&st.info.price){checked=true;const r=out[0].price/st.info.price;if(r>50||r<.02){t0=!t0;last=from-1;busy=false;return}}
        if(out.length){addTrades(st,out,false);const top=st.trades[0];if(top&&top.rpc&&top.price){const prev=st.info.price;st.info.price=top.price;if(st.info.mcap&&prev)st.info.mcap*=top.price/prev;paintHead(st,prev)}}
        st.rpcLive=true;
      }catch(e){if(++fails>5){st.rpcLive=false}}
      busy=false};
    tick();st.timers.push(setInterval(tick,2500));
  }
  // ---- Solana: pump.fun TradeEvents straight from RPC logs ----
  const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const b58=u=>{let x=0n;for(const v of u)x=x*256n+BigInt(v);let s='';while(x>0n){s=B58[Number(x%58n)]+s;x/=58n}for(const v of u){if(v)break;s='1'+s}return s};
  function pumpEvents(logs,sig,mint,sol){const out=[];
    (logs||[]).forEach((l,i)=>{if(!l.startsWith('Program data: '))return;let b;try{b=Uint8Array.from(atob(l.slice(14)),c=>c.charCodeAt(0))}catch(e){return}
      if(b.length<113)return;let h='';for(let k=0;k<8;k++)h+=b[k].toString(16).padStart(2,'0');if(h!=='bddb7fd34ee661ee'||b58(b.subarray(8,40))!==mint)return;
      const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);const so=Number(dv.getBigUint64(40,true))/1e9,tk=Number(dv.getBigUint64(48,true))/1e6,vs=Number(dv.getBigUint64(97,true))/1e9,vt=Number(dv.getBigUint64(105,true))/1e6;
      out.push({id:'s'+sig+':'+so+':'+tk,t:Number(dv.getBigInt64(89,true))*1000,buy:b[56]===1,price:vt?vs/vt*sol:0,usd:so*sol,amt:tk,who:b58(b.subarray(57,89)),tx:sig,vSol:vs})});
    return out}
  function liveSol(st,x){if(!x||!x.price)return;const i=st.info,prev=i.price;i.price=x.price;i.mcap=x.price*1e9;i.fdv=false;
    if(x.vSol){i.prog=Math.max(0,Math.min(100,(x.vSol-30)/85*100));i.liq=(x.vSol-30)*(PX.sol||0)}paintHead(st,prev);paintSide(st)}
  function solStream(st){
    const open=()=>{let ws;try{ws=new WebSocket('wss://api.mainnet-beta.solana.com')}catch(e){return}st.ws=ws;
      ws.onopen=()=>{ws.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'logsSubscribe',params:[{mentions:[st.src.curve]},{commitment:'confirmed'}]}));SRC.solws={ok:true,at:Date.now()}};
      ws.onmessage=m=>{let x;try{x=JSON.parse(m.data)}catch(e){return}const v=x.params&&x.params.result&&x.params.result.value;if(!v||v.err||TK!==st)return;
        const L=pumpEvents(v.logs,v.signature,st.addr,PX.sol||0);if(!L.length)return;liveSol(st,L[L.length-1]);addTrades(st,L,false)};
      ws.onerror=()=>{SRC.solws={ok:false,at:Date.now(),err:'WebSocket error'}};
      ws.onclose=()=>{if(TK===st&&st.alive)setTimeout(open,3000)}};
    open();
  }
  // recent history: the curve's last signatures, then their logs (one batch request)
  async function solHistory(st){
    const {sol}=await px();const sigs=await call1(RPC.sol,'getSignaturesForAddress',[st.src.curve,{limit:40}],'rpc:sol');
    const ok=sigs.filter(x=>!x.err).slice(0,40);if(!ok.length)return [];
    const res=await raw(RPC.sol,ok.map((x,i)=>({jsonrpc:'2.0',id:i,method:'getTransaction',params:[x.signature,{maxSupportedTransactionVersion:0,commitment:'confirmed'}]})),null,20000);
    const out=[];(Array.isArray(res)?res:[]).forEach(r=>{const t=r&&r.result;if(t&&t.meta)out.push(...pumpEvents(t.meta.logMessages,t.transaction.signatures[0],st.addr,sol||0))});
    const last=out.sort((a,b)=>b.t-a.t)[0];if(last)liveSol(st,last);return out;
  }
  const tago=t=>{const s=Math.max(0,(Date.now()-t)/1e3);return s<60?Math.round(s)+'s':s<3600?Math.floor(s/60)+'m':s<86400?Math.floor(s/3600)+'h':Math.floor(s/86400)+'d'};
  const famt=n=>n==null?'':n>=1e9?(n/1e9).toFixed(2)+'B':n>=1e6?(n/1e6).toFixed(2)+'M':n>=1e3?(n/1e3).toFixed(2)+'K':(+n).toPrecision(4);

  // ---- candles ----
  const tfSec=tf=>(TF.find(x=>x[0]===tf)||TF[1])[1];
  function bucket(trades,tf){const s=tfSec(tf)*1000,m=new Map();
    trades.slice().sort((a,b)=>a.t-b.t).forEach(x=>{const k=Math.floor(x.t/s)*s;const c=m.get(k);if(!c)m.set(k,{t:k,o:x.price,h:x.price,l:x.price,c:x.price,v:x.usd});else{c.h=Math.max(c.h,x.price);c.l=Math.min(c.l,x.price);c.c=x.price;c.v+=x.usd}});
    const L=[...m.values()];for(let i=1;i<L.length;i++){L[i].o=L[i-1].c;L[i].h=Math.max(L[i].h,L[i].o);L[i].l=Math.min(L[i].l,L[i].o)}return L}
  async function loadCandles(st){
    const s=st.src,tf=st.tf;
    if(s.kind==='montra'){const d=await j(MON+`/api/tokens/${st.addr}/candles?interval=${tf}`,null,20000,'lp:ely');const qd=st.info.qDec||18;
      st.candles=(d.candles||[]).map(c=>{const u=st.info.qUsd||c.quoteUsd||0;return {t:c.t,o:+c.open*u,h:+c.high*u,l:+c.low*u,c:+c.close*u,v:Number(c.volumeQuote)/10**qd*u}})}
    else if(s.kind==='gecko'){const [g,n]=GTF[tf];const d=await j(`${GTA}/networks/${GT[st.ch]}/pools/${s.pool}/ohlcv/${g}?aggregate=${n}&limit=300&currency=usd${s.flip?'&token=quote':''}`,null,50000,'gecko');
      st.candles=((d.data&&d.data.attributes&&d.data.attributes.ohlcv_list)||[]).map(x=>({t:x[0]*1000,o:+x[1],h:+x[2],l:+x[3],c:+x[4],v:+x[5]})).sort((a,b)=>a.t-b.t)}
    else st.candles=bucket(st.trades,tf);
  }
  function liveCandle(st,x){const s=tfSec(st.tf)*1000,k=Math.floor(x.t/s)*s,L=st.candles,last=L[L.length-1];
    if(last&&last.t===k){last.h=Math.max(last.h,x.price);last.l=Math.min(last.l,x.price);last.c=x.price;last.v+=x.usd}
    else if(!last||k>last.t)L.push({t:k,o:last?last.c:x.price,h:Math.max(x.price,last?last.c:x.price),l:Math.min(x.price,last?last.c:x.price),c:x.price,v:x.usd})}

  // ---- canvas chart ----
  function drawChart(st){
    const cv=$('#tkCv');if(!cv)return;const box=cv.parentElement,W=box.clientWidth,H=box.clientHeight,dpr=window.devicePixelRatio||1;
    cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
    const msg=$('#tkMsg');const C=st.candles;
    if(!C.length){if(msg){msg.style.display='';msg.innerHTML=`<p class="muted">${st.src&&st.src.kind==='pump'?'Waiting for the first trades of this pump.fun coin…':st.cErr?'Chart source did not answer: '+esc(st.cErr):'No candles yet for this timeframe.'}</p>`}return}
    if(msg)msg.style.display='none';
    const axisW=76,timeH=22,plotW=W-axisW,volH=(H-timeH)*.2,priceH=H-timeH-volH-8,cw=st.zoom,n=Math.max(5,Math.floor(plotW/cw));
    const V=C.slice(-n);let lo=Math.min(...V.map(c=>c.l)),hi=Math.max(...V.map(c=>c.h));if(hi===lo){hi*=1.01;lo*=.99}const padv=(hi-lo)*.08;hi+=padv;lo-=padv;
    const vmax=Math.max(...V.map(c=>c.v||0))||1,y=p=>8+(hi-p)/(hi-lo)*priceH,x0=plotW-V.length*cw;
    const grid=hsl('border'),mute=hsl('muted-foreground'),up='#3fb68b',dn='#e0664a';
    g.font='11px ui-monospace,SFMono-Regular,Menlo,monospace';g.textBaseline='middle';
    for(let i=0;i<=4;i++){const p=lo+(hi-lo)*i/4,yy=y(p);g.strokeStyle=grid;g.globalAlpha=.6;g.beginPath();g.moveTo(0,yy);g.lineTo(plotW,yy);g.stroke();g.globalAlpha=1;g.fillStyle=mute;g.fillText(fp(p).replace('$',''),plotW+8,yy)}
    const step=Math.max(1,Math.ceil(90/cw));g.textAlign='center';
    V.forEach((c,i)=>{const cx=x0+i*cw+cw/2;if((V.length-1-i)%step===0){const d=new Date(c.t);g.fillStyle=mute;g.fillText(st.tf==='1d'?d.toLocaleDateString('en-US',{month:'short',day:'numeric'}):d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false}),cx,H-timeH/2)}
      const col=c.c>=c.o?up:dn;g.strokeStyle=col;g.fillStyle=col;g.beginPath();g.moveTo(cx,y(c.h));g.lineTo(cx,y(c.l));g.stroke();
      const bt=y(Math.max(c.o,c.c)),bb=y(Math.min(c.o,c.c));g.fillRect(cx-Math.max(1,cw*.35),bt,Math.max(2,cw*.7),Math.max(1,bb-bt));
      const vh=(c.v||0)/vmax*volH;g.globalAlpha=.35;g.fillRect(cx-Math.max(1,cw*.35),H-timeH-vh,Math.max(2,cw*.7),vh);g.globalAlpha=1});
    g.textAlign='left';
    const last=C[C.length-1],ly=y(last.c);g.setLineDash([4,4]);g.strokeStyle=last.c>=last.o?up:dn;g.beginPath();g.moveTo(0,ly);g.lineTo(plotW,ly);g.stroke();g.setLineDash([]);
    g.fillStyle=last.c>=last.o?up:dn;g.fillRect(plotW,ly-10,axisW,20);g.fillStyle='#fff';g.fillText(fp(last.c).replace('$',''),plotW+6,ly);
    st.geo={x0,cw,V,y,plotW,H,timeH,lo,hi,priceH};
    const hv=st.hover!=null?V[st.hover]:last;const leg=$('#tkLeg');
    if(leg&&hv){const ch=hv.o?(hv.c/hv.o-1)*100:0;leg.innerHTML=`<span>${new Date(hv.t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})}</span> O <b>${fp(hv.o)}</b> H <b>${fp(hv.h)}</b> L <b>${fp(hv.l)}</b> C <b class="${ch>=0?'up':'dn'}">${fp(hv.c)} (${ch>=0?'+':''}${ch.toFixed(2)}%)</b> Vol <b>${fm(hv.v)}</b>`}
    if(st.hover!=null&&st.geo){const cx=x0+st.hover*cw+cw/2;g.strokeStyle=mute;g.globalAlpha=.5;g.setLineDash([3,3]);g.beginPath();g.moveTo(cx,0);g.lineTo(cx,H-timeH);g.stroke();g.setLineDash([]);g.globalAlpha=1}
  }
  function bindChart(st){
    const cv=$('#tkCv');if(!cv)return;
    cv.onmousemove=e=>{const gm=st.geo;if(!gm)return;const r=cv.getBoundingClientRect(),i=Math.floor((e.clientX-r.left-gm.x0)/gm.cw);st.hover=i>=0&&i<gm.V.length?i:null;drawChart(st)};
    cv.onmouseleave=()=>{st.hover=null;drawChart(st)};
    cv.onwheel=e=>{e.preventDefault();st.zoom=Math.max(3,Math.min(24,st.zoom+(e.deltaY<0?1:-1)));drawChart(st)};
    if(window.ResizeObserver){st.ro=new ResizeObserver(()=>drawChart(st));st.ro.observe(cv.parentElement)}
  }
  document.addEventListener('click',async e=>{const b=e.target.closest('#tkTf button');if(!b||!TK)return;const st=TK;st.tf=b.dataset.tf;TFUSER=true;$$('#tkTf button').forEach(x=>x.classList.toggle('on',x===b));
    st.hover=null;await loadCandles(st).catch(er=>{st.cErr=er.message;st.candles=[]});if(TK===st)drawChart(st)});

  // ---- buy / sell panel (estimates from the live price; signing needs the app wallet) ----
  function paintSide(st){
    const el=$('#tkSide');if(!el||!st.info||!st.src)return;const i=st.info,q=i.quote||NATIVE[st.ch],ro=st.ch==='ely'||st.ch==='hyp'||XRO.has(st.ch);
    const keep=$('#tkAmt')?$('#tkAmt').value:'';const amt=+keep||0;
    const est=st.side==='buy'?(amt&&i.price&&i.qUsd?amt*i.qUsd/i.price:null):(amt&&i.price&&i.qUsd?amt*i.price/i.qUsd:null);
    el.innerHTML=`<div class="tk-bs"><button data-bs="buy" class="${st.side==='buy'?'on buy':''}">Buy</button><button data-bs="sell" class="${st.side==='sell'?'on sell':''}">Sell</button></div>
      <div class="eyebrow" style="margin-top:16px">${st.side==='buy'?'You pay':'You sell'}</div>
      <div class="tk-in"><input id="tkAmt" inputmode="decimal" placeholder="0.0" value="${esc(keep)}"><span>${esc(st.side==='buy'?q:'$'+(i.sym||'TOKEN'))}</span></div>
      <div class="tk-quick">${(st.side==='buy'?(q==='SOL'?['0.1','0.5','1','5']:/ETH$|BNB$/.test(q)?['0.01','0.05','0.1','0.5']:['1','5','10','50']):['100000','1000000','10000000','50000000']).map(v=>`<button data-q="${v}">${st.side==='buy'?v+' '+esc(q):famt(+v)}</button>`).join('')}</div>
      <div class="tk-est"><span class="muted">${st.side==='buy'?'You receive (est.)':'You receive (est.)'}</span><b>${est==null?'—':st.side==='buy'?famt(est)+' $'+esc(i.sym||''):est.toPrecision(4)+' '+esc(q)}</b></div>
      ${(()=>{const sv=secOf(st.ch,st.addr);return `<div class="tk-est"><span class="muted">Honeypot check</span><b class="${sv&&sv.v==='ok'?'up':sv&&sv.v==='hp'?'dn':''}" title="${esc(sv?sv.why:'')}">${!sv||sv.v==='pend'?'Scanning…':sv.v==='ok'?'Passed · '+esc(sv.src)+(sv.tax!=null?' · sell tax '+sv.tax+'%':''):sv.v==='hp'?'HONEYPOT':'Not scannable'}</b></div>`})()}
      <div class="tk-est"><span class="muted">Live price</span><b>${fp(i.price)}</b></div>
      <div class="tk-est"><span class="muted">${esc(q)} price</span><b>${i.qUsd?fp(i.qUsd):'n/a'}</b></div>
      ${ro?`<a class="btn light tk-go" href="${st.src.url}" target="_blank" rel="noopener">${I('ext')}${st.ch==='ely'?'Trade on Montra':'Open market'}</a><p class="fine">${st.ch==='ely'?`Elysium is read-only in the app. Trade on Montra.`:'Read-only in the app.'}</p>`
        :secOf(st.ch,st.addr)&&secOf(st.ch,st.addr).v==='hp'?`<button class="btn ghost tk-go" disabled>${I('alert')}Blocked: honeypot</button>`:`<button class="btn light tk-go ${st.side}" data-signin>${I('wallet')}Sign in</button><a class="btn ghost tk-go" href="${st.src.url}" target="_blank" rel="noopener">${I('ext')}Open on ${esc(st.src.kind==='gecko'?'GeckoTerminal':st.src.name.split(' ')[0])}</a>
        <p class="fine">Trading from the app wallet is coming; signing is off on the hosted server today, so trade on the market linked above. Estimates use the live price and leave out fees and slippage; a new token can move several percent between quote and fill.</p>`}`;
  }
  document.addEventListener('click',e=>{if(!TK)return;const b=e.target.closest('[data-bs]');if(b){TK.side=b.dataset.bs;const a=$('#tkAmt');if(a)a.value='';paintSide(TK);return}
    const q=e.target.closest('#tkSide [data-q]');if(q){const a=$('#tkAmt');if(a){a.value=q.dataset.q;paintSide(TK);$('#tkAmt').focus()}}});
  document.addEventListener('input',e=>{if(e.target.id==='tkAmt'&&TK){const p=e.target.selectionStart;paintSide(TK);const a=$('#tkAmt');a.focus();try{a.setSelectionRange(p,p)}catch(x){}}});
