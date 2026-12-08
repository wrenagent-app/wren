  /* ---------- launchpad feeds: newest tokens straight from each chain's launchpad ----------
     Elysium: Montra public API · Base: Bankr discover API + Clanker factory events read from a Base RPC ·
     Robinhood Chain: Pons factory events + bonding-curve reserves read from the chain RPC (DexScreener once a token trades on a DEX) ·
     Solana: pump.fun creations and trades streamed by PumpPortal's public WebSocket. */
  const LP={ely:'Montra',base:'Bankr + Clanker',rh:'Pons',sol:'pump.fun'};
  const LPURL={ely:'https://montramarkets.xyz',base:'https://bankr.bot/discover',rh:'https://ponsfamily.com',sol:'https://pump.fun'};
  const LPSRC={ely:'api.montramarkets.xyz/api/tokens',base:'api.bankr.bot/discover and Clanker factory events on Base',rh:'Pons factory events and bonding curves on the Robinhood Chain RPC',sol:'pumpportal.fun WebSocket: pump.fun creations and trades'};
  const IPFSGW=['https://ipfs.io/ipfs/','https://dweb.link/ipfs/','https://gateway.pinata.cloud/ipfs/'];
  // an IPFS link is only sent to a gateway when it holds a CID; some launchpads write other ids after /ipfs/, which every gateway refuses.
  // apiCid: the narrower rule the Wren API accepts (CIDv0 Qm…, base32 CIDv1 b…, up to two path parts); other CIDs go to the gateways directly.
  const CIDRE=/^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,100}|B[A-Z2-7]{50,100}|z[1-9A-HJ-NP-Za-km-z]{40,100}|k[0-9a-z]{40,100}|f[0-9a-f]{50,140})(\/[A-Za-z0-9._-]{1,80}){0,4}$/;
  const apiCid=c=>/^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,100})(\/[A-Za-z0-9._-]{1,80}){0,2}$/.test(c);
  const cidOf=u=>{u=String(u||'');const c=u.startsWith('ipfs://')?u.slice(7):(u.match(/\/ipfs\/([^?#]+)/)||[])[1];return c&&CIDRE.test(c)?c:null};
  // logos go through the Wren API first (it caches them; public gateways rate-limit browsers), then the public gateways
  const IMGAPI=(()=>{try{const v=localStorage.getItem('wren.api');return (v==null?(/(^|\.)wrenagent\.app$/.test(location.hostname)?'https://api.wrenagent.app/api':''):v).replace(/\/+$/,'')}catch(e){return ''}})();
  const IMGGW=IMGAPI?[IMGAPI+'/ipfs/',...IPFSGW]:IPFSGW;
  const ipfs=u=>{if(!u)return '';const c=cidOf(u);return c?(apiCid(c)?IMGGW[0]:IPFSGW[0])+c:u};
  // ipfs metadata: through the Wren API first (it reads the gateways server-side and returns only the image link),
  // then each public gateway in turn (ipfs.io often times out or drops CORS)
  async function ipfsJson(u){const c=cidOf(u);if(!c){if(/^ipfs:|\/ipfs\//.test(String(u)))throw new Error('not an IPFS CID');return j(u,null,864e5)}
    // the Wren API already tried the gateways; it only falls through to them here when the API itself could not be reached
    if(IMGAPI&&apiCid(c)){try{return await j(IMGAPI+'/ipfs-meta/'+encodeURIComponent(c),null,864e5)}catch(e){if(/^HTTP 4/.test(e.message)&&e.message!=='HTTP 429')throw e}}
    let last;for(const g of IPFSGW){try{return await j(g+c,null,864e5)}catch(e){last=e}}throw last}
  // <img> fallback: move to the next gateway when one fails
  window.__ipfsNext=img=>{const c=cidOf(img.src),i=IMGGW.findIndex(g=>img.src.startsWith(g));if(c&&i>=0&&i<IMGGW.length-1){img.src=IMGGW[i+1]+c;return}
    const p=img.parentNode;img.remove();if(p&&img.dataset.l){p.textContent=img.dataset.l;p.style.background=img.dataset.c||''}};
  const pad=a=>'0x'+'0'.repeat(24)+a.toLowerCase().replace(/^0x/,'');
  const BASE_LOGS='https://base-rpc.publicnode.com';
  // plain JSON-RPC with timeout (batch aware)
  async function raw(url,body,src,ms=15000,again=0){
    const host=hostOf(url),w=(RPCCOOL[host]||0)-Date.now();if(w>0)await wait(w);   // a 429 cooldown on this RPC
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),ms);const t0=performance.now();
    try{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:ctl.signal});if(!r.ok)throw new Error('HTTP '+r.status);const v=await r.json();
      if(src)SRC[src]={ok:true,at:Date.now(),ms:Math.round(performance.now()-t0)};return v}
    catch(e){
      // one retry: after a 429 once the cooldown is over, after a dropped request (network or CORS error) at once
      const lim=e.message==='HTTP 429';if(!again&&(lim||e instanceof TypeError||/^HTTP 5/.test(e.message))){clearTimeout(to);if(lim)coolRpc(host);await wait(lim?0:400+Math.random()*600);return raw(url,body,src,ms,1)}
      if(src)SRC[src]={ok:false,at:Date.now(),err:e.name==='AbortError'?'timeout':e.message};throw e}finally{clearTimeout(to)}
  }
  async function call1(url,method,params,src){const r=await raw(url,{jsonrpc:'2.0',id:1,method,params},src);if(r.error)throw new Error(r.error.message);return r.result}
  // many eth_calls in batches of 20 -> results in order (null on failure)
  async function calls(url,list){
    const out=new Array(list.length).fill(null);
    for(let o=0;o<list.length;o+=20){const part=list.slice(o,o+20);
      const res=await raw(url,part.map((c,i)=>({jsonrpc:'2.0',id:i,method:'eth_call',params:[{to:c[0],data:c[1]},'latest']}))).catch(()=>null);
      (Array.isArray(res)?res:[]).forEach(r=>{if(r&&r.result&&r.result!=='0x')out[o+r.id]=r.result})}
    return out;
  }
  const abiStr=h=>{try{if(!h||h.length<130)return '';const b=h.slice(2),n=parseInt(b.slice(64,128),16);const hex=b.slice(128,128+n*2).match(/../g)||[];return new TextDecoder().decode(Uint8Array.from(hex,x=>parseInt(x,16))).replace(/\0/g,'')}catch(e){return ''}};
  const words=h=>h?(h.slice(2).match(/.{64}/g)||[]).map(w=>BigInt('0x'+w)):[];
  const NAMES={};   // address -> [name, symbol]  (never changes)
  async function names(url,addrs){
    for(let tries=0;tries<2;tries++){
      const need=addrs.filter(a=>!NAMES[a]);if(!need.length)break;
      const r=await calls(url,need.flatMap(a=>[[a,'0x06fdde03'],[a,'0x95d89b41']]));
      need.forEach((a,i)=>{const s=abiStr(r[2*i+1]);if(s)NAMES[a]=[abiStr(r[2*i]),s]});
    }
    return a=>NAMES[a]||['','?'];
  }
  // USD prices of SOL and ETH (CoinGecko, 2 min)
  let PX={sol:null,eth:null,at:0};
  async function px(){if(Date.now()-PX.at>12e4){try{const d=await j('https://api.coingecko.com/api/v3/simple/price?ids=solana,ethereum&vs_currencies=usd',null,12e4,'coingecko');PX={sol:d.solana.usd,eth:d.ethereum.usd,at:Date.now()}}catch(e){}}return PX}
  // DexScreener: best pair per token (by liquidity), 30 addresses per call
  async function dexs(chain,addrs){
    const m={};
    for(let o=0;o<addrs.length;o+=30){const ds=await j(`https://api.dexscreener.com/tokens/v1/${chain}/`+addrs.slice(o,o+30).join(','),null,20000,'dexscreener').catch(()=>[]);
      (Array.isArray(ds)?ds:[]).forEach(p=>{const a=(p.baseToken&&p.baseToken.address||'').toLowerCase();if(!m[a]||((p.liquidity&&p.liquidity.usd)||0)>((m[a].liquidity&&m[a].liquidity.usd)||0))m[a]=p})}
    return m;
  }
  const fromPair=(r,p)=>{if(!p)return r;const tx=p.txns&&p.txns.h24;
    return Object.assign(r,{price:r.price!=null?r.price:+p.priceUsd,ch1:r.ch1!=null?r.ch1:p.priceChange&&p.priceChange.h1,ch24:r.ch24!=null?r.ch24:p.priceChange&&p.priceChange.h24,
      vol:r.vol!=null?r.vol:p.volume&&p.volume.h24,liq:p.liquidity?p.liquidity.usd:r.liq,mcap:r.mcap||p.marketCap||p.fdv,img:r.img||(p.info&&p.info.imageUrl)||'',tx:r.tx!=null?r.tx:tx?tx.buys+tx.sells:null,curve:false,prog:null})};

  const NEWC={};
  async function newest(k){
    if(!LP[k])return null;
    const c=NEWC[k];if(c&&Date.now()-c.at<(k==='sol'?1500:20000))return screen(k,c.rows);
    let rows;try{rows=k==='ely'?await montraNew():k==='base'?await baseNew():k==='rh'?await ponsNew():await pumpNew()}
    catch(e){if(k!=='base')SRC['lp:'+k]={ok:false,at:Date.now(),err:e.message==='Failed to fetch'?'blocked or offline':e.message};throw e}
    rows.forEach(r=>r.ch=k);NEWC[k]={rows,at:Date.now()};return screen(k,rows);
  }
  async function montraNew(){
    const d=await j(MON+'/api/tokens?sort=new&limit=40',null,15000,'lp:ely');
    return (d.tokens||[]).map(x=>{const g=x.graduation||{};return {sym:x.symbol||'?',name:x.name||'',addr:x.address,img:ipfs(x.imageUrl),price:x.priceUsd,ch24:x.change24hPct,vol:x.volume24hUsd,liq:null,mcap:x.marketCapUsd,fdv:false,
      created:x.launchedAt,dex:'Montra',tx:x.swaps,holders:x.holders,traders:x.traders1h,curve:g.stage!=='graduated',prog:g.stage!=='graduated'&&g.progressBps!=null?g.progressBps/100:null,url:'https://montramarkets.xyz/token/'+x.address}});
  }
  // ---- Base: Bankr API + Clanker factory events ----
  async function bankrNew(){
    const d=await j('https://api.bankr.bot/discover?sortBy=deployedAt&order=desc&limit=50',null,15000,'lp:bankr');
    return (d.results||[]).map(x=>({sym:x.symbol||'?',name:x.name||'',addr:String(x.tokenAddress).toLowerCase(),img:ipfs(x.imageUri),price:x.lastPriceUsd,ch1:x.priceChange1h,ch24:x.priceChange24h,vol:x.vol24h,liq:null,mcap:x.marketCapUsd,fdv:false,
      created:Date.parse(x.deployedAt),dex:'Bankr',tx:x.txCount24h,by:x.deployerXUsername,url:'https://bankr.bot/discover'}));
  }
  const CLK_F=['0x572e88d3cd7f23e4241eb6cedd96667271bf09a0','0xca111dcdd2ce924c3378d6514fdcbc46217bca16'],CLK_T='0xca38976cd82d14818c38913aecbfb2384a94f680214aba7ed4d051ecff7c7750';
  async function clankerNew(){
    const head=parseInt(await call1(BASE_LOGS,'eth_blockNumber',[],'lp:clanker'),16);
    let logs=await call1(BASE_LOGS,'eth_getLogs',[{address:CLK_F,fromBlock:'0x'+(head-49000).toString(16),toBlock:'latest',topics:[CLK_T]}],'lp:clanker');
    if(logs.length<12)logs=(await call1(BASE_LOGS,'eth_getLogs',[{address:CLK_F,fromBlock:'0x'+(head-98000).toString(16),toBlock:'0x'+(head-49001).toString(16),topics:[CLK_T]}]).catch(()=>[])).concat(logs);
    const L=logs.slice(-30).reverse().map(l=>({addr:'0x'+l.topics[2].slice(26),created:Date.now()-(head-parseInt(l.blockNumber,16))*2000}));   // Base: 2 s blocks
    const nm=await names(BASE_LOGS,L.map(t=>t.addr));
    return L.map(t=>({sym:nm(t.addr)[1],name:nm(t.addr)[0],addr:t.addr,img:'',price:null,ch24:null,vol:null,liq:null,mcap:null,fdv:false,created:t.created,dex:'Clanker',url:'https://www.clanker.world/clanker/'+t.addr}));
  }
  async function baseNew(){
    const [a,b]=await Promise.allSettled([bankrNew(),clankerNew()]);
    if(a.status==='rejected'&&b.status==='rejected')throw a.reason;
    const seen=new Set(),L=[];[...(a.value||[]),...(b.value||[])].forEach(r=>{if(!seen.has(r.addr)){seen.add(r.addr);L.push(r)}});
    L.sort((x,y)=>(y.created||0)-(x.created||0));const top=L.slice(0,60);
    const m=await dexs('base',top.map(r=>r.addr));top.forEach(r=>fromPair(r,m[r.addr]));
    SRC['lp:base']={ok:true,at:Date.now()};return top;
  }
  // ---- Robinhood Chain: Pons ----
  const PONS_F='0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e',PONS_T='0x8d4aad4953d0ca700d468f3753aa14432d1b35b43ec6409f051fb6aa43a89607',PONS_START=19000000;
  const CURVES={},PTR={};   // token -> {curve, block} for Pons; mint -> recent trades for pump.fun
  let rhClock=null;
  async function rhTime(head){
    if(!rhClock||Date.now()-rhClock.at>6e5){const [h,o]=await Promise.all([rpc('rh','eth_getBlockByNumber',['0x'+head.toString(16),false],3000),rpc('rh','eth_getBlockByNumber',['0x'+(head-100000).toString(16),false],3000)]);
      rhClock={at:Date.now(),head,ts:parseInt(h.timestamp,16)*1000,bt:(parseInt(h.timestamp,16)-parseInt(o.timestamp,16))/100000}}
    return n=>rhClock.ts-(rhClock.head-n)*rhClock.bt*1000;
  }
  // bonding curve: getReserves() = [virtual ETH, virtual tokens], raised() and threshold() in ETH; supply 1B
  async function curves(list){
    const r=await calls(RPC.rh,list.flatMap(c=>[[c,'0x0902f1ac'],[c,'0x4f1f58fd'],[c,'0x8b0bc501']]));
    return list.map((c,i)=>{const w=words(r[3*i]);if(w.length<2||!w[1])return null;const q=Number(w[0])/1e18,t=Number(w[1])/1e18;
      const raised=r[3*i+1]?Number(words(r[3*i+1])[0])/1e18:null,th=r[3*i+2]?Number(words(r[3*i+2])[0])/1e18:null;
      return {pEth:q/t,raised,th,prog:raised!=null&&th?Math.min(100,raised/th*100):null}});
  }
  async function ponsNew(){
    const head=parseInt(await rpc('rh','eth_blockNumber',[],3000),16);const when=await rhTime(head);
    const logs=await rpc('rh','eth_getLogs',[{address:PONS_F,fromBlock:'0x'+(head-600000).toString(16),toBlock:'latest',topics:[PONS_T]}],15000);
    const L=logs.slice(-30).reverse().map(l=>({addr:'0x'+l.topics[1].slice(26),curve:'0x'+l.topics[2].slice(26),by:'0x'+l.topics[3].slice(26),block:parseInt(l.blockNumber,16),created:when(parseInt(l.blockNumber,16))}));
    if(!L.length)return [];L.forEach(t=>CURVES[t.addr]={curve:t.curve,block:t.block});
    const [nm,m,{eth}]=await Promise.all([names(RPC.rh,L.map(t=>t.addr)),dexs('robinhood',L.map(t=>t.addr)),px()]);
    const onCurve=L.filter(t=>!m[t.addr]);const cv=await curves(onCurve.map(t=>t.curve));const cmap={};onCurve.forEach((t,i)=>cmap[t.addr]=cv[i]);
    SRC['lp:rh']={ok:true,at:Date.now()};
    return L.map(t=>{const p=m[t.addr],c=cmap[t.addr];
      const r={sym:nm(t.addr)[1],name:nm(t.addr)[0],addr:t.addr,img:'',price:null,ch1:null,ch24:null,vol:null,liq:null,mcap:null,fdv:false,created:t.created,dex:'Pons',tx:null,curve:true,prog:null,by:t.by,url:'https://ponsfamily.com'};
      if(p)return fromPair(r,p);
      if(c&&eth){r.price=c.pEth*eth;r.mcap=r.price*1e9;r.liq=c.raised!=null?c.raised*eth:null;r.prog=c.prog}
      return r});
  }
  // ---- Solana: pump.fun via PumpPortal (creations + live trades on the newest coins) ----
  let PUMP=[];try{PUMP=JSON.parse(localStorage.getItem('wren.pump')||'[]').filter(x=>Date.now()-x.created<6*3600e3)}catch(e){}
  let pumpWS=null,pumpTimer=null,pumpSave=0;const pumpMeta={},WATCH=new Set();
  const pumpSend=o=>{try{if(pumpWS&&pumpWS.readyState===1)pumpWS.send(JSON.stringify(o))}catch(e){}};
  function pumpWatch(){return; // trade streams come from Solana RPC logs on the token page (PumpPortal trade subscriptions need a funded key)
    const want=new Set(PUMP.slice(0,40).map(t=>t.addr));const add=[...want].filter(a=>!WATCH.has(a)),drop=[...WATCH].filter(a=>!want.has(a));
    if(add.length)pumpSend({method:'subscribeTokenTrade',keys:add});if(drop.length)pumpSend({method:'unsubscribeTokenTrade',keys:drop});
    add.forEach(a=>WATCH.add(a));drop.forEach(a=>WATCH.delete(a));
  }
  const pumpPaint=()=>{clearTimeout(pumpTimer);pumpTimer=setTimeout(()=>{NEWC.sol=null;onNew('sol')},2000);
    if(Date.now()-pumpSave>5000){pumpSave=Date.now();try{localStorage.setItem('wren.pump',JSON.stringify(PUMP.slice(0,60)))}catch(x){}}};
  function pumpStart(){
    if(pumpWS&&pumpWS.readyState<2)return;
    try{pumpWS=new WebSocket('wss://pumpportal.fun/api/data')}catch(e){SRC['lp:sol']={ok:false,at:Date.now(),err:'WebSocket blocked'};return}
    pumpWS.onopen=()=>{WATCH.clear();pumpSend({method:'subscribeNewToken'});pumpWatch();SRC['lp:sol']={ok:true,at:Date.now()}};
    pumpWS.onmessage=e=>{let d;try{d=JSON.parse(e.data)}catch(x){return}if(!d||!d.mint||(d.pool&&d.pool!=='pump'))return;
      SRC['lp:sol']={ok:true,at:Date.now()};
      if((d.txType==='create'&&+d.solAmount>0)||d.txType==='buy'||d.txType==='sell'){const sol=PX.sol||0;
        const tr={id:'s'+(d.signature||Math.random()),t:Date.now(),buy:d.txType!=='sell',price:d.marketCapSol*sol/1e9,usd:(+d.solAmount||0)*sol,amt:+(d.tokenAmount||d.initialBuy)||0,who:d.traderPublicKey,tx:d.signature};
        const a=PTR[d.mint]=PTR[d.mint]||[];a.unshift(tr);if(a.length>400)a.length=400;
        if(TK&&TK.alive&&TK.ch==='sol'&&TK.addr===d.mint&&TK.src&&TK.src.kind==='pump'||TK&&TK.alive&&TK.ch==='sol'&&TK.addr===d.mint&&TK.src&&TK.src.kind==='gecko')addTrades(TK,[tr],false)}
      if(d.txType==='create'){if(PUMP.some(t=>t.addr===d.mint))return;
        PUMP.unshift({sym:d.symbol||'?',name:d.name||'',addr:d.mint,uri:d.uri||'',curve:d.bondingCurveKey||'',mcSol:d.marketCapSol,mc0:d.marketCapSol,vSol:d.vSolInBondingCurve,created:Date.now(),by:d.traderPublicKey,vol:d.solAmount||0,tx:1,buys:1,sells:0});
        if(PUMP.length>80)PUMP.length=80;pumpWatch();pumpPaint();return}
      if(d.txType==='buy'||d.txType==='sell'){const t=PUMP.find(x=>x.addr===d.mint);if(!t)return;
        t.mcSol=d.marketCapSol;t.vSol=d.vSolInBondingCurve;t.vol=(t.vol||0)+(+d.solAmount||0);t.tx=(t.tx||0)+1;t[d.txType==='buy'?'buys':'sells']=(t[d.txType==='buy'?'buys':'sells']||0)+1;t.last=Date.now();pumpPaint()}};
    pumpWS.onerror=()=>{SRC['lp:sol']={ok:false,at:Date.now(),err:'WebSocket error'}};
    pumpWS.onclose=()=>setTimeout(pumpStart,5000);
  }
  async function pumpNew(){
    pumpStart();const {sol}=await px();
    PUMP.slice(0,20).forEach(t=>{if(t.uri&&!(t.uri in pumpMeta)){pumpMeta[t.uri]='';ipfsJson(t.uri).then(m=>{pumpMeta[t.uri]=m&&m.image||''}).catch(()=>{})}});
    return PUMP.map(t=>{const mc=t.mcSol&&sol?t.mcSol*sol:null;
      // pump.fun curve: graduates near 115 SOL of virtual reserves (starts at 30)
      const prog=t.vSol?Math.max(0,Math.min(100,(t.vSol-30)/85*100)):null;
      return {sym:t.sym,name:t.name,addr:t.addr,img:ipfs(pumpMeta[t.uri]||''),price:mc?mc/1e9:null,ch24:t.mc0&&t.mcSol?(t.mcSol/t.mc0-1)*100:null,vol:sol?(t.vol||0)*sol:null,liq:t.vSol&&sol?(t.vSol-30)*sol:null,mcap:mc,fdv:false,
        created:t.created,dex:'pump.fun',tx:t.tx||null,traders:null,curve:true,prog,url:'https://pump.fun/coin/'+t.addr}});
  }
  // repaint whatever is on screen when a feed has news
  let newTick=0;
  async function onNew(k){
    const now=Date.now();if(now-newTick<1200)return;newTick=now;
    const base=CUR.split('/')[0],arg=CUR.split('/')[1];
    if(base==='radar'&&R.chain===k&&R.sort==='newest')fillRadar(true);
    if(base==='chains'&&!arg)fillChains();
    if(base==='chains'&&chainKey(arg)===k){const rows=await newest(k).catch(()=>null);const el=$('#lvNew');if(el&&rows)el.innerHTML=rows.length?rows.slice(0,8).map(catRow).join(''):pumpWait();if(state.sort==='new')fillBoard(k)}
    if((base==='trade'||(base==='wallet'&&state.wallet==='trade'))&&state.tchain===k&&state.sort==='new'){await loadBoard(k,'new').catch(()=>{});const tb=$('#tbody');if(tb)tb.innerHTML=tradeBody()}
  }
  const pumpWait=()=>`<p class="muted" style="font-size:13px">Listening for new pump.fun launches… new tokens appear here the second they are created.</p>`;
  setInterval(()=>{const b=CUR.split('/')[0],a=CUR.split('/')[1];const k=b==='radar'?R.chain:b==='chains'?chainKey(a):(b==='trade'||b==='wallet')&&state.sort==='new'?state.tchain:null;
    if(b==='chains'&&!a)fillChains();else if(k&&LP[k]&&k!=='sol'){NEWC[k]=null;onNew(k)}},20000);

  /* ---------- All chains page: live block heights and the newest launch per chain ---------- */
  async function fillChains(){
    if(CUR!=='chains')return;
    ['ely','base','rh','sol',...XRO].forEach(async k=>{
      const pill=$(`[data-chst="${k}"]`),blk=$(`[data-chblk="${k}"]`);
      try{const s=await status(k);if(pill){pill.className='lv-pill ok';pill.innerHTML='<i></i>Online'}if(blk)blk.textContent=(k==='sol'?'Slot ':'Block ')+s.block.toLocaleString('en-US')}
      catch(e){if(pill){pill.className='lv-pill bad';pill.innerHTML='<i></i>Unreachable'}}
      try{const L=await newest(k);const t=L&&L[0];const a=$(`[data-chlp="${k}"]`),b=$(`[data-chlps="${k}"]`);
        if(a){a.innerHTML=t?`${avatar(t.sym,t.img,18)} $${esc(t.sym)}`:(k==='sol'?'Listening…':'—');if(t){a.dataset.tok=t.addr;a.dataset.tch=k}}if(b)b.textContent=t?`${ago(t.created)} · ${t.dex}`:LP[k]}
      catch(e){const b=$(`[data-chlps="${k}"]`);if(b)b.textContent=LP[k]+' unreachable'}
    });
  }

  /* ---------- Pons Advisor: real checks (on-chain Pons history + GoPlus security scan) ---------- */
  let CHK='token';
  // all Pons launches matching a topic filter, scanning the chain in 10M-block windows (RPC limit)
  async function ponsLogs(topics){
    const head=parseInt(await rpc('rh','eth_blockNumber',[],3000),16);const W=9999000,ranges=[];
    for(let hi=head;hi>PONS_START;hi-=W)ranges.push([Math.max(PONS_START,hi-W+1),hi]);
    const out=[];for(let i=0;i<ranges.length;i+=4){const part=await Promise.all(ranges.slice(i,i+4).map(([a,b])=>call1(RPC.rh,'eth_getLogs',[{address:PONS_F,fromBlock:'0x'+a.toString(16),toBlock:'0x'+b.toString(16),topics}],'rpc:rh').catch(()=>null)));
      part.forEach(x=>{if(x)out.push(...x)});if(topics[1]&&out.length)break}
    const when=await rhTime(head);
    return out.map(l=>({token:'0x'+l.topics[1].slice(26),curve:'0x'+l.topics[2].slice(26),by:'0x'+l.topics[3].slice(26),block:parseInt(l.blockNumber,16),created:when(parseInt(l.blockNumber,16))})).sort((a,b)=>b.created-a.created);
  }
  const gp=(path)=>j('https://api.gopluslabs.io/api/v1/'+path,null,60000,'goplus');
  const sig=(lvl,t,d)=>`<div class="lv-cap"><span class="${lvl==='ok'?'y':'n'}" style="${lvl==='bad'?'color:#d4683a':lvl==='warn'?'color:hsl(var(--gold))':''}">${lvl==='ok'?I('check'):I('alert')}</span><b>${t}</b><span class="muted">${d}</span></div>`;
  async function runCheck(v){
    const out=$('#chkOut');if(!out)return;v=v.toLowerCase();
    if(!/^0x[0-9a-f]{40}$/.test(v)){out.innerHTML=`<div class="note" style="margin-top:12px">${I('alert')}<span>Paste a full 0x… address (42 characters).</span></div>`;return}
    out.innerHTML='<div class="lv-skel" style="margin-top:14px"></div><div class="lv-skel"></div><p class="fine">Reading Pons history on the Robinhood Chain RPC and asking GoPlus…</p>';
    try{
      if(CHK==='wallet'){
        const [hist,sec]=await Promise.all([ponsLogs([PONS_T,null,null,pad(v)]),gp(`address_security/${v}?chain_id=4663`).catch(()=>null)]);
        const nm=await names(RPC.rh,hist.slice(0,12).map(h=>h.token));const s=sec&&sec.result||{};
        const bad=Object.entries(s).filter(([k,x])=>x==='1'&&k!=='contract_address').map(([k])=>k.replace(/_/g,' '));
        out.innerHTML=`<div class="card" style="margin-top:16px;padding:18px"><div class="eyebrow">Wallet check · live</div>
          ${sig(bad.length?'bad':'ok','GoPlus address scan',sec?(bad.length?'Flagged: '+esc(bad.join(', ')):'No malicious-address flags'):'GoPlus did not answer')}
          ${sig(hist.length>20?'warn':'ok','Pons launches by this wallet',hist.length?`${hist.length} token${hist.length>1?'s':''} launched, last ${ago(hist[0].created)}${hist.length>20?': a serial launcher':''}`:'No Pons launches from this wallet')}
          ${sig(s.contract_address==='1'?'warn':'ok','Address type',s.contract_address==='1'?'A contract, not a wallet':'Externally owned wallet')}
          ${hist.length?`<div class="eyebrow" style="margin-top:14px">Latest launches</div>${hist.slice(0,12).map(h=>`<div class="lv-srcrow"><div><b>$${esc(nm(h.token)[1])}</b><small>${esc(nm(h.token)[0])}</small></div><span class="mono muted">${short(h.token)}</span><span class="mono muted">${ago(h.created)}</span></div>`).join('')}`:''}
          <p class="fine">Sources: Pons factory events on rpc.mainnet.chain.robinhood.com · GoPlus address_security (chain 4663) · read ${time(Date.now())}</p></div>`;
        return;
      }
      const [launch,sec,{eth}]=await Promise.all([ponsLogs([PONS_T,pad(v)]),gp(`token_security/4663?contract_addresses=${v}`).catch(()=>null),px()]);
      const L=launch[0];const s=sec&&sec.result&&(sec.result[v]||Object.values(sec.result)[0])||null;
      const nm=await names(RPC.rh,[v]);const [name,sym]=nm(v);
      const hist=L?await ponsLogs([PONS_T,null,null,pad(L.by)]):[];
      const m=await dexs('robinhood',[v]);const p=m[v];const c=!p&&L?(await curves([L.curve]))[0]:null;
      const price=p?+p.priceUsd:c&&eth?c.pEth*eth:null,mcap=p?(p.marketCap||p.fdv):price?price*1e9:null,liq=p?p.liquidity&&p.liquidity.usd:c&&c.raised!=null&&eth?c.raised*eth:null;
      const yes=k=>s&&s[k]==='1',pct=k=>s&&s[k]!=null&&s[k]!==''?(+s[k]*100):null;
      const top=s&&Array.isArray(s.holders)?s.holders.slice(0,10).reduce((a,h)=>a+(+h.percent||0),0)*100:null;
      out.innerHTML=`<div class="card" style="margin-top:16px;padding:18px"><div class="eyebrow">Token check · live</div>
        <div class="lv-st-head" style="margin:10px 0 6px">${avatar(sym,p&&p.info&&p.info.imageUrl,34)}<div><b>$${esc(sym)} <small class="muted" style="font-weight:400">${esc(name)}</small></b><small>${v}</small></div>
          <span class="lv-pill ${L?'ok':'bad'}" style="margin-left:auto"><i></i>${L?(p?'Graduated · DEX':'On Pons curve'+(c&&c.prog!=null?' · '+c.prog.toFixed(1)+'%':'')):'Not a Pons launch'}</span></div>
        <div class="lv-kpis"><div><span>PRICE</span><b>${fp(price)}</b></div><div><span>MCAP</span><b>${mcap?fm(mcap):'n/a'}</b></div><div><span>${p?'LIQUIDITY':'RAISED'}</span><b>${liq?fm(liq):'n/a'}</b></div></div>
        ${L?sig(hist.length>20?'warn':'ok','Deployer history',`${short(L.by)} launched ${hist.length} Pons token${hist.length>1?'s':''}${hist.length>20?': a serial launcher, most such tokens go to zero':''}. This one ${ago(L.created)}.`):sig('warn','Pons launch','This address was not created by the Pons factory')}
        ${s?[
          sig(yes('is_honeypot')?'bad':'ok','Honeypot',yes('is_honeypot')?'Buying works but selling fails':'Sells go through in simulation'),
          sig((pct('buy_tax')||0)>10||(pct('sell_tax')||0)>10?'bad':(pct('buy_tax')||0)>0||(pct('sell_tax')||0)>0?'warn':'ok','Taxes',`Buy ${pct('buy_tax')==null?'n/a':pct('buy_tax').toFixed(1)+'%'} · sell ${pct('sell_tax')==null?'n/a':pct('sell_tax').toFixed(1)+'%'}`),
          sig(yes('is_mintable')?'bad':'ok','Mint',yes('is_mintable')?'More tokens can be minted':'Supply is fixed'),
          sig(yes('hidden_owner')||yes('can_take_back_ownership')||yes('owner_change_balance')?'bad':'ok','Owner powers',yes('owner_change_balance')?'The owner can change balances':yes('hidden_owner')?'Hidden owner':yes('can_take_back_ownership')?'Ownership can be reclaimed':'No hidden owner or balance control'),
          sig(s.is_open_source==='1'?'ok':'warn','Source code',s.is_open_source==='1'?'Verified source':'Source not verified'),
          sig(top!=null&&top>50?'warn':'ok','Holders',`${s.holder_count?(+s.holder_count).toLocaleString('en-US')+' holders':'Holder count n/a'}${top!=null?` · top 10 hold ${top.toFixed(1)}% (incl. curve/pool)`:''}`)
        ].join(''):sig('warn','GoPlus scan','GoPlus has not indexed this token yet (common for minutes-old tokens). Run again shortly.')}
        <p class="fine">Sources: Pons factory and bonding curve on rpc.mainnet.chain.robinhood.com · GoPlus token_security (chain 4663)${p?' · DexScreener':''} · read ${time(Date.now())}. Unknown is not safe.</p></div>`;
    }catch(e){out.innerHTML=`<div class="note" style="margin-top:12px">${I('alert')}<span>The check could not finish: ${esc(e.message||'network error')}. Nothing is shown rather than a guess.</span></div>`}
  }
  document.addEventListener('click',e=>{const b=e.target.closest('#chkTabs button');if(!b)return;CHK=b.dataset.k;$$('#chkTabs button').forEach(x=>x.classList.toggle('on',x===b));
    const lab=$('#chkLbl');if(lab)lab.textContent=CHK==='wallet'?'Wallet address':'Token contract address';const o=$('#chkOut');if(o)o.innerHTML='';const i=$('#chkIn');if(i)i.focus()});
