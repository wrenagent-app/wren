  /* ---------- honeypot screen: a token flagged as a honeypot never reaches a live list ----------
     Base and Robinhood Chain: GoPlus token_security (static checks + buy/sell simulation), honeypot.is sell simulation as a
     second opinion on Base. Solana: the mint account read from the RPC (freeze authority, non-transferable, permanent delegate,
     transfer hook, transfer fee). Elysium and HyperEVM: no scanner covers them, so their tokens are marked "not scannable". */
  const MAJOR=new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB','2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo','So11111111111111111111111111111111111111112',
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913','0x4200000000000000000000000000000000000006','0xfde4c96c8593536e31f229ea8f37b2ada2699bb2','0x50c5725949a6f0c72e6c4a641f24049a917db0cb']);
  const GPID={base:'8453',rh:'4663'};
  let SEC={};try{SEC=JSON.parse(localStorage.getItem('wren.sec')||'{}')}catch(e){}
  const secKey=(ch,a)=>ch+':'+(ch==='sol'?a:String(a).toLowerCase());
  const secOf=(ch,a)=>a?SEC[secKey(ch,a)]:null;
  const HIDS={};let secSave=0,secPaint=null;
  function secSet(ch,a,v){const k=secKey(ch,a),old=SEC[k];SEC[k]=Object.assign(v,{at:Date.now()});
    if(Date.now()-secSave>4000){secSave=Date.now();try{const keep={};Object.entries(SEC).filter(([,x])=>x.v!=='pend').slice(-1500).forEach(([kk,x])=>keep[kk]=x);localStorage.setItem('wren.sec',JSON.stringify(keep))}catch(e){}}
    if(!old||old.v!==v.v){clearTimeout(secPaint);secPaint=setTimeout(secRepaint,2500)}}
  // GoPlus fields -> verdict
  function judgeEvm(r){
    if(!r||!Object.keys(r).length)return null;
    const t=x=>x==null||x===''?null:+x,why=[];
    if(r.is_honeypot==='1')why.push('Sells fail in simulation');
    if(r.cannot_sell_all==='1')why.push('Holders cannot sell their whole balance');
    if((t(r.sell_tax)||0)>=.5)why.push('Sell tax '+Math.round(t(r.sell_tax)*100)+'%');
    if((t(r.buy_tax)||0)>=.5)why.push('Buy tax '+Math.round(t(r.buy_tax)*100)+'%');
    if(r.owner_change_balance==='1')why.push('Owner can rewrite balances');
    if(r.honeypot_with_same_creator==='1')why.push('Deployer launched honeypots before');
    if(why.length)return {v:'hp',why:why.join(' · '),src:'GoPlus'};
    return {v:'ok',why:r.is_honeypot==='0'?'Buy and sell simulated, no honeypot signs':'Static checks clean; sell not simulated yet (no pool)',src:'GoPlus',sim:r.is_honeypot==='0'};
  }
  const Q=[],QS=new Set();let qBusy=false,qPause=0;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  function want(ch,a,first){
    if(!a||/^0x0{40}$/i.test(a))return;   // the zero address (placeholder contract) is not a token: nothing to scan
    const k=secKey(ch,a),s=SEC[k];
    if(MAJOR.has(ch==='sol'?a:String(a).toLowerCase())){if(!s)SEC[k]={v:'ok',why:'Major asset',src:'allowlist',at:Date.now()};return}
    if(s&&Date.now()-s.at<(s.v==='pend'?12e4:s.v==='na'?864e5:18e5))return;   // verdicts expire: a deployer can revoke (or add) powers later
    if(!GPID[ch]&&!SIMCH[ch]&&ch!=='sol'){SEC[k]={v:'na',why:`No honeypot scanner covers ${CH[ch]?CH[ch].n:'this chain'} yet`,src:'',at:Date.now()};return}
    if(ch==='sol'){solQ.add(a);if(first){clearTimeout(solT);solT=null}if(!solT)solT=setTimeout(()=>{solT=null;solFlush()},first?50:400);return}
    if(QS.has(k)){if(first){const i=Q.findIndex(x=>secKey(x[0],x[1])===k);if(i>0)Q.unshift(Q.splice(i,1)[0])}return}
    QS.add(k);first?Q.unshift([ch,a]):Q.push([ch,a]);runQ();
  }
  async function runQ(){
    if(qBusy)return;qBusy=true;
    while(Q.length){if(Date.now()<qPause)await sleep(qPause-Date.now());const [ch,a]=Q.shift();
      try{await (GPID[ch]?scanEvm(ch,a):simScan(ch,a))}catch(e){}QS.delete(secKey(ch,a));await sleep(600)}
    qBusy=false;
  }
  async function scanEvm(ch,a){
    let d=null;try{d=await fetch(`https://api.gopluslabs.io/api/v1/token_security/${GPID[ch]}?contract_addresses=${a}`).then(r=>r.json());SRC.goplus={ok:true,at:Date.now()}}
    catch(e){SRC.goplus={ok:false,at:Date.now(),err:'unreachable'}}
    if(d&&d.code!==1&&/limit|frequen/i.test(d.message||'')){qPause=Date.now()+20000;Q.push([ch,a]);return}
    const r=d&&d.result&&(d.result[String(a).toLowerCase()]||Object.values(d.result)[0]);
    let v=judgeEvm(r);
    if(ch==='base'&&(!v||!v.sim)){   // honeypot.is runs a real buy+sell on a fork
      try{const h=await j(`https://api.honeypot.is/v2/IsHoneypot?address=${a}&chainID=8453`,null,6e5,'honeypotis');
        if(h&&h.honeypotResult){const st=h.simulationResult||{};
          v=h.honeypotResult.isHoneypot?{v:'hp',why:'Sell fails in a live simulation'+(h.honeypotResult.honeypotReason?': '+h.honeypotResult.honeypotReason:''),src:'honeypot.is'}
           :(st.sellTax||0)>=50?{v:'hp',why:'Sell tax '+Math.round(st.sellTax)+'% in simulation',src:'honeypot.is'}
           :{v:'ok',why:`Buy and sell simulated (tax ${Math.round(st.buyTax||0)}% / ${Math.round(st.sellTax||0)}%)`,src:'honeypot.is'+(v?' + GoPlus':''),sim:true}}}catch(e){}
    }
    secSet(ch,a,v||{v:'pend',why:'Not indexed by the scanners yet: rechecked every 2 minutes',src:''});
  }
  /* Elysium and HyperEVM: no public scanner, so the app simulates the sell path itself on the chain RPC.
     1) Montra tokens are EIP-1167 clones of one launchpad template: same code for every token, no custom transfer logic.
     2) Any other token: find a real holder and the pool from recent Transfer logs, then eth_call transfer(holder -> pool).
        A sell moves tokens into the pool, so if that transfer reverts while a plain transfer works, sells are blocked. */
  const SIMCH={ely:1,hyp:1};
  const MONTRA_CLONE='0x363d3d373d3d3d363d7310b0292fb853966d3039d80bbef98b1a9507f55f5af43d82803e903d91602b57fd5bf3';
  const TRANSFER='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
  async function simScan(ch,a){
    const url=RPC[ch],c=(m,p)=>call1(url,m,p,'rpc:'+ch);a=String(a).toLowerCase();
    const code=await c('eth_getCode',[a,'latest']);
    if(!code||code==='0x'){secSet(ch,a,{v:'pend',why:'No contract code found at this address',src:''});return}
    if(code.toLowerCase()===MONTRA_CLONE){secSet(ch,a,{v:'ok',why:'Montra standard token: an exact clone of the launchpad template, so no custom transfer or sell code',src:'Elysium bytecode check',sim:true});return}
    const head=parseInt(await c('eth_blockNumber',[]),16);let logs=[];
    for(const span of [20000,4000,800]){try{logs=await c('eth_getLogs',[{address:a,topics:[TRANSFER],fromBlock:'0x'+Math.max(0,head-span).toString(16),toBlock:'0x'+head.toString(16)}]);if(logs&&logs.length)break}catch(e){}}
    if(!logs||!logs.length){secSet(ch,a,{v:'pend',why:'No recent transfers to simulate with: rechecked every 2 minutes',src:''});return}
    const cnt={},rec=[];logs.slice(-400).forEach(l=>{const f='0x'+l.topics[1].slice(26),t='0x'+l.topics[2].slice(26);cnt[f]=(cnt[f]||0)+1;cnt[t]=(cnt[t]||0)+1;rec.push(t)});
    const ZERO='0x0000000000000000000000000000000000000000',DEAD='0x000000000000000000000000000000000000dead';
    const pool=Object.entries(cnt).filter(([x])=>x!==ZERO&&x!==DEAD).sort((x,y)=>y[1]-x[1])[0][0];   // the busiest counterparty is the pool (or the v4 PoolManager)
    let holder=null,bal=0n;
    for(const h of [...new Set(rec.reverse())].filter(x=>x!==pool&&x!==ZERO&&x!==DEAD).slice(0,8)){
      const b=BigInt(await c('eth_call',[{to:a,data:'0x70a08231'+pad(h).slice(2)},'latest']).catch(()=>'0x0')||'0x0');if(b>0n){holder=h;bal=b;break}}
    if(!holder){secSet(ch,a,{v:'pend',why:'No holder with a balance found to simulate with',src:''});return}
    const amt=(bal/2n||1n).toString(16).padStart(64,'0');
    const sim=to=>c('eth_call',[{from:holder,to:a,data:'0xa9059cbb'+pad(to).slice(2)+amt},'latest']).then(r=>({ok:true,r}),e=>({ok:false,e:e.message}));
    const [toPool,toDead]=await Promise.all([sim(pool),sim(DEAD)]);
    const v=!toPool.ok&&toDead.ok?{v:'hp',why:'A holder can move tokens but not into the pool: sells revert in simulation',src:CH[ch].n+' RPC simulation'}
      :!toPool.ok&&!toDead.ok?{v:'hp',why:'Holders cannot transfer their tokens at all in simulation',src:CH[ch].n+' RPC simulation'}
      :{v:'ok',why:'A real holder’s transfer into the pool (the sell path) succeeds in simulation; taxes are not measured',src:CH[ch].n+' RPC simulation',sim:true};
    secSet(ch,a,v);
  }
  // Solana: mint accounts in batches of 10 (public RPC limit)
  const solQ=new Set();let solT=null;
  async function solFlush(){
    const L=[...solQ].slice(0,10);L.forEach(a=>solQ.delete(a));if(!L.length)return;   // public RPC: 10 accounts per call
    try{const r=await call1(RPC.sol,'getMultipleAccounts',[L,{encoding:'jsonParsed',commitment:'confirmed'}],'rpc:sol');
      (r&&r.value||[]).forEach((acc,i)=>{const a=L[i];const info=acc&&acc.data&&acc.data.parsed&&acc.data.parsed.info;
        if(!info){secSet('sol',a,{v:'pend',why:'Mint account not readable yet',src:''});return}
        const ext={};(info.extensions||[]).forEach(e=>ext[e.extension]=e.state||{});const why=[];
        if(info.freezeAuthority)why.push('Freeze authority is active: your tokens can be frozen');
        if('nonTransferable' in ext)why.push('Token cannot be transferred');
        if(ext.permanentDelegate&&ext.permanentDelegate.delegate)why.push('A permanent delegate can move or burn your tokens');
        if(ext.transferHook&&ext.transferHook.programId)why.push('Transfer hook program can block sells');
        const fee=ext.transferFeeConfig&&ext.transferFeeConfig.newerTransferFee;if(fee&&fee.transferFeeBasisPoints>=5000)why.push('Transfer fee '+fee.transferFeeBasisPoints/100+'%');
        if(ext.defaultAccountState&&ext.defaultAccountState.accountState==='frozen')why.push('New accounts start frozen');
        secSet('sol',a,why.length?{v:'hp',why:why.join(' · '),src:'Solana mint account'}:{v:'ok',why:'Freeze authority revoked, no transfer traps',src:'Solana mint account'})});
    }catch(e){}
    if(solQ.size&&!solT)solT=setTimeout(()=>{solT=null;solFlush()},250);
  }
  // drop honeypots from a list of rows (and queue the unknown ones for a scan)
  function screen(ch,rows){
    if(!Array.isArray(rows))return rows;const H=HIDS[ch]=HIDS[ch]||new Set();
    return rows.filter(r=>{if(!r||!r.addr)return true;want(ch,r.addr);const s=secOf(ch,r.addr);r.sec=s||{v:'pend',why:'Scanning…'};if(s&&s.v==='hp'){H.add(r.addr);return false}return true});
  }
  function secRepaint(){
    const b=CUR.split('/')[0],a=CUR.split('/')[1];
    if(b==='radar')fillRadar(true);
    else if(b==='chains'&&!a)fillChains();
    else if(b==='chains'&&chainKey(a)){const k=chainKey(a);(LP[k]?newest(k):pools(k,'new_pools',1)).then(rows=>{const el=$('#lvNew');if(el&&rows)el.innerHTML=rows.length?rows.slice(0,8).map(catRow).join(''):'<p class="muted">No launches returned.</p>'}).catch(()=>{});fillBoard(k)}
    else if(b==='trade'||(b==='wallet'&&state.wallet==='trade')){loadBoard(state.tchain,state.sort).then(()=>{const tb=$('#tbody');if(tb)tb.innerHTML=tradeBody()}).catch(()=>{})}
    else if(b==='token'&&TK)paintHead(TK),paintSide(TK);
  }
  const secTag=s=>!s?'':s.v==='ok'?'HP ✓':s.v==='na'?'HP n/a':s.v==='hp'?'HONEYPOT':'HP …';
