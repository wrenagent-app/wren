/* CMDS:START */
  /* ---------- Terminal without the AI: built-in commands over the live data layer ----------
     Used when nobody is signed in, or when the server has no AI key. Answers come from the same sources as the
     rest of the app (launchpads, GeckoTerminal, DexScreener, the honeypot screen); nothing is made up and nothing
     here can trade. */
  const CMD=(()=>{
    const X=LIVE.x;
    const CHW={base:'base',robinhood:'rh',rh:'rh',hood:'rh',solana:'sol',sol:'sol',elysium:'ely',ely:'ely',hyperevm:'hyp',hyperliquid:'hyp',hyp:'hyp',hype:'hyp',bnb:'bnb',bsc:'bnb',binance:'bnb',ethereum:'eth',mainnet:'eth',arbitrum:'arb',polygon:'poly',matic:'poly',avalanche:'avax',avax:'avax',optimism:'op'};
    const DSCH={base:'base',robinhood:'rh',solana:'sol',hyperevm:'hyp',bsc:'bnb',ethereum:'eth',arbitrum:'arb',polygon:'poly',avalanche:'avax',optimism:'op'};
    const chainIn=q=>{for(const w of q.toLowerCase().split(/[^a-z]+/))if(CHW[w])return CHW[w];return null};
    const EVM=/0x[0-9a-fA-F]{40}/,SOL=/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;
    const cb=k=>`<span class="badge c-${CH[k].cls}" style="font-size:10px;padding:1px 6px">${ci(k,12)}${CH[k].n}</span>`;
    const row=r=>`<a class="cmd-row" href="#/token/${r.ch}/${esc(r.addr)}">${LIVE.avatar(r.sym,r.img,26)}<span class="cmd-nm"><b>$${esc(r.sym||'?')}</b><small>${r.dup?`<span class="mono">${esc(String(r.addr).slice(0,6)+'…'+String(r.addr).slice(-4))}</span> · `:''}${esc(r.name||'')}</small></span>
      ${r.price?`<span class="cmd-num"><b>${fp(r.price)}</b><small class="${(r.ch24||0)>=0?'up':'dn'}">${r.ch24!=null?((r.ch24>=0?'+':'')+(+r.ch24).toFixed(1)+'%'):''}</small></span>`
        :`<span class="cmd-num"><b>No price yet</b><small>${r.created?'launched '+X.ago(r.created):'just launched'}</small></span>`}
      <span class="cmd-num hide-m"><b>${r.liq?fm(r.liq):r.mcap?fm(r.mcap):'n/a'}</b><small>${r.mcap&&!r.liq?'mcap':'liquidity'}</small></span></a>`;
    // tokens that share a symbol (copycat launches are common) show a short address so they can be told apart
    const list=L=>{const n={},s=r=>(r.sym||'').toLowerCase();L.forEach(r=>n[s(r)]=(n[s(r)]||0)+1);return `<div class="cmd-list">${L.map(r=>row(n[s(r)]>1?{...r,dup:1}:r)).join('')}</div>`};
    const box=(title,body,foot)=>`<div class="cmd-out"><div class="eyebrow">${title}</div>${body}${foot?`<p class="fine">${foot}</p>`:''}</div>`;
    const AIOFF='The AI is not switched on for this server yet, so I answer with built-in commands for now.';
    function help(intro,more){
      const ex=[['new base','Newest launches on a chain, screened for honeypots'],['trending solana','What is moving on a chain right now'],['check 0x…','Honeypot check, price and liquidity for any token address'],['price AERO','Find a token by name or symbol across every chain'],['radar','Open Token Radar: new tokens on every chain']];
      return box('Built-in commands',`${intro?`<p>${intro}</p>`:''}${more||''}<div class="cmd-help">${ex.map(([c,d])=>`<button class="cmd-ex" data-ask="${esc(c)}"><code>${esc(c)}</code><span>${d}</span></button>`).join('')}</div>`,
        'Chains: base, robinhood, solana, elysium, hyperevm, bnb, ethereum, arbitrum, polygon, avalanche, optimism. Every list is screened: tokens flagged as honeypots are left out.');
    }
    async function newest(k){
      if(!X.LP[k]){const rows=(await X.pools(k,'new_pools',1)).slice(0,8);return box(`Newest pools on ${CH[k].n} · GeckoTerminal · live`,rows.length?list(rows.map(r=>({...r,ch:k}))):'<p>No new pools returned. Try again in a few seconds.</p>','Brand-new pools are the riskiest: check before you buy.')}
      const rows=(await X.newest(k)||[]).slice(0,8);
      return box(`Newest on ${CH[k].n} · ${esc(X.LP[k])} · live`,rows.length?list(rows.map(r=>({...r,ch:k}))):'<p>No new launches have arrived yet. Try again in a few seconds.</p>',
        `Read straight from ${esc(X.LP[k])}. Brand-new tokens are the riskiest: check before you buy.`);
    }
    async function trending(k){
      const raw=(await X.pools(k,'trending_pools',1)||[]).map(r=>({...r,ch:k}));
      const rows=X.screen(k,raw).slice(0,8);
      return box(`Trending on ${CH[k].n} · GeckoTerminal · live`,rows.length?list(rows):'<p>No trending pools came back. Try again shortly.</p>','Trending means trading activity, not quality.');
    }
    const fromDs=p=>({sym:p.baseToken.symbol,name:p.baseToken.name,addr:p.chainId==='solana'?p.baseToken.address:String(p.baseToken.address).toLowerCase(),img:p.info&&p.info.imageUrl||'',price:+p.priceUsd||null,ch24:p.priceChange&&p.priceChange.h24,liq:p.liquidity&&p.liquidity.usd,mcap:p.marketCap||p.fdv,created:p.pairCreatedAt,ch:DSCH[p.chainId]});
    const best=L=>{const m={};L.forEach(r=>{const k=r.ch+':'+r.addr;if(!m[k]||(r.liq||0)>(m[k].liq||0))m[k]=r});return Object.values(m)};
    async function price(q){
      const d=await X.j('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(q),null,30000,'dexscreener');
      let L=best((d.pairs||[]).filter(p=>DSCH[p.chainId]).map(fromDs));
      const by={};L.forEach(r=>(by[r.ch]=by[r.ch]||[]).push(r));L=Object.entries(by).flatMap(([c,rows])=>X.screen(c,rows));
      const ql=q.toLowerCase().replace(/^\$/,'');
      const named=L.filter(r=>(r.sym||'').toLowerCase().includes(ql)||(r.name||'').toLowerCase().includes(ql));if(named.length)L=named;   // drop pairs that only matched on the quote side
      L.sort((a,b)=>((b.sym||'').toLowerCase()===ql)-((a.sym||'').toLowerCase()===ql)||(b.liq||0)-(a.liq||0));
      return box(`“${esc(q)}” across chains · DexScreener · live`,L.length?list(L.slice(0,6)):`<p>No token matches “${esc(q)}”. Try the symbol, or paste the contract address.</p>`,
        'Anyone can launch a token with any name. Only the contract address identifies a token.');
    }
    async function verdict(ch,a){
      X.want(ch,a,true);
      for(let i=0;i<50;i++){const s=X.secOf(ch,a);if(s&&s.v!=='pend')return s;await new Promise(r=>setTimeout(r,500))}
      return X.secOf(ch,a)||null;
    }
    async function check(a,hint){
      const sol=!/^0x/.test(a);let info=null,ch=sol?'sol':hint;
      try{const d=await X.j('https://api.dexscreener.com/latest/dex/tokens/'+a,null,30000,'dexscreener');
        const L=best((d.pairs||[]).filter(p=>DSCH[p.chainId]&&(sol?p.baseToken.address===a:String(p.baseToken.address).toLowerCase()===a.toLowerCase())).map(fromDs)).filter(r=>!ch||r.ch===ch).sort((x,y)=>(y.liq||0)-(x.liq||0));
        if(L[0]){info=L[0];ch=info.ch}}catch(e){}
      if(!info&&!sol&&(!ch||ch==='ely')){try{const t=await X.j(X.MON+'/api/tokens/'+a.toLowerCase(),null,30000,'montra');const x=t&&(t.token||t);if(x&&x.address){info={sym:x.symbol,name:x.name,addr:a.toLowerCase(),img:x.imageUrl||'',price:x.priceUsd,ch24:x.change24hPct,mcap:x.marketCapUsd,ch:'ely'};ch='ely'}}catch(e){}}
      if(!ch)return box('Token check',`<p>No trading pair found for <span class="mono">${esc(X.short(a))}</span> on any chain yet. It may be brand new or still on a bonding curve.</p><div class="chips">${['base','rh','ely'].map(c=>`<a class="btn ghost sm" href="#/token/${c}/${esc(a)}">${ci(c,14)}Open on ${CH[c].n}</a>`).join('')}</div>`,'Tip: add the chain, for example “check 0x… robinhood”.');
      const addr=sol?a:a.toLowerCase();const s=await verdict(ch,addr);
      const v=!s?['warn','Not checked yet','The scanners did not answer in time. Open the token page to keep watching.']
        :s.v==='hp'?['bad','Honeypot',s.why+(s.src?' · '+s.src:'')]:s.v==='ok'?['ok','Honeypot check passed',s.why+(s.src?' · '+s.src:'')]
        :s.v==='na'?['warn','Not scannable',s.why]:['warn','Unknown',s.why||'No verdict yet'];
      const head=info?`<div class="cmd-list">${row(info)}</div>`:`<p class="mono">${esc(addr)} ${cb(ch)}</p>`;
      return box(`Token check · ${CH[ch].n} · live`,head+`<div class="cmd-verdict ${v[0]}"><b>${v[0]==='ok'?I('check'):I('alert')}${esc(v[1])}</b><span>${esc(v[2])}</span></div>
        <div class="chips"><a class="btn light sm" href="#/token/${ch}/${esc(addr)}">Open token page</a>${ch==='rh'&&!sol?`<a class="btn ghost sm" href="#/check">${I('shield')}Pons Advisor</a>`:''}</div>`,
        'An automated screen, not a guarantee. A token with no flags can still lose value. Not financial advice.');
    }
    async function answer(v,aiOn){
      const q=v.trim(),l=q.toLowerCase(),k=chainIn(q);
      const evm=q.match(EVM),sol=!evm&&q.match(SOL);
      if(/^(help|\?|commands?)$|what can you do|how do i use/.test(l))return help(aiOn?'':AIOFF);
      if(evm||sol)return check((evm||sol)[0],k);
      if(/\b(check|safe|honeypot|scam|rug)\b/.test(l))return box('Token check','<p>Paste the contract address, for example <code>check 0x…</code>. I will run the honeypot screen and show price and liquidity.</p>');
      if(/\b(new|newest|latest|launch|launches|launched)\b/.test(l))return newest(k||(chainSel!=='all'?chainSel:'base'));
      if(/\b(trending|moving|hot|hottest|popular|pumping|gainers?|top|research|movers?)\b/.test(l))return trending(k||(chainSel!=='all'?chainSel:'base'));
      if(/\b(watchlist|watching|watched)\b/.test(l)){go('watchlist');return box('Watchlist','<p>Opened your watchlist.</p>')}
      if(/\bradar\b/.test(l)){go('radar');return box('Token Radar','<p>Opened Token Radar: new tokens on every chain in one view.</p>')}
      if(/\b(health|healthy|status)\b/.test(l)&&k){go('chains/'+k);return box(CH[k].n,`<p>Opened the ${CH[k].n} page: live block, gas and data-source status are at the top.</p>`)}
      if(/\b(wallet|balance|portfolio|swap|buy|sell|dca|recurring|send|stake|staking|trade)\b/.test(l))
        return box('Wallet actions',`<p>Trading from the ${N} app wallet is not switched on yet: signing is off on the hosted server, so nothing can be bought, sold or sent from here. You can still check any token before trading it where you already trade.</p><div class="chips"><a class="btn ghost sm" href="#/wallet">${I('wallet')}Wallet page</a><a class="btn ghost sm" href="#/markets">${I('bars')}Markets</a></div>`);
      const cmp=l.match(/compare\s+\$?([a-z0-9]+)\s+(?:and|vs\.?|with)\s+\$?([a-z0-9]+)/);
      if(cmp){const [a,b]=await Promise.all([price(cmp[1]),price(cmp[2])]);return a+b}
      const pm=q.match(/^(?:price|p|find|search|token)\s+(?:of\s+)?\$?(.{2,40})$/i)||q.match(/^\$([A-Za-z0-9]{2,20})$/)||q.match(/price of \$?([A-Za-z0-9]{2,20})/i);
      if(pm)return price(pm[1].trim());
      if(/^[A-Za-z0-9]{2,12}$/.test(q))return price(q);
      return aiOn?help('I could not match that to a command. Sign in and the AI answers questions in plain language.','<div class="chips"><button class="btn light sm" data-signin>Sign in to ask the AI</button></div>'):help(`${AIOFF} I could not match that to a command.`);
    }
    // ask(): built-in answers, rendered as safe HTML built from escaped parts
    function run(v,aiOn){
      state.term='chat';if(CUR!=='terminal')CUR='terminal';
      state.msgs.push({r:'u',t:v},{r:'a',t:'…'});rerender();scrollTo(0,document.body.scrollHeight);
      const out=state.msgs[state.msgs.length-1];
      answer(v,aiOn).catch(e=>box('Something went wrong',`<p>A data source did not answer (${esc(e.message||String(e))}). Try again in a moment.</p>`))
        .then(h=>{out.h=h;out.t=h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,600);if(CUR==='terminal')rerender();scrollTo(0,document.body.scrollHeight)});
    }
    return {run};
  })();
  ask=function(v){CMD.run(v,false)};
/* CMDS:END */
