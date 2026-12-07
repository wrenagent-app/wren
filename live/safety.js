  /* ---------- honeypot screen: a token flagged as a honeypot never reaches a live list ----------
     Base, Robinhood Chain, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism: GoPlus token_security (static checks +
     buy/sell simulation), honeypot.is sell simulation as a second opinion on Base, BNB Chain and Ethereum. Solana: the mint account read from the RPC (freeze authority, non-transferable, permanent delegate,
     transfer hook, transfer fee). Elysium and HyperEVM: no scanner covers them, so the app simulates the sell path on the chain RPC and measures the sell tax. */
  const MAJOR=new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB','2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo','So11111111111111111111111111111111111111112',
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913','0x4200000000000000000000000000000000000006','0xfde4c96c8593536e31f229ea8f37b2ada2699bb2','0x50c5725949a6f0c72e6c4a641f24049a917db0cb']);
  const GPID={base:'8453',rh:'4663',bnb:'56',eth:'1',arb:'42161',poly:'137',avax:'43114',op:'10'};
  const HPIS={base:8453,bnb:56,eth:1};   // chains honeypot.is simulates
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
    const tax=t(r.sell_tax)==null?null:Math.round(t(r.sell_tax)*1000)/10;
    return {v:'ok',why:r.is_honeypot==='0'?'Buy and sell simulated, no honeypot signs':'Static checks clean; sell not simulated yet (no pool)',src:'GoPlus',sim:r.is_honeypot==='0',tax};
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
    if(HPIS[ch]&&(!v||!v.sim)){   // honeypot.is runs a real buy+sell on a fork
      try{const h=await j(`https://api.honeypot.is/v2/IsHoneypot?address=${a}&chainID=${HPIS[ch]}`,null,6e5,'honeypotis');
        if(h&&h.honeypotResult){const st=h.simulationResult||{};
          v=h.honeypotResult.isHoneypot?{v:'hp',why:'Sell fails in a live simulation'+(h.honeypotResult.honeypotReason?': '+h.honeypotResult.honeypotReason:''),src:'honeypot.is'}
           :(st.sellTax||0)>=50?{v:'hp',why:'Sell tax '+Math.round(st.sellTax)+'% in simulation',src:'honeypot.is'}
           :{v:'ok',why:`Buy and sell simulated (tax ${Math.round(st.buyTax||0)}% / ${Math.round(st.sellTax||0)}%)`,src:'honeypot.is'+(v?' + GoPlus':''),sim:true,tax:Math.round((st.sellTax||0)*10)/10}}}catch(e){}
    }
    secSet(ch,a,v||{v:'pend',why:'Not indexed by the scanners yet: rechecked every 2 minutes',src:''});
  }
  /* Elysium and HyperEVM: no public scanner, so the app simulates the sell path itself on the chain RPC.
     1) Montra tokens are EIP-1167 clones of one launchpad template: same code for every token, no custom transfer logic.
     2) Any other token: find a real holder and the pool from recent Transfer logs, then eth_call transfer(holder -> pool).
        A sell moves tokens into the pool, so if that transfer reverts while a plain transfer works, sells are blocked.
     3) Sell tax: the same transfer is run once more with SELL_PROBE placed on the holder's address (an eth_call state override,
        nothing is deployed). The probe reads the pool's balance, calls transfer(pool, amount) as the holder, reads it again,
        so tax = 1 - received / sent. Source: scripts/SellProbe.sol. A token that swaps its collected fees inside the sell
        can make the pool receive more than was sent; that is reported as 0%, so the figure is a lower bound. */
  const SIMCH={ely:1,hyp:1};
  const MONTRA_CLONE='0x363d3d373d3d3d363d7310b0292fb853966d3039d80bbef98b1a9507f55f5af43d82803e903d91602b57fd5bf3';
  const TRANSFER='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
  const SELL_PROBE='0x608060405234801561001057600080fd5b50600036606082808061002385826102eb565b925092509250600061003584846101b9565b9050600061004385306101b9565b9050600080866001600160a01b031663a9059cbb878760405160240161007e9291906001600160a01b03929092168252602082015260400190565b6040516020818303038152906040529060e01b6020820180516001600160e01b0383818316178352505050506040516100b79190610327565b6000604051808303816000865af19150503d80600081146100f4576040519150601f19603f3d011682016040523d82523d6000602084013e6100f9565b606091505b50915091508161010b57805160208201fd5b805115806101285750808060200190518101906101289190610356565b6101615760405162461bcd60e51b815260206004820152600560248201526466616c736560d81b60448201526064015b60405180910390fd5b8361016c88886101b9565b846101778a306101b9565b6040805160208101959095528401929092526060830152608082015260a001604051602081830303815290604052975050505050505050915050805190602001f35b6000806000846001600160a01b03166370a08231856040516024016101ed91906001600160a01b0391909116815260200190565b6040516020818303038152906040529060e01b6020820180516001600160e01b0383818316178352505050506040516102269190610327565b600060405180830381855afa9150503d8060008114610261576040519150601f19603f3d011682016040523d82523d6000602084013e610266565b606091505b509150915081801561027a57506020815110155b6102b25760405162461bcd60e51b81526020600482015260096024820152683130b630b731b2a7b360b91b6044820152606401610158565b808060200190518101906102c6919061037f565b95945050505050565b80356001600160a01b03811681146102e657600080fd5b919050565b60008060006060848603121561030057600080fd5b610309846102cf565b9250610317602085016102cf565b9150604084013590509250925092565b6000825160005b81811015610348576020818601810151858301520161032e565b506000920191825250919050565b60006020828403121561036857600080fd5b8151801515811461037857600080fd5b9392505050565b60006020828403121561039157600080fd5b505191905056';
  async function sellTax(c,a,holder,pool,amt){   // percent with one decimal, or null when the RPC cannot run the probe
    try{const r=await c('eth_call',[{to:holder,data:'0x'+pad(a).slice(2)+pad(pool).slice(2)+amt,gas:'0x7a1200'},'latest',{[holder]:{code:SELL_PROBE}}]);
      if(!r||r.length<258)return null;const w=i=>BigInt('0x'+r.slice(2+i*64,66+i*64)),sent=BigInt('0x'+amt),got=w(1)-w(0);
      if(sent<=0n)return null;if(got>=sent)return 0;if(got<0n)return 100;return Number((sent-got)*1000n/sent)/10}catch(e){return null}}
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
    const tax=toPool.ok?await sellTax(c,a,holder,pool,amt):null;
    const v=!toPool.ok&&toDead.ok?{v:'hp',why:'A holder can move tokens but not into the pool: sells revert in simulation',src:CH[ch].n+' RPC simulation'}
      :!toPool.ok&&!toDead.ok?{v:'hp',why:'Holders cannot transfer their tokens at all in simulation',src:CH[ch].n+' RPC simulation'}
      :tax!=null&&tax>=50?{v:'hp',why:`Sell tax ${tax}%: the pool receives ${Math.round((100-tax)*10)/10}% of what a holder sells in simulation`,src:CH[ch].n+' RPC simulation',tax}
      :{v:'ok',why:tax==null?'A real holder’s transfer into the pool (the sell path) succeeds in simulation; the sell tax could not be measured on this RPC'
        :`A real holder’s transfer into the pool (the sell path) succeeds in simulation, sell tax ${tax}%`,src:CH[ch].n+' RPC simulation',sim:true,tax};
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
  const secTag=s=>!s?'':s.v==='ok'?'HP ✓'+(s.tax>=1?'|Tax '+Math.round(s.tax)+'%':''):s.v==='na'?'HP n/a':s.v==='hp'?'HONEYPOT':'HP …';
