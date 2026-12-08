/* STAKE:START */
/* $WREN staking on Robinhood Chain (contracts/src/WrenStaking.sol). Every number on the page is read live from
   the contract, and every transaction is signed by the user's own wallet (Privy or a browser wallet): the Wren
   server never holds a stake and never signs for one. Until STAKE_ADDR is set (after the owner deploys the
   contract and the address is announced), the page says staking has not opened; #/stake/deploy is the owner's
   deploy tool. */
const STAKE=(()=>{
  // the staking contract, set here once it is deployed and announced (and as WREN_STAKING_ADDRESS on the server)
  const STAKE_ADDR='0xC8377DA83a2A3D521048c4C59db78EeB7741c615';
  const TOKEN=CFG.officialToken,CHAIN='0x1237',EXP='https://robinhoodchain.blockscout.com',ART='contracts/deploy/WrenStaking.json';
  const RHRPC='https://rpc.mainnet.chain.robinhood.com';
  const SEL={info:'0x0aae7a6b',owner:'0x8da5cb5b',stake:'0xa694fc3a',withdraw:'0x2e1a7d4d',getReward:'0x3d18b912',exit:'0xe9fad8ee',notify:'0x3c6b16ab',
    setDur:'0xcc1a378f',wUnalloc:'0xb3b3e87f',unalloc:'0xdf1c455c',sched:'0x1b23e4a0',lastUpd:'0xc8f33c91',approve:'0x095ea7b3',allowance:'0xdd62ed3e',balanceOf:'0x70a08231'};
  const ZERO=/^0x0{40}$/i,isAddr=a=>/^0x[0-9a-fA-F]{40}$/.test(a||'');
  const addr=()=>{try{const a=localStorage.getItem('wren.stakeAddr');if(isAddr(a))return a}catch(e){}return STAKE_ADDR};
  const live=()=>!ZERO.test(addr());
  const pad=v=>(typeof v==='bigint'?v.toString(16):String(v).replace(/^0x/,'')).toLowerCase().padStart(64,'0');
  // Robinhood Chain: the public RPC, or the Wren server's relay once this browser fails to reach the public one
  // (a blocker, or a CORS header the browser rejects). JSON-RPC errors such as a revert are not network failures.
  let viaRelay=false;
  const relay=()=>{try{const b=BE.base();return b?b+'/rpc/rh':null}catch(e){return null}};
  async function rh(method,params,ttl=0){
    if(!viaRelay){
      try{return await LIVE.x.rpc('rh',method,params,ttl)}
      catch(e){if(!(e instanceof TypeError||(e&&e.name==='AbortError')||/^HTTP \d/.test(e&&e.message||'')))throw e;
        if(!relay())throw new Error('This browser cannot reach Robinhood Chain ('+(e&&e.message||'network error')+'), and no Wren server is set to relay it.');
        viaRelay=true}
    }
    const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),15000);
    try{const r=await fetch(relay(),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:ctl.signal});
      const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j&&j.message)||'Robinhood Chain relay answered HTTP '+r.status);
      if(j.error)throw new Error(j.error.message);return j.result}
    catch(e){if(e&&(e.name==='AbortError'||e instanceof TypeError))throw new Error('Could not reach Robinhood Chain, directly or through the Wren server. Check the connection and try again.');throw e}
    finally{clearTimeout(to)}
  }
  const call=(to,data,ttl=0)=>rh('eth_call',[{to,data},'latest'],ttl);
  const words=h=>{h=String(h||'').replace(/^0x/,'');const o=[];for(let i=0;i+64<=h.length;i+=64)o.push(BigInt('0x'+h.slice(i,i+64)));return o};
  const E18=10n**18n;
  // amounts: wei <-> text, never through floating point
  function fmt(w,dp=2){if(w==null)return '—';const neg=w<0n;if(neg)w=-w;const i=w/E18,f=w%E18;
    let d=dp;if(i===0n&&f>0n&&f<10n**16n)d=6;let fs=f.toString().padStart(18,'0').slice(0,d).replace(/0+$/,'');
    return (neg?'-':'')+i.toLocaleString('en-US')+(fs?'.'+fs:'')}
  function parse(s){s=String(s||'').trim().replace(/,/g,'');if(!/^\d+(\.\d{0,18})?$/.test(s))return null;const [i,f='']=s.split('.');return BigInt(i)*E18+BigInt((f+'0'.repeat(18)).slice(0,18))}
  const plain=w=>{const i=w/E18,f=(w%E18).toString().padStart(18,'0').replace(/0+$/,'');return i.toString()+(f?'.'+f:'')};
  const date=s=>new Date(Number(s)*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const left=s=>{const d=Number(s)-Date.now()/1000;if(d<=0)return 'ended';const h=d/3600;return h>=48?Math.round(h/24)+' days left':h>=1?Math.round(h)+' hours left':Math.max(1,Math.round(d/60))+' min left'};
  const shortA=a=>a?a.slice(0,6)+'…'+a.slice(-4):'';
  const ls=k=>{try{return localStorage.getItem('wren.'+k)}catch(e){return null}};

  /* ---------- reads ---------- */
  const S={who:null,info:null,owner:null,code:null,unalloc:null,sched:null,mode:'stake',busy:false,at:0,timer:null,tick:null};
  async function read(){
    const a=addr(),who=S.who||ls('addr')||'0x'+'0'.repeat(40);
    const [inf,own]=await Promise.all([call(a,SEL.info+pad(who)),call(a,SEL.owner,60000)]);
    const w=words(inf);S.info={total:w[0],rate:w[1],finish:w[2],dur:w[3],staked:w[4],earned:w[5],wallet:w[6],allow:w[7]};S.at=Date.now();
    S.owner='0x'+String(own).slice(-40);
    if(S.who&&S.owner.toLowerCase()===S.who.toLowerCase()){
      const [u,sc,lu,blk]=await Promise.all([call(a,SEL.unalloc),call(a,SEL.sched),call(a,SEL.lastUpd),rh('eth_getBlockByNumber',['latest',false],0)]);
      let un=BigInt(u);const now=BigInt(blk&&blk.timestamp||0),end=now<S.info.finish?now:S.info.finish,from=BigInt(lu);
      if(S.info.total===0n&&end>from)un+=(end-from)*S.info.rate;
      S.unalloc=un;S.sched=BigInt(sc)}
    else{S.sched=BigInt(await call(a,SEL.sched))}
  }
  // the live runtime code must be exactly the compiled contract from the repo, with the token address filled in
  let ARTJ=null;
  async function art(){if(!ARTJ){const r=await fetch(ART,{cache:'no-cache'});if(!r.ok)throw new Error('could not load '+ART);ARTJ=await r.json()}return ARTJ}
  async function checkCode(){
    try{const [A,code]=await Promise.all([art(),rh('eth_getCode',[addr(),'latest'],600000)]);
      let exp=A.deployedBytecode.slice(2).toLowerCase();for(const [st,len] of A.immutableReferences)exp=exp.slice(0,st*2)+pad(TOKEN).slice(64-len*2)+exp.slice((st+len)*2);
      S.code=String(code).slice(2).toLowerCase()===exp?'ok':'bad'}catch(e){S.code='err'}
  }

  /* ---------- wallet ---------- */
  async function wallet(){
    const eth=await BE.wallet();
    let [from]=await eth.request({method:'eth_accounts'});if(!from)[from]=await eth.request({method:'eth_requestAccounts'});
    if(!from)throw new Error('The wallet did not share an address.');
    const id=await eth.request({method:'eth_chainId'});
    if(String(id).toLowerCase()!==CHAIN){
      try{await eth.request({method:'wallet_switchEthereumChain',params:[{chainId:CHAIN}]})}
      catch(e){if(e&&(e.code===4902||/unrecognized|not added|unknown chain/i.test(e.message||'')))await eth.request({method:'wallet_addEthereumChain',params:[{chainId:CHAIN,chainName:'Robinhood Chain',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:[RHRPC],blockExplorerUrls:[EXP]}]});else throw e}
      // some wallets authorize a site per chain: ask again on Robinhood Chain (no prompt where it is already allowed)
      try{const [a]=await eth.request({method:'eth_requestAccounts'});if(a)from=a}catch(e){if(e&&e.code===4001)throw e}
    }
    return {eth,from};
  }
  const msg=(t,kind='')=>{const m=$('#stkMsg');if(m){m.className='stk-msg '+kind;m.innerHTML=t;if(kind&&m.scrollIntoView)m.scrollIntoView({block:'center',behavior:'smooth'})}};
  // Privy answers "Authorization revoked" (or a similar auth error) when the sign-in session behind its embedded
  // wallet has gone stale; signing in to Privy again fixes it
  const privyStale=e=>{try{return !!(e&&e.fromWallet&&BE.privyEmbedded()&&/authori[sz]|revoked|unauthori|expired|session|\b40[13]\b/i.test(e.message||''))}catch(x){return false}};
  function fail(e){
    const m=e&&e.message||String(e);
    if(e&&(e.code===4001||/reject|denied|cancel/i.test(m)))return msg(`${I('alert')}<span>Cancelled in your wallet. Nothing was sent.</span>`,'bad');
    if(privyStale(e))return msg(`${I('alert')}<span>Privy did not sign (“${esc(m.replace(/\.$/,''))}”): its sign-in session for your wallet has expired. Sign in to Privy again with the same email, then press the button again.<span style="display:block;margin:10px 0"><button class="btn ghost sm" data-stk="reauth">${I('wallet')}Sign in to Privy again</button></span>If it keeps happening, turn off the browser's tracker or cookie blocking for this site, or open it in Chrome.</span>`,'bad');
    if(e&&e.fromWallet)return msg(`${I('alert')}<span>Your wallet did not send the transaction (“${esc(m.replace(/\.$/,''))}”). Press the button again. If it keeps failing, open this page in another wallet app, or in Chrome and sign in with email.</span>`,'bad');
    msg(`${I('alert')}<span>${esc(m)}</span>`,'bad');
  }
  async function reauth(){
    msg(`${I('wallet')}<span>Signing in to Privy again…</span>`);
    try{const eth=await BE.walletAgain();const [a]=await eth.request({method:'eth_accounts'});
      msg(`${I('check')}<span>Signed in to Privy again${a?' as '+shortA(a):''}. Press the button again.</span>`,'ok')}
    catch(e){msg(`${I('alert')}<span>Privy sign-in did not finish (${esc(e&&e.message||String(e))}). Try again, or open this page in Chrome.</span>`,'bad')}
  }
  // before the wallet opens: simulate the transaction on Robinhood Chain and check the wallet has the ETH for gas,
  // so a failure is explained here (and nothing is sent) instead of a bare "transaction failed" in the wallet
  const ethTxt=w=>{const n=Number(w)/1e18;return n===0?'0':n<1e-6?'less than 0.000001':n>=1?n.toLocaleString('en-US',{maximumFractionDigits:4}):n.toPrecision(2).replace(/(\.\d*?)0+$/,'$1')};
  async function preflight(w,q,label){
    const r=(m,p)=>rh(m,p,0);
    const [bal,gp]=await Promise.all([r('eth_getBalance',[w.from,'latest']),r('eth_gasPrice',[])]);
    let gas;try{gas=BigInt(await r('eth_estimateGas',[q]))}
    catch(e){throw new Error(`${label} would fail on Robinhood Chain (${(e&&e.message||'').replace(/\.$/,'')}). Nothing was sent.`)}
    const need=gas*BigInt(gp)*3n/2n;
    if(BigInt(bal)<need)throw new Error(`${label} needs about ${ethTxt(need)} ETH for gas on Robinhood Chain, and ${shortA(w.from)} has ${ethTxt(BigInt(bal))}. Send a little ETH on Robinhood Chain (chain 4663) to this wallet, then try again. Nothing was sent.`);
    return '0x'+(gas*5n/4n).toString(16);
  }
  // send one transaction from the user's wallet and wait for Robinhood Chain to include it
  async function send(w,tx,label){
    const q={from:w.from,value:'0x0',...tx};
    msg(`${I('activity')}<span>${label}: checking on Robinhood Chain…</span>`);
    q.gas=await preflight(w,q,label);
    msg(`${I('wallet')}<span>${label}: confirm in your wallet…</span>`);
    let hash;try{hash=await w.eth.request({method:'eth_sendTransaction',params:[q]})}
    catch(e){if(e&&typeof e==='object')try{e.fromWallet=true}catch(x){}throw e}
    msg(`${I('activity')}<span>${label}: sent, waiting for Robinhood Chain… <a href="${EXP}/tx/${hash}" target="_blank" rel="noopener">${shortA(hash)}</a></span>`);
    for(let i=0;i<120;i++){const r=await rh('eth_getTransactionReceipt',[hash],0).catch(()=>null);
      if(r&&r.status){if(r.status!=='0x1')throw new Error(label+' failed on-chain. Nothing was moved; see '+shortA(hash)+' on the explorer.');return r}
      await new Promise(x=>setTimeout(x,i<20?500:1500))}
    throw new Error(label+' was sent but is not confirmed yet. Check '+shortA(hash)+' on the explorer before trying again.');
  }
  async function allowance(owner,spender){return BigInt(await rh('eth_call',[{to:TOKEN,data:SEL.allowance+pad(owner)+pad(spender)},'latest'],0))}
  // approve exactly what is needed (never an unlimited allowance), then run the action
  async function withApproval(w,amount,label,data){
    const a=addr();if(await allowance(w.from,a)<amount)await send(w,{to:TOKEN,data:SEL.approve+pad(a)+pad(amount)},'Approve '+fmt(amount)+' $WREN');
    return send(w,{to:a,data},label);
  }
  async function act(kind){
    if(S.busy)return;const inp=$('#stkAmt'),amt=parse(inp&&inp.value);
    const I0=S.info||{};
    try{S.busy=true;paint();
      const w=await wallet();
      if(S.who&&w.from.toLowerCase()!==S.who.toLowerCase())toast('Your wallet is on '+shortA(w.from)+', not '+shortA(S.who)+'. Using '+shortA(w.from)+'.');
      S.who=w.from;
      if(kind==='stake'){if(!amt)throw new Error('Enter how much $WREN to stake.');if(I0.wallet!=null&&amt>I0.wallet)throw new Error('That is more $WREN than this wallet holds.');
        await withApproval(w,amt,'Stake '+fmt(amt)+' $WREN',SEL.stake+pad(amt));msg(`${I('check')}<span>Staked ${fmt(amt)} $WREN.</span>`,'ok');if(inp)inp.value=''}
      else if(kind==='withdraw'){if(!amt)throw new Error('Enter how much $WREN to withdraw.');if(I0.staked!=null&&amt>I0.staked)throw new Error('That is more than you have staked.');
        await send(w,{to:addr(),data:SEL.withdraw+pad(amt)},'Withdraw '+fmt(amt)+' $WREN');msg(`${I('check')}<span>Withdrew ${fmt(amt)} $WREN to your wallet.</span>`,'ok');if(inp)inp.value=''}
      else if(kind==='claim'){await send(w,{to:addr(),data:SEL.getReward},'Claim rewards');msg(`${I('check')}<span>Rewards sent to your wallet.</span>`,'ok')}
      else if(kind==='exit'){await send(w,{to:addr(),data:SEL.exit},'Withdraw all and claim');msg(`${I('check')}<span>Your whole stake and your rewards are back in your wallet.</span>`,'ok')}
      else if(kind==='fund'){const f=parse(($('#stkFund')||{}).value);if(!f)throw new Error('Enter how much $WREN to put in the pool.');
        await withApproval(w,f,'Fund pool with '+fmt(f)+' $WREN',SEL.notify+pad(f));msg(`${I('check')}<span>Pool funded with ${fmt(f)} $WREN.</span>`,'ok')}
      else if(kind==='recycle'){await send(w,{to:addr(),data:SEL.notify+pad(0n)},'Restart the pool');msg(`${I('check')}<span>Pool restarted.</span>`,'ok')}
      else if(kind==='dur'){const d=Number(($('#stkDur')||{}).value);if(!(d>=1&&d<=365))throw new Error('Pool length is 1 to 365 days.');
        await send(w,{to:addr(),data:SEL.setDur+pad(BigInt(Math.round(d*86400)))},'Set pool length to '+d+' days');msg(`${I('check')}<span>The next pool runs ${d} days.</span>`,'ok')}
      else if(kind==='unalloc'){await send(w,{to:addr(),data:SEL.wUnalloc+pad(w.from)},'Withdraw unallocated rewards');msg(`${I('check')}<span>Unallocated rewards sent to your wallet.</span>`,'ok')}
      await read().catch(()=>{});
    }catch(e){fail(e)}
    finally{S.busy=false;paint()}
  }

  /* ---------- page ---------- */
  const kpi=(l,id,s=null)=>`<div><span>${l}</span><b id="${id}">—</b>${s!=null?`<small id="${id}S">${s}</small>`:''}</div>`;
  // an address opened from the deploy tool, before it is announced: always flagged, and only in that browser
  const preview=()=>addr().toLowerCase()!==STAKE_ADDR.toLowerCase();
  function pageLive(){
    const a=addr();
    return `<div class="page">${head('Account','coins','Stake',`Stake $${N.toUpperCase()} on Robinhood Chain and share a funded reward pool. No lock: withdraw your stake and rewards any time.`)}${tabs('pTabs',PTABS,'stake','sm')}
     ${preview()?`<div class="note stk-prev">${I('alert')}<span><b>Preview of an address that is not announced.</b> Only this browser shows it, after a deploy. Do not stake here unless you deployed it yourself. <a href="#" data-stkunpreview>Stop the preview</a></span></div>`:''}
     <div id="stkWarn"></div>
     <div class="stk-grid">
      <div class="card stk-card"><div class="eyebrow">Reward pool</div><h3 id="stkPoolH">Reading the contract…</h3>
        <div class="stk-kpis">${kpi('TOTAL STAKED','stkTotal','$WREN')}${kpi('STILL TO PAY OUT','stkSched','$WREN')}${kpi('POOL ENDS','stkEnd','')}${kpi('CURRENT RATE','stkApr','a year, if nothing changes')}</div>
        <p class="fine">The rate is not fixed. It is the pool's payout per second divided by everything staked, both in $WREN, so it moves whenever someone stakes, withdraws or the pool is refilled. <a href="docs.html#/app/stake">How staking works</a>.</p></div>
      <div class="card stk-card" id="stkMe"></div>
     </div>
     <div class="card stk-card"><div class="eyebrow">Contract</div><h3>WrenStaking on Robinhood Chain</h3>
      <div class="lv-srcrow"><div><b>Address</b><small class="mono">${a}</small></div><span><button class="btn ghost sm" data-copy="${a}">${I('copy')}Copy</button></span><a class="mono" href="${EXP}/address/${a}" target="_blank" rel="noopener">Explorer ${I('ext')}</a></div>
      <div class="lv-srcrow"><div><b>Code check</b><small class="muted">The live contract code compared byte for byte with <a href="https://github.com/wrenagent-app/wren/blob/main/contracts/src/WrenStaking.sol" target="_blank" rel="noopener">contracts/src/WrenStaking.sol</a>, compiled as in the repo.</small></div><span id="stkCode" class="lv-pill">…</span><span></span></div>
      <div class="lv-srcrow"><div><b>Token</b><small class="mono">$${N.toUpperCase()} · ${TOKEN}</small></div><span></span><span></span></div>
      <div class="lv-srcrow"><div><b>Owner</b><small class="mono" id="stkOwner">…</small></div><span></span><span></span></div>
      <p class="fine">The owner can fund pools and take back only unallocated rewards: those that fell due while nothing was staked, plus rounding. Stakes, earned rewards and rewards already scheduled in a pool can only go to stakers. The address is only announced here and on <a href="https://x.com/wrenagentapp" target="_blank" rel="noopener">@wrenagentapp</a>; we never DM staking links.</p></div>
     <div id="stkOwn"></div>
    </div>`;
  }
  function meHTML(){
    const i=S.info,who=S.who||ls('addr');
    if(!who)return `<div class="eyebrow">Your stake</div><h3>Sign in to stake</h3><p class="muted">Staking is signed by your own wallet on Robinhood Chain. ${N} never holds your $WREN.</p>
      <button class="btn light" style="margin-top:12px" data-signin>${I('wallet')}Sign in</button>${window.ethereum?`<button class="btn ghost" style="margin:12px 0 0 6px" data-stk="connect">Use a browser wallet</button>`:''}`;
    const st=S.mode==='stake',bal=i?(st?i.wallet:i.staked):null;
    return `<div class="eyebrow">Your stake · ${shortA(who)}</div><h3>${i&&i.staked>0n?'You are staking':'Not staking yet'}</h3>
      <div class="stk-kpis three">${kpi('STAKED','stkMine','$WREN')}${kpi('REWARDS','stkEarn','$WREN, claim any time')}${kpi('IN WALLET','stkWal','$WREN')}</div>
      <div class="tk-bs stk-bs" style="margin-top:16px"><button class="${st?'on buy':''}" data-stkmode="stake">Stake</button><button class="${st?'':'on sell'}" data-stkmode="withdraw">Withdraw</button></div>
      <div class="tk-in"><input id="stkAmt" inputmode="decimal" placeholder="0.0" autocomplete="off"><span>$WREN</span></div>
      <div class="tk-quick">${[25,50,75,100].map(p=>`<button data-stkpct="${p}">${p===100?'Max':p+'%'}</button>`).join('')}</div>
      <button class="btn light tk-go ${st?'buy':'sell'}" data-stk="${st?'stake':'withdraw'}"${S.busy?' disabled':''}>${st?I('arrow','transform:rotate(90deg)')+'Stake':I('arrow','transform:rotate(-90deg)')+'Withdraw'}</button>
      <div class="be-row"><button class="btn ghost sm" data-stk="claim"${S.busy||!(i&&i.earned>0n)?' disabled':''}>Claim rewards</button><button class="btn ghost sm" data-stk="exit"${S.busy||!(i&&(i.staked>0n||i.earned>0n))?' disabled':''}>Withdraw all and claim</button></div>
      <p class="stk-msg" id="stkMsg"></p>
      <p class="fine">${st?`Your wallet first approves exactly this amount, then stakes it: two confirmations. `:''}Staked $${N.toUpperCase()} still counts toward your <a href="#/wren">tier</a> when it is staked from the wallet you sign in with. Available: <span id="stkAvail">${bal!=null?fmt(bal):'—'}</span> $WREN.</p>`;
  }
  function ownHTML(){
    const i=S.info;if(!i||!S.who||!S.owner||S.owner.toLowerCase()!==S.who.toLowerCase())return '';
    const running=Number(i.finish)>Date.now()/1000;
    return `<div class="card stk-card stk-owner"><div class="eyebrow">Owner · only you see this</div><h3>Run the reward pool</h3>
      <div class="stk-own">
       <div><b>Fund a pool</b><p class="muted">Pulled from this wallet and paid out over ${Number(i.dur)/86400} days from now, together with what the current pool has not paid out (<span id="stkOSched">${fmt(S.sched)}</span> $WREN) and the unallocated rewards (<span id="stkOUn">${fmt(S.unalloc)}</span> $WREN).</p>
        <div class="tk-in"><input id="stkFund" inputmode="decimal" placeholder="0.0" autocomplete="off"><span>$WREN</span></div><button class="btn light tk-go" data-stk="fund"${S.busy?' disabled':''}>Fund pool</button></div>
       <div><b>Pool length</b><p class="muted">${running?'Can change once the current pool ends ('+date(i.finish)+').':'Days the next pool pays out over, 1 to 365.'}</p>
        <div class="tk-in"><input id="stkDur" inputmode="numeric" value="${Number(i.dur)/86400}"${running?' disabled':''}><span>days</span></div><button class="btn ghost tk-go" data-stk="dur"${S.busy||running?' disabled':''}>Set length</button></div>
       <div><b>Unallocated rewards</b><p class="muted">Due while nothing was staked, plus rounding. Put them back into a pool, or take them back.</p>
        <div class="be-row"><button class="btn ghost sm" data-stk="recycle"${S.busy||!(S.unalloc>0n||S.sched>0n)?' disabled':''}>Restart pool with them</button><button class="btn ghost sm" data-stk="unalloc"${S.busy||!(S.unalloc>0n)?' disabled':''}>Withdraw to my wallet</button></div></div>
      </div></div>`;
  }
  function paint(){
    if(CUR.split('/')[0]!=='stake')return;
    const i=S.info,set=(id,v)=>{const e=$('#'+id);if(e)e.innerHTML=v};
    // re-render the forms only when what they show changes; numbers update in place, so typing is not interrupted
    const who=S.who||ls('addr'),isOwn=!!(i&&who&&S.owner&&S.owner.toLowerCase()===who.toLowerCase()),run=!!(i&&Number(i.finish)>Date.now()/1000);
    const kMe=[who,S.mode,S.busy,!!i,!!(i&&i.staked>0n),!!(i&&i.earned>0n)].join('|'),kOwn=[isOwn,S.busy,run,i&&i.dur,S.unalloc>0n,S.sched>0n].join('|');
    const me=$('#stkMe');if(me&&me.dataset.k!==kMe){const keep=($('#stkAmt')||{}).value,m=($('#stkMsg')||{}).outerHTML;me.innerHTML=meHTML();me.dataset.k=kMe;if(keep&&$('#stkAmt'))$('#stkAmt').value=keep;if(m&&$('#stkMsg'))$('#stkMsg').outerHTML=m}
    const own=$('#stkOwn');if(own&&own.dataset.k!==kOwn){const f=($('#stkFund')||{}).value;own.innerHTML=ownHTML();own.dataset.k=kOwn;if(f&&$('#stkFund'))$('#stkFund').value=f}
    if(isOwn){set('stkOSched',fmt(S.sched));set('stkOUn',fmt(S.unalloc))}
    const c=$('#stkCode');if(c){c.className='lv-pill'+(S.code==='ok'?' ok':S.code?' bad':'');c.innerHTML=S.code==='ok'?'<i></i>Matches the repo':S.code==='bad'?'<i></i>Does not match':S.code==='err'?'<i></i>Could not check':'…'}
    const wn=$('#stkWarn');if(wn)wn.innerHTML=S.code==='bad'?`<div class="note stk-prev stk-bad">${I('alert')}<span><b>This contract's code does not match the repo.</b> Do not stake here. The buttons on this page stay off.</span></div>`:'';
    if(S.code==='bad')$$('[data-stk]').forEach(b=>{if(b.dataset.stk!=='connect')b.disabled=true});
    if(S.owner)set('stkOwner',S.owner);
    const av=$('#stkAvail');if(av&&i)av.textContent=fmt(S.mode==='stake'?i.wallet:i.staked);
    if(!i)return;
    const running=Number(i.finish)>Date.now()/1000;
    set('stkPoolH',running?'Paying out now':Number(i.finish)?'No pool is paying out':'Waiting for the first pool');
    set('stkTotal',fmt(i.total,0));set('stkSched',fmt(S.sched,0));
    set('stkEnd',Number(i.finish)?date(i.finish):'—');set('stkEndS',Number(i.finish)?left(i.finish):'');
    // payout per second times a year over the total staked, both in $WREN
    set('stkApr',running&&i.total>0n?(Number(i.rate*31536000n*10000n/i.total)/100).toLocaleString('en-US',{maximumFractionDigits:2})+'%':running?'—':'0%');
    set('stkAprS',running&&i.total===0n?'nothing staked yet':'a year, if nothing changes');
    set('stkMine',fmt(i.staked));set('stkWal',fmt(i.wallet));earnTick();
  }
  // rewards between reads: the user's share of the payout per second since the last read
  function earnTick(){const i=S.info,e=$('#stkEarn');if(!i||!e)return;let v=i.earned;
    if(i.total>0n&&i.staked>0n){const now=Math.min(Date.now()/1000,Number(i.finish)),dt=BigInt(Math.max(0,Math.floor(now-S.at/1000)));v+=i.rate*dt*i.staked/i.total}
    e.textContent=fmt(v,v>=1000n*E18?2:4)}
  async function fill(){
    S.who=S.who||ls('addr');clearInterval(S.timer);clearInterval(S.tick);
    await Promise.all([read().catch(e=>{const h=$('#stkPoolH');if(h)h.textContent='Could not read the contract: '+e.message}),checkCode()]);paint();
    S.timer=setInterval(()=>{if(CUR.split('/')[0]!=='stake'){clearInterval(S.timer);clearInterval(S.tick);return}if(!document.hidden&&!S.busy)read().then(paint).catch(()=>{})},15000);
    S.tick=setInterval(()=>{if(CUR.split('/')[0]==='stake')earnTick()},1000);
  }

  /* ---------- deploy tool (#/stake/deploy): for the Wren team, before the address is announced ---------- */
  function pageDeploy(){
    return `<div class="page">${head('Account','coins','Deploy staking','For the Wren team: deploys the WrenStaking contract from your own wallet on Robinhood Chain. The app only uses the address announced on the Stake page.')}
     <div class="card stk-card"><div class="eyebrow">What gets deployed</div><h3>WrenStaking for $${N.toUpperCase()}</h3>
      <div class="lv-srcrow"><div><b>Source</b><small class="muted"><a href="https://github.com/wrenagent-app/wren/blob/main/contracts/src/WrenStaking.sol" target="_blank" rel="noopener">contracts/src/WrenStaking.sol</a>, compiled bytecode from <span class="mono">${ART}</span></small></div><span class="mono" id="dpSrc">…</span><span></span></div>
      <div class="lv-srcrow"><div><b>Token</b><small class="mono">${TOKEN}</small></div><span></span><span></span></div>
      <div class="be-row"><label class="muted" style="min-width:120px">Owner</label><input id="dpOwner" class="mono" placeholder="0x… (defaults to your wallet)"></div>
      <div class="be-row"><label class="muted" style="min-width:120px">First pool length</label><input id="dpDays" inputmode="numeric" value="30"><span class="muted">days</span></div>
      ${ZERO.test(STAKE_ADDR)?'':`<p class="note" style="margin-top:14px">${I('alert')}<span>WrenStaking is already deployed at <b class="mono" style="overflow-wrap:anywhere">${STAKE_ADDR}</b> and the app uses it. Deploying again creates a separate contract that the app does not use.</span></p>`}
      <button class="btn light" style="margin-top:14px" data-dp="go">${I('wallet')}Deploy from my wallet</button>
      <p class="stk-msg" id="stkMsg"></p>
      <p class="fine">Costs about 1.4 million gas in ETH on Robinhood Chain. After it is deployed: add the address to the app and to the server's <span class="mono">WREN_STAKING_ADDRESS</span>, check the code on the Stake page, then fund the first pool there.</p></div></div>`;
  }
  // The standard CREATE2 deployment proxy (github.com/Arachnid/deterministic-deployment-proxy), checked byte for
  // byte. Deploying through it makes the deploy an ordinary contract call, which some wallets send when they refuse a
  // contract-creation transaction. The owner is a constructor argument, so the proxy never holds any role.
  const PROXY='0x4e59b44847b379578588920ca78fbf26c0b4956c',PROXY_CODE='7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3';
  async function proxyOk(){try{return String(await rh('eth_getCode',[PROXY,'latest'],0)).slice(2).toLowerCase()===PROXY_CODE}catch(e){return false}}
  async function fillDeploy(){try{const A=await art();const e=$('#dpSrc');if(e)e.textContent=A.compiler.version.split('+')[0]+' · sha256 '+A.sourceSha256.slice(0,12)+'…'}catch(e){}}
  async function deploy(){
    try{const A=await art();const w=await wallet();const own=(($('#dpOwner')||{}).value||'').trim()||w.from;if(!isAddr(own))throw new Error('The owner must be an address.');
      // the owner signs the pool tools from the browser, which the server-held app wallet cannot do
      if(BE.on()){const d=await BE.call('/wallet').catch(()=>null),aw=d&&d.addresses?[d.addresses.rh,d.addresses.base].filter(Boolean).map(x=>x.toLowerCase()):[];
        if(aw.includes(own.toLowerCase()))throw new Error(`The owner cannot be your Wren app wallet (${shortA(own)}). The Wren server holds that key, and the owner tools on the Stake page (fund a pool, pool length, unallocated rewards) are signed from your own wallet in the browser, which the app wallet cannot do. Leave Owner empty to use the wallet you are signed in with (${shortA(w.from)}), or enter another wallet you hold yourself. Nothing was sent.`)}
      const days=Number(($('#dpDays')||{}).value);if(!(days>=1&&days<=365))throw new Error('Pool length is 1 to 365 days.');
      const init=A.bytecode+pad(TOKEN)+pad(own)+pad(BigInt(Math.round(days*86400)));let at;
      if(await proxyOk()){
        // a fresh salt per deploy; the proxy answers a simulated call with the address it will create
        const salt=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join(''),data='0x'+salt+init.slice(2);
        const ret=await rh('eth_call',[{from:w.from,to:PROXY,data},'latest'],0).catch(e=>{throw new Error('Deploy WrenStaking would fail on Robinhood Chain ('+String(e&&e.message||e).replace(/\.$/,'')+'). Nothing was sent.')});
        if(!isAddr(ret))throw new Error('Could not work out the new contract address before sending. Nothing was sent.');
        await send(w,{to:PROXY,data},'Deploy WrenStaking');
        const code=await rh('eth_getCode',[ret,'latest'],0);
        if(!code||code==='0x')throw new Error('The deploy transaction was included, but there is no contract at '+ret+'. Check your wallet history on the explorer before trying again.');
        at=ret;
      }else at=(await send(w,{data:init},'Deploy WrenStaking')).contractAddress;
      msg(`${I('check')}<span>Deployed at <b class="mono">${at}</b>. <a href="${EXP}/address/${at}" target="_blank" rel="noopener">Explorer</a> · <a href="#/stake" data-stkpreview="${at}">Open it on the Stake page</a> (only in this browser until it is announced).</span>`,'ok');
    }catch(e){fail(e)}
  }

  /* ---------- wiring ---------- */
  const _stake=ROUTES.stake;
  ROUTES.stake=a=>a==='deploy'?pageDeploy():live()?pageLive():_stake(a);
  {const _la=LIVE.after;LIVE.after=(b,a)=>{_la(b,a);if(b==='stake'&&a==='deploy')fillDeploy();else if(b==='stake'&&live())fill()}}
  document.addEventListener('click',e=>{
    let x;
    if(x=e.target.closest('[data-stk]')){e.preventDefault();if(x.dataset.stk==='reauth'){if(!S.busy)reauth();return}if(x.dataset.stk==='connect'){wallet().then(w=>{S.who=w.from;paint();return read().catch(()=>{}).then(paint)}).catch(err=>toast(err.message));return}act(x.dataset.stk);return}
    if(x=e.target.closest('[data-stkmode]')){S.mode=x.dataset.stkmode;paint();if($('#stkAmt'))$('#stkAmt').value='';return}
    if(x=e.target.closest('[data-stkpct]')){const i=S.info;if(!i)return;const b=S.mode==='stake'?i.wallet:i.staked;const p=BigInt(x.dataset.stkpct);const v=p===100n?b:b*p/100n;const inp=$('#stkAmt');if(inp)inp.value=plain(v);return}
    if(x=e.target.closest('[data-dp="go"]')){e.preventDefault();deploy();return}
    if(x=e.target.closest('[data-stkpreview]')){try{localStorage.setItem('wren.stakeAddr',x.dataset.stkpreview)}catch(err){}}
    if(x=e.target.closest('[data-stkunpreview]')){e.preventDefault();try{localStorage.removeItem('wren.stakeAddr')}catch(err){}S.info=null;route()}
  });
  return {addr,live,fmt,parse};
})();
/* STAKE:END */
