/* WATCH:START */
/* Watchlist: star any token, see it on one page with live price and honeypot status, and get an alert when a
   watched token is flagged as a honeypot or moves 20% or more. Stored in this browser only (no account needed).
   Alerts run while Wren is open in a tab or installed as an app; they are not push messages from a server. */
const WLIST=(()=>{
  P.star=P.star||'<path d="M11.5 2.8a.6.6 0 0 1 1 0l2.6 5.3 5.9.9a.6.6 0 0 1 .3 1l-4.3 4.2 1 5.8a.6.6 0 0 1-.8.6L12 17.9l-5.3 2.8a.6.6 0 0 1-.8-.6l1-5.8-4.3-4.2a.6.6 0 0 1 .3-1l5.9-.9Z"/>';
  P.bell=P.bell||'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>';
  const X=LIVE.x,KEY='wren.watch',AKEY='wren.watchAlerts',MOVE=20;
  const DSID={base:'base',rh:'robinhood',sol:'solana',hyp:'hyperevm',bnb:'bsc',eth:'ethereum',arb:'arbitrum',poly:'polygon',avax:'avalanche',op:'optimism'};
  const load=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){return []}};
  const save=L=>{try{localStorage.setItem(KEY,JSON.stringify(L.slice(0,100)))}catch(e){}};
  const id=(ch,a)=>ch+':'+(ch==='sol'?a:String(a).toLowerCase());
  const has=(ch,a)=>load().some(w=>id(w.ch,w.addr)===id(ch,a));
  const alertsOn=()=>{try{return localStorage.getItem(AKEY)==='1'}catch(e){return false}};
  function toggle(ch,a,info){
    let L=load();const k=id(ch,a);
    if(L.some(w=>id(w.ch,w.addr)===k)){L=L.filter(w=>id(w.ch,w.addr)!==k);save(L);toast('Removed from watchlist');return false}
    const i=info||{};L.unshift({ch,addr:ch==='sol'?a:String(a).toLowerCase(),sym:i.sym||'',name:i.name||'',img:i.img||'',p0:i.price||null,pA:i.price||null,at:Date.now(),v:null});
    save(L);toast('Added to watchlist');tick();return true;
  }
  // a token starred before its name loaded gets the name the next time its page paints
  const fill=(ch,a,i)=>{if(!i||!i.sym)return;const L=load(),w=L.find(x=>id(x.ch,x.addr)===id(ch,a));if(w&&!w.sym){w.sym=i.sym;w.name=i.name||'';if(!w.img)w.img=i.img||'';save(L)}};
  const btn=(ch,a,i)=>(fill(ch,a,i),`<button class="btn ghost wl-star${has(ch,a)?' on':''}" data-watch="${esc(ch)}|${esc(a)}" data-wsym="${esc(i&&i.sym||'')}" data-wname="${esc(i&&i.name||'')}" data-wimg="${esc(i&&i.img||'')}" data-wprice="${i&&i.price||''}" title="Watchlist">${I('star')}${has(ch,a)?'Watching':'Watch'}</button>`);

  // live prices: DexScreener for Base, Robinhood Chain, Solana and HyperEVM (30 addresses per call), Montra for Elysium
  async function prices(L){
    const out={},by={};L.forEach(w=>(by[w.ch]=by[w.ch]||[]).push(w.addr));
    await Promise.all(Object.entries(by).map(async([ch,addrs])=>{
      if(ch==='ely'){await Promise.all(addrs.map(a=>X.j(X.MON+'/api/tokens/'+a,null,60000,'montra').then(t=>{const x=t&&(t.token||t);if(x)out[id(ch,a)]={sym:x.symbol||x.ticker||'',name:x.name||'',price:+x.priceUsd||null,ch24:x.change24hPct,mcap:x.marketCapUsd,img:x.imageUrl}}).catch(()=>{})));return}
      if(!DSID[ch])return;
      for(let i=0;i<addrs.length;i+=30){try{const d=await X.j(`https://api.dexscreener.com/tokens/v1/${DSID[ch]}/${addrs.slice(i,i+30).join(',')}`,null,60000,'dexscreener');
        (Array.isArray(d)?d:[]).forEach(p=>{const k=id(ch,p.baseToken.address);if(!out[k]||(p.liquidity&&p.liquidity.usd||0)>(out[k].liq||0))out[k]={sym:p.baseToken.symbol,name:p.baseToken.name,price:+p.priceUsd||null,ch24:p.priceChange&&p.priceChange.h24,liq:p.liquidity&&p.liquidity.usd,mcap:p.marketCap||p.fdv,img:p.info&&p.info.imageUrl}})}catch(e){}}
    }));
    // a token no market lists yet (for example still on a bonding curve) gets its symbol and name from the token contract
    await Promise.all(L.filter(w=>!w.sym&&w.ch!=='sol'&&X.RPC[w.ch]&&!(out[id(w.ch,w.addr)]||{}).sym).slice(0,10).map(async w=>{
      try{const [sy,nm]=await Promise.all(['0x95d89b41','0x06fdde03'].map(d=>X.rpc(w.ch,'eth_call',[{to:w.addr,data:d},'latest'],600000).then(abiStr).catch(()=>'')));
        if(sy){const k=id(w.ch,w.addr);out[k]=Object.assign(out[k]||{},{sym:sy,name:nm||''})}}catch(e){}}));
    return out;
  }
  // decode an ABI string return value (or a bytes32 one, used by a few old tokens)
  function abiStr(h){h=String(h||'').replace(/^0x/,'');if(!h)return '';
    const dec=x=>{try{return decodeURIComponent(x.replace(/(00)+$/,'').replace(/../g,'%$&'))}catch(e){return ''}};
    if(h.length===64)return dec(h).replace(/[^\x20-\x7e]/g,'').trim().slice(0,32);
    const len=parseInt(h.slice(64,128),16);if(!(len>0&&len<=64))return '';
    return dec(h.slice(128,128+len*2)).replace(/[\u0000-\u001f]/g,'').trim().slice(0,32)}
  function notify(title,body,ch,a){
    toast(title);
    if(!alertsOn())return;
    try{if('Notification' in window&&Notification.permission==='granted'&&document.visibilityState!=='visible'){
      const n=new Notification(title,{body,icon:'brand/wren-icon-192.png',tag:id(ch,a)});n.onclick=()=>{focus();go('token/'+ch+'/'+a);n.close()}}}catch(e){}
  }
  let busy=false,last=0;
  async function tick(){
    const L=load();if(!L.length||busy)return;busy=true;last=Date.now();
    try{
      L.forEach(w=>X.want(w.ch,w.addr,false));
      const P=await prices(L);await new Promise(r=>setTimeout(r,4000));   // give the honeypot screen a moment
      const cur=load();let changed=false;
      cur.forEach(w=>{const p=P[id(w.ch,w.addr)],s=X.secOf(w.ch,w.addr);
        if(p&&!w.sym&&p.sym){w.sym=p.sym;w.name=p.name||'';changed=true}
        if(p&&p.price!==undefined){w.price=p.price;w.ch24=p.ch24;w.liq=p.liq;w.mcap=p.mcap;if(!w.img&&p.img)w.img=p.img;if(w.p0==null&&p.price){w.p0=p.price;w.pA=p.price}changed=true;
          if(w.pA&&p.price){const m=(p.price/w.pA-1)*100;if(Math.abs(m)>=MOVE){notify(`$${w.sym||'Token'} ${m>0?'up':'down'} ${Math.abs(m).toFixed(0)}%`,`Now ${fp(p.price)} on ${CH[w.ch]?CH[w.ch].n:w.ch}`,w.ch,w.addr);w.pA=p.price}}}
        if(s&&s.v!=='pend'&&s.v!==w.v){if(s.v==='hp'&&w.v!=='hp')notify(`$${w.sym||'Token'} flagged as a honeypot`,s.why,w.ch,w.addr);w.v=s.v;w.why=s.why;w.src=s.src;changed=true}});
      if(changed)save(cur);
      if(CUR==='watchlist')paint();
    }finally{busy=false}
  }
  setInterval(()=>{if(load().length&&(alertsOn()||CUR==='watchlist'))tick()},180000);

  const verdict=w=>w.v==='hp'?`<span class="wl-v bad">${I('alert')}Honeypot</span>`:w.v==='ok'?`<span class="wl-v ok">${I('check')}Passed</span>`:w.v==='na'?`<span class="wl-v">Not scannable</span>`:`<span class="wl-v">Checking…</span>`;
  const chg=w=>w.p0&&w.price?((w.price/w.p0-1)*100):null;
  function rowHtml(w){const c=chg(w);
    return `<div class="wl-row"><a class="wl-main" href="#/token/${w.ch}/${esc(w.addr)}">${LIVE.avatar(w.sym,w.img,34)}<span class="wl-nm"><b>$${esc(w.sym||'?')} <span class="badge c-${CH[w.ch]?CH[w.ch].cls:'hyp'}" style="font-size:10px;padding:1px 6px">${ci(w.ch,12)}${CH[w.ch]?CH[w.ch].n:'HyperEVM'}</span></b><small>${esc(w.name||'')} · <span class="mono">${esc(X.short(w.addr))}</span></small></span></a>
      <span class="wl-num"><b>${fp(w.price)}</b><small class="${(w.ch24||0)>=0?'up':'dn'}">${w.ch24!=null?((w.ch24>=0?'+':'')+(+w.ch24).toFixed(1)+'% 24h'):''}</small></span>
      <span class="wl-num hide-m"><b class="${c==null?'':c>=0?'up':'dn'}">${c==null?'n/a':(c>=0?'+':'')+c.toFixed(1)+'%'}</b><small>since added</small></span>
      ${verdict(w)}<button class="iconbtn" data-unwatch="${esc(w.ch)}|${esc(w.addr)}" title="Remove">${I('trash')}</button></div>`}
  function page(){
    const L=load(),on=alertsOn();
    const perm='Notification' in window?Notification.permission:'unsupported';
    return `<div class="page">${head('Markets','star','Watchlist','Tokens you are watching, with live price and honeypot status. Saved in this browser only, no account needed.',`<a class="btn ghost" href="#/markets">${I('search')}Find a token</a>`)}
      <div class="card wl-alerts"><div><b>${I('bell')}Alerts ${on?'on':'off'}</b><p class="muted">When a watched token is flagged as a honeypot, or its price moves ${MOVE}% or more. Alerts run while ${N} is open in a tab or installed as an app.${perm==='denied'?' Notifications are blocked in this browser, so alerts show inside the app only.':''}</p></div>
        <button class="btn ${on?'ghost':'light'}" id="wlAlerts">${on?'Turn off':'Turn on'}</button></div>
      <div class="card wl-list" id="wlList">${L.length?L.map(rowHtml).join(''):`<div class="panel empty"><span class="ib">${I('star')}</span><b>No tokens yet</b><p>Open any token and press <b>Watch</b>. It will show up here.</p><a class="btn light" href="#/markets">${I('search')}Find a token</a></div>`}</div>
      ${L.length?`<p class="fine">Prices: DexScreener and Montra. Honeypot status: the same screen as every list in ${N}, rechecked every 30 minutes. Automated checks, not financial advice.</p>`:''}</div>`;
  }
  function paint(){const el=$('#wlList');if(!el)return;const L=load();if(L.length)el.innerHTML=L.map(rowHtml).join('');else rerender()}
  document.addEventListener('click',async e=>{
    const w=e.target.closest('[data-watch]');
    if(w){e.preventDefault();e.stopPropagation();const [ch,a]=w.dataset.watch.split('|');
      if(location.hash.startsWith('#/token/')&&!decodeURIComponent(location.hash).toLowerCase().includes(String(a).toLowerCase()))return;   // a head left over from the previous token
      const on=toggle(ch,a,{sym:w.dataset.wsym,name:w.dataset.wname,img:w.dataset.wimg,price:+w.dataset.wprice||null});
      w.classList.toggle('on',on);w.innerHTML=I('star')+(on?'Watching':'Watch');return}
    const u=e.target.closest('[data-unwatch]');
    if(u){const [ch,a]=u.dataset.unwatch.split('|');save(load().filter(x=>id(x.ch,x.addr)!==id(ch,a)));if(CUR==='watchlist')rerender();return}
    if(e.target.closest('#wlAlerts')){
      if(alertsOn()){try{localStorage.setItem(AKEY,'0')}catch(er){}rerender();return}
      try{localStorage.setItem(AKEY,'1')}catch(er){}
      if('Notification' in window&&Notification.permission==='default'){try{await Notification.requestPermission()}catch(er){}}
      rerender();tick();
    }
  },true);
  ROUTES.watchlist=page;TITLES.watchlist=['MARKETS','Watchlist'];
  const _la=LIVE.after;LIVE.after=(b,a)=>{_la(b,a);if(b==='watchlist'&&Date.now()-last>20000)tick()};
  if(load().length&&alertsOn())setTimeout(tick,8000);
  return {btn,has,toggle,count:()=>load().length};
})();
/* WATCH:END */
