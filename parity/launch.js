/* LAUNCH:START */
/* Launch (#/launch): create a token on a public launchpad from the user's own wallet. The page builds the
   launchpad's own transaction, simulates it on the chain first, shows every fee, and the user's wallet signs and
   sends it. The Wren server never holds a key, never signs and never sees the launch; Wren adds no fee. Each
   launchpad's contract calls are documented in docs-src/app/launch.md and were checked against mainnet with
   eth_call before they were enabled here. */
const LAUNCH=(()=>{
  /* ---------- keccak-256 and ABI encoding, no library ---------- */
  // keccak-256 over 32-bit halves of each 64-bit lane (fast enough to mine a vanity salt in the browser)
  const keccak=(()=>{
    const RC=[1,0,32898,0,32906,2147483648,2147516416,2147483648,32907,0,2147483649,0,2147516545,2147483648,32777,2147483648,138,0,136,0,2147516425,0,2147483658,0,2147516555,0,139,2147483648,32905,2147483648,32771,2147483648,32770,2147483648,128,2147483648,32778,0,2147483658,2147483648,2147516545,2147483648,32896,2147483648,2147483649,0,2147516424,2147483648];
    const R=[0,1,62,28,27,36,44,6,55,20,3,10,43,25,39,41,45,15,21,8,18,2,61,56,14];// rotation for lane x+5y
    const s=new Uint32Array(50),b=new Uint32Array(50),c=new Uint32Array(10);
    function f(){
      for(let r=0;r<24;r++){
        for(let x=0;x<5;x++){c[2*x]=s[2*x]^s[2*x+10]^s[2*x+20]^s[2*x+30]^s[2*x+40];c[2*x+1]=s[2*x+1]^s[2*x+11]^s[2*x+21]^s[2*x+31]^s[2*x+41]}
        for(let x=0;x<5;x++){const p=(x+4)%5,n=(x+1)%5,lo=c[2*p]^((c[2*n]<<1)|(c[2*n+1]>>>31)),hi=c[2*p+1]^((c[2*n+1]<<1)|(c[2*n]>>>31));
          for(let y=0;y<25;y+=5){s[2*(x+y)]^=lo;s[2*(x+y)+1]^=hi}}
        for(let x=0;x<5;x++)for(let y=0;y<5;y++){const i=x+5*y,j=y+5*((2*x+3*y)%5),n=R[i],lo=s[2*i],hi=s[2*i+1];
          if(n===0){b[2*j]=lo;b[2*j+1]=hi}else if(n<32){b[2*j]=(lo<<n)|(hi>>>(32-n));b[2*j+1]=(hi<<n)|(lo>>>(32-n))}
          else if(n===32){b[2*j]=hi;b[2*j+1]=lo}else{const m=n-32;b[2*j]=(hi<<m)|(lo>>>(32-m));b[2*j+1]=(lo<<m)|(hi>>>(32-m))}}
        for(let y=0;y<25;y+=5)for(let x=0;x<5;x++){const i=x+y,a=(x+1)%5+y,d=(x+2)%5+y;s[2*i]=b[2*i]^(~b[2*a]&b[2*d]);s[2*i+1]=b[2*i+1]^(~b[2*a+1]&b[2*d+1])}
        s[0]^=RC[2*r];s[1]^=RC[2*r+1];
      }
    }
    // keccak(bytes) -> '0x…' hex; keccak(bytes, out) writes the 32-byte hash into out and returns it
    return function(u8,out){
      s.fill(0);const q=new Uint8Array((Math.floor(u8.length/136)+1)*136);q.set(u8);q[u8.length]^=1;q[q.length-1]^=0x80;
      for(let o=0;o<q.length;o+=136){for(let i=0;i<34;i++)s[i]^=q[o+4*i]|(q[o+4*i+1]<<8)|(q[o+4*i+2]<<16)|(q[o+4*i+3]<<24);f()}
      if(out){for(let i=0;i<8;i++){const w=s[i];out[4*i]=w&255;out[4*i+1]=(w>>>8)&255;out[4*i+2]=(w>>>16)&255;out[4*i+3]=w>>>24}return out}
      let h='';for(let i=0;i<8;i++){const w=s[i];for(let k=0;k<4;k++)h+=((w>>>(8*k))&255).toString(16).padStart(2,'0')}return '0x'+h;
    };
  })();
  const utf8=t=>new TextEncoder().encode(String(t));
  const hexBytes=h=>{h=String(h).replace(/^0x/,'');if(h.length%2)h='0'+h;const o=new Uint8Array(h.length/2);for(let i=0;i<o.length;i++)o[i]=parseInt(h.substr(2*i,2),16);return o};
  const bytesHex=u=>'0x'+Array.from(u,x=>x.toString(16).padStart(2,'0')).join('');
  const k256=t=>keccak(typeof t==='string'&&!/^0x/.test(t)?utf8(t):hexBytes(t));
  const selector=sig=>k256(sig).slice(0,10);

  // ABI types: 'uint256', 'address', 'bool', 'bytes32', 'string', 'bytes', 'T[]', '(T1,T2,...)'
  function parseType(t){
    t=t.replace(/\s+/g,'');
    const m=t.match(/^(.*)\[(\d*)\]$/);
    if(m&&(m[1].endsWith(')')?depthOk(m[1]):true))return {k:'arr',c:parseType(m[1]),n:m[2]===''?null:+m[2]};
    if(t[0]==='('){const parts=[];let d=0,st=1;for(let i=1;i<t.length-1;i++){const ch=t[i];if(ch==='(')d++;else if(ch===')')d--;else if(ch===','&&d===0){parts.push(t.slice(st,i));st=i+1}}
      if(t.length>2)parts.push(t.slice(st,t.length-1));return {k:'tup',c:parts.map(parseType)}}
    return {k:t};
  }
  function depthOk(s){let d=0;for(const ch of s){if(ch==='(')d++;else if(ch===')')d--}return d===0}
  const dyn=T=>T.k==='string'||T.k==='bytes'||(T.k==='arr'&&(T.n===null||dyn(T.c)))||(T.k==='tup'&&T.c.some(dyn));
  const size=T=>dyn(T)?32:T.k==='tup'?T.c.reduce((a,c)=>a+size(c),0):T.k==='arr'?T.n*size(T.c):32;
  const word=v=>{let n=BigInt(v);if(n<0n)n=(1n<<256n)+n;return n.toString(16).padStart(64,'0')};
  function padBytes(u){const h=bytesHex(u).slice(2);return h+'0'.repeat((64-h.length%64)%64)}
  function enc(T,v){
    if(T.k==='tup')return encList(T.c,v);
    if(T.k==='arr'){const v2=Array.from(v);return (T.n===null?word(v2.length):'')+encList(v2.map(()=>T.c),v2)}
    if(T.k==='string'||T.k==='bytes'){const u=T.k==='string'?utf8(v):hexBytes(v);return word(u.length)+padBytes(u)}
    if(T.k==='address'){if(!/^0x[0-9a-fA-F]{40}$/.test(v||''))throw new Error('not an address: '+v);return v.slice(2).toLowerCase().padStart(64,'0')}
    if(T.k==='bool')return word(v?1:0);
    if(/^bytes\d+$/.test(T.k)){const h=String(v).replace(/^0x/,'');return (h+'0'.repeat(64)).slice(0,64)}
    if(/^u?int\d*$/.test(T.k))return word(v);
    throw new Error('unsupported ABI type '+T.k);
  }
  function encList(types,vals){
    let head='',tail='';const hs=types.reduce((a,T)=>a+size(T),0);
    types.forEach((T,i)=>{const e=enc(T,vals[i]);if(dyn(T)){head+=word(hs+tail.length/2);tail+=e}else head+=e});
    return head+tail;
  }
  // calldata for 'name(type,type,...)' with values; the selector is computed from the signature
  function calldata(sig,vals){const i=sig.indexOf('(');return selector(sig)+encList(parseType(sig.slice(i)).c,vals)}
  const wordsOf=h=>{h=String(h||'').replace(/^0x/,'');const o=[];for(let i=0;i+64<=h.length;i+=64)o.push('0x'+h.slice(i,i+64));return o};
  const asAddr=w=>'0x'+String(w).slice(-40);

  /* ---------- helpers ---------- */
  const ZERO='0x'+'0'.repeat(40),isAddr=a=>/^0x[0-9a-fA-F]{40}$/.test(a||'');
  const shortA=a=>a?a.slice(0,6)+'…'+a.slice(-4):'';
  const ls={get:k=>{try{return localStorage.getItem('wren.'+k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem('wren.'+k):localStorage.setItem('wren.'+k,v)}catch(e){}}};
  const rand32=()=>bytesHex(crypto.getRandomValues(new Uint8Array(32)));
  // amounts: base units <-> text, never through floating point
  function parseAmt(s,dec=18){s=String(s||'').trim().replace(/,/g,'');if(s==='')return 0n;if(!/^\d*(\.\d*)?$/.test(s)||s==='.')return null;
    const [i,f='']=s.split('.');if(f.length>dec)return null;return BigInt(i||'0')*10n**BigInt(dec)+BigInt((f+'0'.repeat(dec)).slice(0,dec)||'0')}
  function fmtAmt(w,dec=18,dp=6){if(w==null)return '—';const D=10n**BigInt(dec),i=w/D,f=(w%D).toString().padStart(dec,'0').slice(0,dp).replace(/0+$/,'');
    if(i===0n&&!f&&w>0n)return '<0.'+'0'.repeat(dp-1)+'1';return i.toLocaleString('en-US')+(f?'.'+f:'')}

  /* ---------- chains ---------- */
  const EVM={
    rh:{id:'0x1237',name:'Robinhood Chain',native:'ETH',rpc:'https://rpc.mainnet.chain.robinhood.com',rd:'https://rpc.mainnet.chain.robinhood.com',exp:'https://robinhoodchain.blockscout.com',addr:'https://robinhoodchain.blockscout.com/address/',tx:'https://robinhoodchain.blockscout.com/tx/',privy:true},
    base:{id:'0x2105',name:'Base',native:'ETH',rpc:'https://mainnet.base.org',rd:'https://mainnet.base.org',exp:'https://basescan.org',addr:'https://basescan.org/address/',tx:'https://basescan.org/tx/',privy:true},
    bnb:{id:'0x38',name:'BNB Chain',native:'BNB',rpc:'https://bsc-dataseed.bnbchain.org',rd:'https://bsc-rpc.publicnode.com',exp:'https://bscscan.com',addr:'https://bscscan.com/address/',tx:'https://bscscan.com/tx/',privy:false},
    ely:{id:'0x1863d',name:'Elysium',native:'HYPE',rpc:'https://rpc.elysium.kinetiq.xyz',rd:'https://rpc.elysium.kinetiq.xyz',exp:'https://elysium.kinetiq.xyz/explorer',addr:'https://elysium.kinetiq.xyz/explorer/address/',tx:'https://elysium.kinetiq.xyz/explorer/tx/',privy:false},
  };
  // JSON-RPC straight to each chain, keeping a revert's error data (the launchpad's reason); Robinhood Chain falls
  // back to the Wren server's relay when this browser cannot reach its public RPC
  let viaRelay=false;
  const relay=()=>{try{const b=BE.base();return b?b+'/rpc/rh':null}catch(e){return null}};
  async function post(url,method,params){
    const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),20000);
    try{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:ctl.signal});
      const j=await r.json().catch(()=>null);if(!j||typeof j!=='object')throw new Error('HTTP '+r.status);
      if(j.error)throw Object.assign(new Error(j.error.message||'RPC error'),{data:j.error.data,rpc:true});
      // a rate-limited or broken node can answer without a result; never hand that on as a value
      if(!('result' in j)||j.result===undefined)throw new Error('no result (HTTP '+r.status+')');
      return j.result}
    finally{clearTimeout(to)}
  }
  const busy=(k,e)=>Object.assign(new Error(`${EVM[k].name}'s public RPC did not answer (${e.message||e}). Try again in a moment. Nothing was sent.`),{cause:e});
  async function rpc(k,method,params){
    if(k==='rh'&&viaRelay)return post(relay(),method,params);
    try{return await post(EVM[k].rd,method,params)}
    catch(e){
      if(e.rpc)throw e;
      if(k==='rh'&&relay()){viaRelay=true;return post(relay(),method,params)}
      // one quiet retry for a node that timed out, was rate limited or answered without a result
      await new Promise(r=>setTimeout(r,700));
      try{return await post(EVM[k].rd,method,params)}catch(e2){throw e2.rpc?e2:busy(k,e2)}
    }
  }
  const ethCall=(k,to,data)=>rpc(k,'eth_call',[{to,data},'latest']);
  // a simulation from the user's address with a large balance written over it for the call only, so the check
  // works before the wallet is funded; a node that does not take the override gets the plain call
  const RICH={balance:'0x'+(10n**24n).toString(16)};
  async function simulate(k,tx,method='eth_call'){
    const q={from:tx.from,to:tx.to,data:tx.data,value:'0x'+BigInt(tx.value||0).toString(16)};
    try{return await rpc(k,method,[q,'latest',{[tx.from]:RICH}])}
    catch(e){if(/override|too many|invalid (argument|params)|unknown field|expected/i.test(e&&e.message||''))return rpc(k,method,[q,'latest']);throw e}
  }
  const revertData=e=>{let d=e&&(e.data||(e.error&&e.error.data)||(e.info&&e.info.error&&e.info.error.data));if(d&&typeof d==='object')d=d.data;return typeof d==='string'&&/^0x[0-9a-f]*$/i.test(d)?d:''};

  /* ---------- EVM wallet ---------- */
  async function evmWallet(k){
    const C=EVM[k];let eth;
    if(!C.privy&&BE.usesPrivy()&&BE.privyEmbedded()){
      if(!window.ethereum)throw new Error(`The wallet you signed in with (Privy) works on Base and Robinhood Chain only. To launch on ${C.name}, open this page in a browser wallet such as MetaMask, Rabby or Trust Wallet.`);
      eth=window.ethereum}
    else eth=await BE.wallet();
    let [from]=await eth.request({method:'eth_accounts'});if(!from)[from]=await eth.request({method:'eth_requestAccounts'});
    if(!from)throw new Error('The wallet did not share an address.');
    const id=await eth.request({method:'eth_chainId'});
    if(String(id).toLowerCase()!==C.id){
      try{await eth.request({method:'wallet_switchEthereumChain',params:[{chainId:C.id}]})}
      catch(e){if(e&&(e.code===4902||/unrecognized|not added|unknown chain/i.test(e.message||'')))await eth.request({method:'wallet_addEthereumChain',params:[{chainId:C.id,chainName:C.name,nativeCurrency:{name:C.native,symbol:C.native,decimals:18},rpcUrls:[C.rpc],blockExplorerUrls:[C.exp]}]});else throw e}
      try{const [a]=await eth.request({method:'eth_requestAccounts'});if(a)from=a}catch(e){if(e&&e.code===4001)throw e}
      const now=await eth.request({method:'eth_chainId'});
      if(String(now).toLowerCase()!==C.id)throw new Error(`Your wallet is still on another network. Switch it to ${C.name}, then try again.`);
    }
    return {eth,from};
  }

  /* ---------- Solana: base58, Wallet Standard wallets, mint key, transaction signatures (no library) ---------- */
  const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58enc(u){let n=0n;for(const x of u)n=n*256n+BigInt(x);let s='';while(n>0n){s=B58[Number(n%58n)]+s;n/=58n}for(const x of u){if(x)break;s='1'+s}return s}
  function b58dec(s){let n=0n;for(const ch of s){const i=B58.indexOf(ch);if(i<0)throw new Error('not base58');n=n*58n+BigInt(i)}const o=[];while(n>0n){o.unshift(Number(n%256n));n/=256n}for(const ch of s){if(ch!=='1')break;o.unshift(0)}return new Uint8Array(o)}
  const b64dec=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const b64enc=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
  // Wallet Standard: wallets announce themselves to the page; no adapter library needed
  const SOLW=[];
  {const register=(...ws)=>{ws.forEach(w=>{if(w&&!SOLW.includes(w))SOLW.push(w)});return ()=>{}};
   try{window.addEventListener('wallet-standard:register-wallet',e=>{try{e.detail({register})}catch(x){}})}catch(e){}
   try{window.dispatchEvent(new CustomEvent('wallet-standard:app-ready',{detail:{register}}))}catch(e){}}
  const SOLCH='solana:mainnet';
  const solWallets=()=>SOLW.filter(w=>(w.chains||[]).includes(SOLCH)&&w.features&&w.features['standard:connect']&&(w.features['solana:signAndSendTransaction']||w.features['solana:signTransaction']));
  async function solWallet(name){
    const list=solWallets();if(!list.length)throw new Error('No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or open this page in one of their apps, then try again.');
    const w=list.find(x=>x.name===name)||list[0];
    const r=await w.features['standard:connect'].connect();const acc=(r&&r.accounts||w.accounts||[]).find(a=>(a.chains||[SOLCH]).includes(SOLCH))||(r&&r.accounts||[])[0];
    if(!acc)throw new Error(w.name+' did not share a Solana account.');
    return {w,acc,from:acc.address||b58enc(acc.publicKey)};
  }
  // a fresh mint key for the new token, made and kept in this tab only (WebCrypto Ed25519)
  async function mintKey(){
    if(!(crypto&&crypto.subtle))throw new Error('This browser cannot make the token key (no WebCrypto). Use a current Chrome, Safari, Firefox or Edge.');
    let k;try{k=await crypto.subtle.generateKey({name:'Ed25519'},false,['sign','verify'])}catch(e){throw new Error('This browser cannot make an Ed25519 key for the token. Update it, or use a current Chrome, Safari, Firefox or Edge.')}
    const pub=new Uint8Array(await crypto.subtle.exportKey('raw',k.publicKey));
    return {pub,addr:b58enc(pub),sign:m=>crypto.subtle.sign({name:'Ed25519'},k.privateKey,m).then(s=>new Uint8Array(s))};
  }
  // serialized transaction: compact-u16 signature count, the signatures, then the message (legacy or v0)
  function cu16(u,o){let v=0,s=0,i=0;for(;;){const b=u[o+i++];v|=(b&127)<<s;if(!(b&128))break;s+=7}return [v,i]}
  function txParts(u){
    const [n,l]=cu16(u,0),sigAt=l,msgAt=l+64*n,m=u.subarray(msgAt);
    const v0=(m[0]&128)!==0,h=v0?1:0,req=m[h],[k,kl]=cu16(m,h+3),keys=[];
    for(let i=0;i<k;i++)keys.push(b58enc(m.subarray(h+3+kl+32*i,h+3+kl+32*i+32)));
    return {n,sigAt,msg:m,req,keys,v0};
  }
  // put a signature by one of the transaction's signers into its slot
  async function addSig(u,key){
    const t=txParts(u),i=t.keys.indexOf(key.addr);
    if(i<0||i>=t.req)throw new Error('The launch transaction does not ask the token key to sign. Nothing was sent.');
    const s=await key.sign(t.msg),o=new Uint8Array(u);o.set(s,t.sigAt+64*i);return o;
  }
  /* ---------- pump.fun (Solana): PumpPortal builds the transaction, Wren checks and simulates it ---------- */
  const SOLRPC='https://solana-rpc.publicnode.com',PORTAL='https://pumpportal.fun/api/trade-local';
  const SOLX={name:'Solana',native:'SOL',addr:'https://solscan.io/token/',tx:'https://solscan.io/tx/'};
  const PG={cb:'ComputeBudget111111111111111111111111111111',pump:'6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',ata:'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',router:'FAdo9NCw1ssek6Z6yeWzWjhLVsr8uiCwcWNUnKgzTnHe'};
  const TOKP=['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
  const PRIO=50000n; // priority fee in lamports (PumpPortal spreads it over 320,000 compute units)
  const URI_PH='https://ipfs.io/ipfs/bafkrei'+'a'.repeat(52); // same length as the real link, for the first simulation
  const bytesU8=s=>new TextEncoder().encode(s).length;
  async function solRpc(method,params){
    const r=await fetch(SOLRPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    if(!r.ok)throw new Error(`Solana RPC answered ${r.status}. Try again in a moment.`);
    const j=await r.json();if(j.error)throw Object.assign(new Error(j.error.message||'Solana RPC error'),{data:j.error.data});return j.result;
  }
  // full parse of a serialized transaction: keys, blockhash, instructions, address-table lookups
  function txFull(u){
    const t=txParts(u),m=t.msg,h=t.v0?1:0;let o=h+3;const [k,kl]=cu16(m,o);o+=kl+32*k;
    const bh=b58enc(m.subarray(o,o+32));o+=32;const [ni,il]=cu16(m,o);o+=il;const ix=[];
    for(let i=0;i<ni;i++){const pi=m[o++];const [na,al]=cu16(m,o);o+=al;const acc=Array.from(m.subarray(o,o+na));o+=na;const [nd,dl]=cu16(m,o);o+=dl;ix.push({prog:t.keys[pi],pi,acc,data:m.slice(o,o+nd)});o+=nd}
    const lk=[];if(t.v0){const [nl,ll]=cu16(m,o);o+=ll;for(let i=0;i<nl;i++){const tb=b58enc(m.subarray(o,o+32));o+=32;const [nw,wl]=cu16(m,o);o+=wl;const w=Array.from(m.subarray(o,o+nw));o+=nw;const [nr,rl]=cu16(m,o);o+=rl;const r=Array.from(m.subarray(o,o+nr));o+=nr;lk.push({tb,w,r})}}
    const sigs=[];for(let i=0;i<t.n;i++)sigs.push(u.subarray(t.sigAt+64*i,t.sigAt+64*i+64));
    return {...t,bh,ix,lk,sigs,roS:m[h+1],roU:m[h+2]};
  }
  const le=(d,o,n)=>{let v=0n;for(let i=n-1;i>=0;i--)v=v*256n+BigInt(d[o+i]);return v};
  function borshStr(d,o){const n=Number(le(d,o,4));return [new TextDecoder().decode(d.subarray(o+4,o+4+n)),o+4+n]}
  // PumpPortal is a third party building what the user signs: check every part we can before the wallet opens
  async function vetPump(u,{from,mint,name,symbol,uri,buy}){
    let t;try{t=txFull(u)}catch(e){throw new Error('PumpPortal returned a transaction Wren cannot read. Nothing was sent.')}
    const no=w=>{throw new Error(`PumpPortal's transaction failed Wren's check (${w}). Nothing was sent.`)};
    if(!t.v0||t.req!==2||t.n!==2)no('signers');
    if(t.keys[0]!==from||t.keys[1]!==mint)no('wrong wallet or token key');
    if(t.sigs.some(s=>s.some(b=>b)))no('already signed');
    const allow=new Set([PG.cb,PG.pump,PG.ata,PG.router]);
    for(const x of t.ix)if(!allow.has(x.prog))no('unknown program '+x.prog.slice(0,6));
    const cr=t.ix.filter(x=>x.prog===PG.pump);if(cr.length!==1)no('create instruction');
    const d=cr[0].data;if(bytesHex(d.subarray(0,8))!=='0xd6904cec5f8b31b4')no('not create_v2');
    let o=8,nm,sy,ur;[nm,o]=borshStr(d,o);[sy,o]=borshStr(d,o);[ur,o]=borshStr(d,o);
    if(nm!==name||sy!==symbol||ur!==uri)no('name, symbol or metadata link differs');
    if(b58enc(d.subarray(o,o+32))!==from)no('creator is not your wallet');
    if(d[o+32]!==0)no('special mode');
    const rt=t.ix.filter(x=>x.prog===PG.router).length;if(buy>0n?rt!==1:rt!==0)no('first buy');
    let lim=200000n,price=0n;for(const x of t.ix)if(x.prog===PG.cb){if(x.data[0]===2)lim=le(x.data,1,4);if(x.data[0]===3)price=le(x.data,1,8)}
    const prio=lim*price/1000000n;if(prio>PRIO*21n/20n)no('priority fee');
    // none of the accounts it can write to may be a token or stake account the wallet already holds
    const nk=t.keys.length,wr=t.keys.filter((k,i)=>i<t.req?i<t.req-t.roS:i<nk-t.roU);
    for(const l of t.lk){const a=await solRpc('getAccountInfo',[l.tb,{encoding:'base64',commitment:'confirmed'}]);if(!a||!a.value)no('lookup table');
      const raw=b64dec(a.value.data[0]);for(const i of [...l.w,...l.r]){const at=56+32*i;if(at+32>raw.length)no('lookup table')}
      for(const i of l.w)wr.push(b58enc(raw.subarray(56+32*i,56+32*i+32)))}
    const look=[...new Set(wr)].filter(k=>k!==from&&k!==mint);
    const parts=[];for(let i=0;i<look.length;i+=10)parts.push(look.slice(i,i+10)); // public RPCs take 10 per call
    const got=(await Promise.all(parts.map(x=>solRpc('getMultipleAccounts',[x,{encoding:'base64',commitment:'confirmed'}])))).flatMap(r=>(r&&r.value)||[]),me=b58dec(from);
    const has=(d,o)=>d.length>=o+32&&me.every((b,i)=>d[o+i]===b);
    got.forEach(a=>{if(!a)return;const d=b64dec(a.data[0]);
      if(TOKP.includes(a.owner)&&(d.length===165||(d.length>165&&d[165]===2))&&has(d,32))no('it touches a token account you already hold');
      if(a.owner==='Stake11111111111111111111111111111111111111'&&(has(d,12)||has(d,44)))no('it touches a stake account of yours')});
    return {t,fee:10000n+prio};
  }
  async function portalTx(from,mint,f,uri){
    const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),20000);
    try{
      const r=await fetch(PORTAL,{method:'POST',headers:{'content-type':'application/json'},signal:ctl.signal,body:JSON.stringify({publicKey:from,action:'create',tokenMetadata:{name:f.name,symbol:f.symbol,uri},mint,denominatedInSol:'true',amount:Number(f.buy)/1e9,slippage:10,priorityFee:Number(PRIO)/1e9,pool:'pump'})});
      if(!r.ok)throw new Error(`PumpPortal did not build the launch (HTTP ${r.status}). Check the form, then try again.`);
      return new Uint8Array(await r.arrayBuffer());
    }catch(e){if(e.name==='AbortError')throw new Error('PumpPortal did not answer in time. Try again.');if(/^PumpPortal/.test(e.message))throw e;throw new Error('PumpPortal could not be reached from this browser. Try again, or check a blocker.')}
    finally{clearTimeout(tm)}
  }
  const solNeed=buy=>6000000n+PRIO+10000n+(buy>0n?2860000n+buy*10175n/10000n:0n);
  const solTxt=l=>fmtAmt(l,9,l<1000000n?9:6)+' SOL';
  function solErr(v,f){
    const s=JSON.stringify(v.err),L=(v.logs||[]).join('\n'),c=/"Custom":(\d+)/.exec(s),n=c&&+c[1];
    if(/AccountNotFound|InvalidAccountForFee|InsufficientFunds/.test(s)||/insufficient lamports/i.test(L))return Object.assign(new Error('funds'),{funds:true});
    if(n===6043)return new Error('pump.fun allows a name of at most 32 bytes. Shorten it (emoji take 4 bytes each).');
    if(n===6044)return new Error('pump.fun allows a symbol of at most 13 bytes. Shorten it.');
    if(n===6045)return new Error('The metadata link is too long for pump.fun.');
    if(n===6021)return new Error(`The first buy of ${solTxt(f.buy)} is more than the new curve can sell. Use a smaller first buy.`);
    return new Error(`pump.fun refused the launch in simulation (${s.slice(0,120)}). Nothing was sent.`);
  }
  // simulate as the user; the payer's balance after it gives the exact SOL the launch takes
  async function simPump(u,from,f){
    const [sim,bal]=await Promise.all([solRpc('simulateTransaction',[b64enc(u),{encoding:'base64',sigVerify:false,replaceRecentBlockhash:true,commitment:'processed',accounts:{encoding:'base64',addresses:[from]}}]),solRpc('getBalance',[from,{commitment:'processed'}])]);
    const v=sim.value,b=BigInt(bal.value);
    if(v.err){const e=solErr(v,f);if(e.funds)throw new Error(`The wallet needs about ${solTxt(solNeed(f.buy))} on Solana (rent for the new accounts, ${f.buy>0n?'the first buy and its fees, ':''}network fee) and holds ${solTxt(b)}. Add SOL to ${shortA(from)}, then try again. Nothing was sent.`);throw e}
    const post=v.accounts&&v.accounts[0]?BigInt(v.accounts[0].lamports):null;
    return {bal:b,cost:post==null?solNeed(f.buy):b-post};
  }
  // one-time upload link from the Wren server, then straight to Pinata (public IPFS)
  async function pinFile(kind,blob,fname){
    let api='';try{api=BE.base()||''}catch(e){}
    if(!api)throw new Error('pump.fun launches need the Wren server for the image upload, and this page has none.');
    const r=await fetch(api+'/launch/pin',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(j.error==='pin_off'?'Image uploads to IPFS are not switched on for this Wren server. Nothing was sent.':(j.message?j.message+'.':`The upload link failed (HTTP ${r.status}).`)+' Nothing was sent.');
    const fd=new FormData();fd.append('network','public');fd.append('file',blob,fname);
    const up=await fetch(j.url,{method:'POST',body:fd}).catch(()=>null);const uj=up&&await up.json().catch(()=>null);
    const cid=uj&&uj.data&&uj.data.cid;
    if(!up||!up.ok||!/^[A-Za-z0-9]{46,100}$/.test(cid||''))throw new Error(`The ${kind==='image'?'image':'metadata'} upload to IPFS failed${up?` (HTTP ${up.status})`:''}. Nothing was sent. Try again.`);
    return cid;
  }
  async function pumpMeta(f,file){
    const img=await pinFile('image',file,file.name||'image');
    const m={name:f.name,symbol:f.symbol,description:f.desc,image:'https://ipfs.io/ipfs/'+img,showName:true,createdOn:'https://pump.fun'};
    if(f.x)m.twitter=f.x;if(f.tg)m.telegram=f.tg;if(f.web)m.website=f.web;
    const cid=await pinFile('metadata',new Blob([JSON.stringify(m)],{type:'application/json'}),'metadata.json');
    const uri='https://ipfs.io/ipfs/'+cid;if(bytesU8(uri)>200)throw new Error('The metadata link is too long for pump.fun.');
    return uri;
  }
  // wallet signs first, then the token key signs the bytes the wallet returned (the order Phantom asks for)
  async function solSign(w,u,mk){
    const st=w.w.features['solana:signTransaction'];
    if(st){
      const vs=st.supportedTransactionVersions;if(vs&&!vs.includes(0))throw new Error(`${w.w.name} cannot sign this kind of Solana transaction (v0). Try Phantom, Solflare or Backpack.`);
      let out;try{out=await st.signTransaction({account:w.acc,chain:SOLCH,transaction:u})}catch(e){if(e&&typeof e==='object')try{e.fromWallet=true}catch(x){}throw e}
      const s=(Array.isArray(out)?out[0]:out).signedTransaction,t=txParts(s);
      if(t.keys[0]!==w.from||t.keys[1]!==mk.addr)throw new Error('Your wallet changed who signs the launch. Nothing was sent.');
      const full=await addSig(s,mk);return {full,sig:b58enc(full.subarray(t.sigAt,t.sigAt+64)),bh:txFull(full).bh};
    }
    const sas=w.w.features['solana:signAndSendTransaction'];
    const pre=await addSig(u,mk);let out;
    try{out=await sas.signAndSendTransaction({account:w.acc,chain:SOLCH,transaction:pre,options:{preflightCommitment:'processed'}})}catch(e){if(e&&typeof e==='object')try{e.fromWallet=true}catch(x){}throw e}
    return {sent:true,sig:b58enc((Array.isArray(out)?out[0]:out).signature),bh:txFull(pre).bh};
  }
  async function solSend(full,sig,bh,onTick){
    const b=full?b64enc(full):'',send=()=>solRpc('sendTransaction',[b,{encoding:'base64',skipPreflight:false,preflightCommitment:'processed',maxRetries:5}]);
    if(full){try{await send()}catch(e){const L=((e.data&&e.data.logs)||[]).join('\n');if(/insufficient lamports|InsufficientFunds/i.test(e.message+L))throw new Error('The wallet no longer holds enough SOL for the launch. Nothing was sent.');throw new Error(`Solana refused the launch before sending it (${e.message.slice(0,140)}). Nothing was sent.`)}}
    for(let i=0;i<80;i++){
      await new Promise(r=>setTimeout(r,1500));if(onTick)onTick(i);
      const st=await solRpc('getSignatureStatuses',[[sig],{searchTransactionHistory:false}]).catch(()=>null),s=st&&st.value&&st.value[0];
      if(s){if(s.err)return {err:s.err};if(s.confirmationStatus==='confirmed'||s.confirmationStatus==='finalized')return {ok:true}}
      else if(i%2===1){const v=await solRpc('isBlockhashValid',[bh,{commitment:'processed'}]).catch(()=>null);if(v&&v.value===false){
        const again=await solRpc('getSignatureStatuses',[[sig],{searchTransactionHistory:true}]).catch(()=>null),s2=again&&again.value&&again.value[0];
        if(s2)return s2.err?{err:s2.err}:{ok:true};return {expired:true}}
        if(full)send().catch(()=>{})}
    }
    return {unknown:true};
  }

  /* ---------- launchpads ---------- */
  // Each EVM launchpad: prepare(form, from, salt) reads the live terms, builds the transaction, simulates it from the
  // user's address and returns {tx, rows, token}; tokenFrom(receipt) reads the new token's address from the logs.
  const PONS_F='0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e',PONS_R='0xe33E9E479dF8802cb0866d5d05258bEc4cF62948';
  const PONS_TP='(string,string,string,string,(string,string,string,string,string),address,uint16,bool,bytes32,bytes32)';
  // trade tax choices (percent of every buy and sell); some launchpads have a 1% minimum
  const TAXCH=min=>[...(min?[]:[[0,'None']]),...[1,2,3,4,5,6,7,8,9].map(n=>[n,n+'%'])];
  const taxOf=f=>Math.max(0,Math.min(9,parseInt(f.opt,10)||0));
  const PONS_ERR={CreatorTaxTooHigh:'Pons does not allow that much trade tax right now. Pick a lower one.',NotWhitelisted:'Pons launches are closed to the public right now.',LaunchFeeNotPaid:'The launch fee changed. Check again.',InvalidTokenParams:'Pons needs a name and a symbol.',
    LaunchEconomicsMismatch:'Pons changed its launch terms a moment ago. Check again.',LaunchConfigDisabled:'This Pons launch setup is switched off right now.',NotApprovedLauncher:'Pons launches are closed to the public right now.',
    NativeValueMismatch:'The amount sent did not match the fee plus the first buy. Check again.',ZeroAmount:'Enter a first buy above zero, or leave it empty.',CreatorTaxTooHigh:'The creator tax is above what Pons allows.'};
  const errSel=m=>Object.fromEntries(Object.keys(m).map(n=>[selector(n+(n==='LaunchEconomicsMismatch'?'(bytes32,bytes32)':n==='NativeValueMismatch'?'(uint256,uint256)':'()')),n]));
  let PONS_SEL=null;
  const CLK_F='0x572e88D3cD7f23E4241EB6ceDD96667271bF09A0';
  const CLK_TP='(address,(address,address,uint16,bool)[],string,string,string,bytes32,address,uint64,uint64,bool,string[],string[],(uint32,uint32,uint32,uint32,uint32,uint32,uint256),address,address,bool)';
  const CLK_ERR={LaunchCreationDisabled:'Clanker launches are switched off right now.',StaleConfig:'Clanker changed its settings a moment ago. Check again.',LaunchExpired:'The launch waited too long and expired. Check again.',
    LaunchSaltUsed:'This launch was already sent once. Check again for a new one.',InvalidTokenAddressSuffix:'The token address did not end in cccc. Check again.',InvalidLaunchBuyPayment:'The amount sent did not match the first buy. Check again.',InvalidLaunchBuyParams:'The first buy is too small. Try a larger one.',InvalidConfig:'Clanker refused these settings.'};
  let CLK_S=null;const CLK_SEL=()=>CLK_S||(CLK_S=Object.fromEntries([['LaunchCreationDisabled','()'],['StaleConfig','(uint64,uint64)'],['LaunchExpired','(uint64)'],['LaunchSaltUsed','(bytes32)'],['InvalidTokenAddressSuffix','(address)'],['InvalidLaunchBuyPayment','(uint256,uint256)'],['InvalidLaunchBuyParams','()'],['InvalidConfig','()']].map(([n,a])=>[selector(n+a),n])));
  const FLAP_P='0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0',FLAP_IMPL='0x88881b6f03090462a969eC7f48385744Eeb63333';
  const FLAP_TP='(string,string,string,uint8,bytes32,uint8,address,uint256,bytes,bytes32,bytes,uint8,uint16,uint16,uint64,uint64,address,uint8,(uint8,uint16,address,address,uint256)[4])';
  const FLAP_TP6='(string,string,string,uint8,bytes32,uint8,address,uint256,address,bytes,bytes32,bytes,uint8,uint8,uint16,uint16,uint64,uint64,uint16,uint16,uint16,uint16,uint256,address,address,uint8)';
  const FLAP_IMPL_TAX='0x024f18294970B5c76c0691b87f138A0317156422';
  const FLAP_ERR={VanityAddressRequirementNotMet:'The token address did not end in 8888. Check again.',InsufficientEth:'The amount sent did not match the first buy. Check again.',TokenAlreadyStaged:'Someone took this token address first. Check again for a new one; only gas was lost if it was sent.',
    FlapSaltLockedByAnotherUser:'That token address is reserved by someone else. Check again for a new one.',RateLimitExceeded:'flap.sh is limiting launches from this wallet right now. Try again later.',SpammerBlocked:'flap.sh refuses launches from this wallet.',FeatureDisabled:'flap.sh has switched these launches off right now.'};
  const FLAP_SEL={'0xca4c5b2d':'VanityAddressRequirementNotMet','0x3ebbc337':'InsufficientEth','0x524b4af7':'TokenAlreadyStaged','0xe28f4b71':'FlapSaltLockedByAnotherUser','0xa7382e9b':'RateLimitExceeded','0x148e6157':'SpammerBlocked','0xac5f6092':'FeatureDisabled'};
  const MON_REG='0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7';
  const MON_ERR={LaunchesPaused:'Montra launches are paused right now.',ConfigDisabled:'This Montra trading fee is switched off right now. Pick another.',InvalidConfigId:'Montra does not offer that trading fee.',
    IncorrectValue:'The launch fee changed. Check again.',FirstBuySlippage:'The first buy would get less than quoted. Check again.',EmptyString:'Montra needs a name and a symbol.',FailedDeployment:'This launch was already sent once. Check again for a new one.'};
  const MON_SEL={'0x07b3e48e':'LaunchesPaused','0x33eeccd9':'ConfigDisabled','0x0de68793':'InvalidConfigId','0xd2ade556':'IncorrectValue','0xccaf07eb':'FirstBuySlippage','0xecd7b0d1':'EmptyString','0xb06ebf3d':'FailedDeployment'};
  const PADS=[
    {k:'pons',chain:'rh',pad:'Pons',site:'https://ponsfamily.com',siteL:'ponsfamily.com',kind:'evm',img:'url',ready:true,beta:false,
     what:'Bonding curve on Robinhood Chain. The token moves to a Uniswap v4 pool when the curve fills.',
     page:a=>'https://ponsfamily.com/launchpad/'+a.toLowerCase(),
     opts:{id:'lchTier',label:'Trade tax',help:'Your own tax on every buy and sell, on top of Pons\'s trading fee. All of it is paid to you.',choices:TAXCH(false)},
     async prepare(f,from,salt){
       const tax=taxOf(f);
       const [feeH,econ,cfg,maxH]=await Promise.all([ethCall('rh',PONS_F,selector('launchFee()')),ethCall('rh',PONS_F,selector('previewLaunchEconomics(uint256,address)')+word(0)+word(0)),ethCall('rh',PONS_F,selector('getLaunchConfig(uint256)')+word(0)),ethCall('rh',PONS_F,selector('maxCreatorTaxBps()'))]);
       const fee=BigInt(feeH),c=wordsOf(cfg),supply=BigInt(c[0]),grad=BigInt(c[3]);
       if(BigInt(tax*100)>BigInt(maxH))throw new Error(`Pons allows a trade tax of at most ${Number(BigInt(maxH))/100}% right now. Pick a lower one.`);
       if(BigInt(c[6])===0n)throw new Error(PONS_ERR.LaunchConfigDisabled);
       const params=[f.name,f.symbol,f.image,f.desc,[f.x,f.tg,'',f.web,''],from,tax*100,false,'0x'+String(econ).slice(2,66),salt];
       const build=min=>f.buy>0n
         ?{from,to:PONS_R,value:fee+f.buy,data:calldata('launchAndBuy('+PONS_TP+',uint256,address,uint256,uint256,address,address[])',[params,0,ZERO,f.buy,min,from,[]])}
         :{from,to:PONS_F,value:fee,data:calldata('launchToken('+PONS_TP+',uint256,address)',[params,0,ZERO])};
       let tx=build(0n),out;
       try{out=wordsOf(await simulate('rh',tx))}catch(e){throw explain(e,'Pons')}
       const token=asAddr(out[0]),got=f.buy>0n?BigInt(out[2]):0n;
       // the first buy settles in the same transaction that opens the curve, so nobody can trade in between;
       // the 1% floor only guards against the launch terms changing before the transaction lands
       if(f.buy>0n)tx=build(got*99n/100n);
       return {tx,token,beta:tax?'A Pons trade tax':'',rows:[['Launch fee',fmtAmt(fee)+' ETH, to Pons'],
         ...(f.buy>0n?[['First buy',fmtAmt(f.buy)+' ETH'],['You receive',`${fmtAmt(got,18,0)} ${esc(f.symbol)} (${(Number(got*10000n/supply)/100).toFixed(2)}% of ${fmtAmt(supply,18,0)})`]]:[]),
         ['Trade tax',tax?`${tax}% on every buy and sell, on top of Pons's fee, paid to ${shortA(from)}`:'None'],
         ['Creator fees','Paid to '+shortA(from)],['Graduation',`At ${fmtAmt(grad,18,3)} ETH in the curve`]]};
     },
     tokenFrom(r){const t=k256('TokenLaunched(address,address,address,address,uint256,uint256)');const l=(r.logs||[]).find(l=>l.address.toLowerCase()===PONS_F&&l.topics[0]===t);return l?asAddr(l.topics[1]):null},
     errors(d){PONS_SEL=PONS_SEL||errSel(PONS_ERR);const n=PONS_SEL[String(d).slice(0,10)];return n?PONS_ERR[n]:null}},
    {k:'pump',chain:'sol',pad:'pump.fun',site:'https://pump.fun',siteL:'pump.fun',kind:'sol',img:'file',maxImg:4*1024*1024,ready:false,beta:false,what:'Bonding curve on Solana.',why:'pump.fun launches need image uploads to IPFS, and they are not switched on for this Wren server yet.',page:m=>'https://pump.fun/coin/'+m},
    {k:'clanker',chain:'base',pad:'Clanker',site:'https://clanker.world',siteL:'clanker.world',kind:'evm',img:'url',ready:true,beta:false,
     what:'Clanker v5 on Base: a Uniswap v4 pool from the first block, with a 1% to 9% trade tax in ETH.',
     page:a=>'https://clanker.world/clanker/'+a,
     opts:{id:'lchTier',label:'Trade tax',help:'Charged on every buy and sell, in ETH. Clanker keeps 0.5% of each trade (0.6% to 0.9% when the tax is 6% to 9%); the rest is yours.',choices:TAXCH(true)},
     async prepare(f,from){
       const tax=Math.max(1,taxOf(f)),cut=Math.min(1,Math.max(0.5,tax/10)),pc=n=>String(+n.toFixed(2));
       const F=CLK_F,g=sel=>ethCall('base',F,selector(sel));
       const [ver,fee,on,dep,hook,blk]=await Promise.all([g('configVersion()'),g('nativeLaunchFee()'),g('launchCreationEnabled()'),g('tokenDeployer()'),g('hook()'),rpc('base','eth_getBlockByNumber',['latest',false])]);
       if(BigInt(on)===0n)throw new Error('Clanker launches are switched off right now.');
       const links=[[f.x,'x'],[f.tg,'telegram'],[f.web,'website']].filter(l=>l[0]).map(([url,platform])=>({platform,url}));
       const meta=JSON.stringify({description:f.desc,socialMediaUrls:links,auditUrls:[]}),ctx=JSON.stringify({interface:N,platform:'',messageId:'',id:''});
       const st={from,fee:BigInt(fee),ver:BigInt(ver),dep:asAddr(dep),hook:asAddr(hook),salt:'0x'+'0'.repeat(64),buy:f.buy,min:1n,token:null,now:BigInt(blk.timestamp)};
       const params=()=>[ZERO,[],f.name,f.symbol,'',st.salt,ZERO,st.ver,st.now+(st.buy>0n?300n:1200n),true,['image','metadata','context'],[f.image,meta,ctx],[tax*1000000,tax*1000000,100000000,0,0,0,0],from,ZERO,true];
       // Clanker v5 only accepts a token address ending in cccc: find a salt for this account and these exact
       // token texts (the address depends on both) before anything else
       const ich=hexBytes(await ethCall('base',F,selector('launchTokenInitCodeHash('+CLK_TP+')')+encList([parseType(CLK_TP)],[params()])));
       const buf=new Uint8Array(64),pre=new Uint8Array(85),h=new Uint8Array(32);
       buf.set(hexBytes(from.slice(2)),12);buf.set(crypto.getRandomValues(new Uint8Array(32)),32);pre[0]=0xff;pre.set(hexBytes(st.dep.slice(2)),1);pre.set(ich,53);
       await mine(()=>{keccak(buf,h);pre.set(h,21);keccak(pre,h);if(h[30]===0xcc&&h[31]===0xcc)return true;for(let i=63;i>=32&&++buf[i]===256;i--)buf[i]=0;return false},'Finding a token address ending in cccc, as Clanker requires');
       st.salt=bytesHex(buf.subarray(32));st.token=asAddr(bytesHex(h));
       const route=()=>'0x'+encList([parseType('(uint8,address,address,address,uint24,int24,address,bytes)[]')],[[[2,ZERO,st.token,ZERO,0,200,st.hook,'0x']]]);
       const build=()=>st.buy>0n
         ?{from,to:F,value:st.fee+st.buy,data:calldata('createLaunchAndBuy('+CLK_TP+',(address,uint256,uint256,bytes))',[params(),[ZERO,st.buy,st.min,route()]])}
         :{from,to:F,value:st.fee,data:calldata('createLaunch('+CLK_TP+')',[params()])};
       let out;try{out=wordsOf(await simulate('base',build()))}catch(e){throw explain(e,'Clanker')}
       if(asAddr(out[0]).toLowerCase()!==st.token.toLowerCase())throw new Error('Clanker would create the token at another address than the one found. Nothing was sent.');
       let got=0n;if(st.buy>0n){got=BigInt(out[2]);st.min=got*99n/100n;if(st.min===0n)throw new Error('The first buy is too small to get any tokens.')}
       // the deadline is set again from the latest block right before signing (finalize), so a slow review does not expire it
       this.st=st;this.build=build;this.params=params;
       return {tx:build(),token:st.token,beta:tax>1?'A Clanker trade tax above 1%':'',rows:[['Launch fee',st.fee>0n?fmtAmt(st.fee)+' ETH, to Clanker':'None (Clanker charges 0 today)'],
         ...(st.buy>0n?[['First buy',fmtAmt(st.buy)+` ETH, ${tax}% tax included`],['You receive',`${fmtAmt(got,18,0)} ${esc(f.symbol)} (${(Number(got*10000n/10n**27n)/100).toFixed(2)}% of 1,000,000,000)`]]:[]),
         ['Trade tax',`${tax}% of every buy and sell, in ETH. Clanker keeps ${pc(cut)}% of each trade; ${pc(tax-cut)}% is yours to claim at ${shortA(from)}`],['Anti-snipe','For 20 seconds, other buyers pay a fee that falls from 99%']]};
     },
     async finalize(q){const st=this.st;if(!st)return q.tx;const b=await rpc('base','eth_getBlockByNumber',['latest',false]);st.now=BigInt(b.timestamp);return this.build()},
     tokenFrom(r){const t='0x207384e895174175cc774fe7f7457b37c382f27ebf53d37d5257b862f80eaf9c';const l=(r.logs||[]).find(l=>l.address.toLowerCase()===CLK_F.toLowerCase()&&l.topics[0]===t);return l?asAddr(l.topics[1]):null},
     errors(d){const n=CLK_SEL()[String(d).slice(0,10)];return n?CLK_ERR[n]:null}},
    {k:'bnb',chain:'bnb',pad:'flap.sh',site:'https://flap.sh',siteL:'flap.sh',kind:'evm',img:'file',maxImg:3*1024*1024,ready:true,beta:false,
     what:'Bonding curve on BNB Chain. The token moves to PancakeSwap when 80% is sold.',
     page:a=>'https://flap.sh/bnb/'+a.toLowerCase(),
     opts:{id:'lchTier',label:'Trade tax',help:'None makes a standard flap.sh token. With a tax, every buy and sell pays it; after flap.sh\'s protocol share, the rest goes to you. A tax token\'s address ends in 7777.',choices:TAXCH(false)},
     async prepare(f,from){
       const tax=taxOf(f),sfx=tax?0x77:0x88,hx=tax?'7777':'8888';
       const [ver]=await Promise.all([ethCall('bnb',FLAP_P,selector('version()')).catch(()=>'')]);
       // flap.sh only accepts a token address ending in 8888 (7777 for a tax token); the address depends on the salt alone
       const ich=hexBytes(keccak(hexBytes('3d602d80600a3d3981f3363d3d373d3d3d363d73'+(tax?FLAP_IMPL_TAX:FLAP_IMPL).slice(2)+'5af43d82803e903d91602b57fd5bf3')));
       const pre=new Uint8Array(85),h=new Uint8Array(32),salt=crypto.getRandomValues(new Uint8Array(32));
       pre[0]=0xff;pre.set(hexBytes(FLAP_P.slice(2)),1);pre.set(salt,21);pre.set(ich,53);
       await mine(()=>{keccak(pre,h);if(h[30]===sfx&&h[31]===sfx)return true;for(let i=52;i>=21&&++pre[i]===256;i--)pre[i]=0;return false},`Finding a token address ending in ${hx}, as flap.sh requires`);
       const st={from,salt:bytesHex(pre.subarray(21,53)),token:asAddr(bytesHex(h)),meta:'',buy:f.buy};
       const [code,lock]=await Promise.all([rpc('bnb','eth_getCode',[st.token,'latest']),ethCall('bnb',FLAP_P,selector('getSaltLock(bytes32)')+st.salt.slice(2))]);
       if(code&&code!=='0x'||BigInt(wordsOf(lock)[0]||0)!==0n)throw new Error('That token address is taken. Press Check again for a new one.');
       const build=()=>tax
         ?{from,to:FLAP_P,value:st.buy,data:calldata('newTokenV6('+FLAP_TP6+')',[[f.name,f.symbol,st.meta,1,st.salt,1,ZERO,st.buy,from,'0x','0x'+'0'.repeat(64),'0x',0,0,tax*100,tax*100,3153600000,86400,10000,0,0,0,10n**22n,ZERO,ZERO,6]])}
         :({from,to:FLAP_P,value:st.buy,data:calldata('newTokenV7('+FLAP_TP+')',[[f.name,f.symbol,st.meta,1,st.salt,3,ZERO,st.buy,'0x','0x'+'0'.repeat(64),'0x',0,0,0,0,2592000,ZERO,7,[[2,10000,ZERO,ZERO,10n**22n],[0,0,ZERO,ZERO,0],[0,0,ZERO,ZERO,0],[0,0,ZERO,ZERO,0]]]])});
       let out;try{out=wordsOf(await simulate('bnb',build()))}catch(e){throw explain(e,'flap.sh')}
       if(asAddr(out[0]).toLowerCase()!==st.token.toLowerCase())throw new Error('flap.sh would create the token at another address than the one found. Nothing was sent.');
       this.st=st;this.build=build;this.f=f;
       return {tx:build(),token:st.token,beta:tax?'A flap.sh tax token':'',rows:[['Launch fee','None (flap.sh charges 0 today)'],
         ...(st.buy>0n?[['First buy',fmtAmt(st.buy)+(tax?' BNB':' BNB, no fee on your own first buy')]]:[]),
         ...(tax?[['Trade tax',`${tax}% on every buy and sell. After flap.sh's protocol share, the rest goes to ${shortA(from)}`],['Trading','1% fee on the curve, then PancakeSwap']]
           :[['Trading','1% fee on the curve. After PancakeSwap, LP fees go to holders of 10,000+ tokens']]),['Image','Uploaded to flap.sh when you press Launch']]};
     },
     // the image and text go to flap.sh's own upload only once you press Launch; the CID it returns is the token's metadata
     async finalize(q,f,from){
       const st=this.st;if(!st)return q.tx;if(!S.file)throw new Error('Choose an image file for the token.');
       msg(`${I('activity')}<span>Uploading the image and details to flap.sh…</span>`);
       const cut=v=>v?String(v).slice(0,500):null;
       const ops={query:'mutation Create($file: Upload!, $meta: MetadataInput!) { create(file: $file, meta: $meta) }',variables:{file:null,meta:{description:cut(f.desc)||'',website:cut(f.web),twitter:cut(f.x),telegram:cut(f.tg),creator:from}}};
       const fd=new FormData();fd.append('operations',JSON.stringify(ops));fd.append('map','{"0":["variables.file"]}');fd.append('0',S.file,S.file.name);
       let j;try{const r=await fetch('https://funcs.flap.sh/api/upload',{method:'POST',body:fd});j=await r.json().catch(()=>null);if(!r.ok&&!j)throw new Error('HTTP '+r.status)}
       catch(e){throw new Error(`flap.sh did not take the image upload (${e.message||e}). Nothing was sent.`)}
       const cid=j&&j.data&&j.data.create;if(!cid||!/^[A-Za-z0-9]{40,100}$/.test(cid))throw new Error(`flap.sh did not take the image upload (${esc((j&&j.errors&&j.errors[0]&&j.errors[0].message)||'no CID in the answer')}). Nothing was sent.`);
       st.meta=cid;return this.build();
     },
     tokenFrom(r){const t='0x504e7f360b2e5fe33cbaaae4c593bc55305328341bf79009e43e0e3b7f699603';const l=(r.logs||[]).find(l=>l.address.toLowerCase()===FLAP_P.toLowerCase()&&l.topics[0]===t);return l?asAddr(wordsOf(l.data)[3]):null},
     errors(d){const n=FLAP_SEL[String(d).slice(0,10)];return n?FLAP_ERR[n]:null}},
    {k:'montra',chain:'ely',pad:'Montra',site:'https://montramarkets.xyz',siteL:'montramarkets.xyz',kind:'evm',img:'url',ready:true,beta:false,
     what:'Uniswap v4 pool on Elysium from the first block, in HYPE.',
     opts:{id:'lchTier',label:'Trading fee',help:'Charged on every trade in the pool. Your wallet receives the creator share.',choices:[[0,'1%'],[1,'2%'],[2,'3%'],[3,'5%'],[4,'10%']]},
     page:a=>'https://montramarkets.xyz/token/'+a.toLowerCase(),
     async prepare(f,from,salt){
       const F=asAddr(await ethCall('ely',MON_REG,selector('get(bytes32)')+'666163746f7279'.padEnd(64,'0')));
       if(!isAddr(F)||F===ZERO)throw new Error('Could not find the Montra launch factory on Elysium.');
       this.F=F.toLowerCase();
       const id=Number(f.opt||0);if(!(id>=0&&id<=4))throw new Error('Pick a trading fee.');
       const [en,feeH,cfg]=await Promise.all([ethCall('ely',F,selector('launchEnabled()')),ethCall('ely',F,selector('launchFee()')),ethCall('ely',F,selector('getConfig(uint256)')+word(id))]);
       if(BigInt(en)===0n)throw new Error(MON_ERR.LaunchesPaused);
       const c=wordsOf(cfg),fee=BigInt(feeH);
       if(BigInt(c[18])===0n||BigInt(c[19])===0n)throw new Error(MON_ERR.ConfigDisabled);
       if(asAddr(c[1])!==ZERO)throw new Error('This Montra setup is not priced in HYPE. Pick another trading fee.');
       const norm=u=>u?new URL(u).href:'';
       const P=min=>[f.name,f.symbol,'',[f.image,f.desc,[norm(f.tg),norm(f.x),'',norm(f.web),'']],id,0,salt,[],[],f.buy,min,[0,0,'0x'+'0'.repeat(64),'0x'+'0'.repeat(64)]];
       const SIG='launch((string,string,string,(string,string,(string,string,string,string,string)),uint256,uint256,bytes32,address[],uint16[],uint256,uint256,(uint256,uint8,bytes32,bytes32)))';
       const build=min=>({from,to:F,value:fee+f.buy,data:calldata(SIG,[P(min)])});
       let got=0n;
       if(f.buy>0n){
         // the first buy is the pool's first trade, so its result is exact: ask for an impossible minimum and read
         // what it would have received from the FirstBuySlippage(received, minimum) revert
         try{await simulate('ely',build((1n<<256n)-1n));throw new Error('Montra did not quote the first buy.')}
         catch(e){const d=revertData(e);if(!d.startsWith('0xccaf07eb'))throw explain(e,'Montra');got=BigInt('0x'+d.slice(10,74))}
       }
       const tx=build(got*99n/100n);let out;
       try{out=wordsOf(await simulate('ely',tx))}catch(e){throw explain(e,'Montra')}
       const supply=BigInt(c[2]);
       return {tx,token:asAddr(out[0]),rows:[['Launch fee',fee>0n?fmtAmt(fee)+' HYPE, to Montra':'None (Montra charges 0 today)'],
         ...(f.buy>0n?[['First buy',fmtAmt(f.buy)+' HYPE, pool fee included'],['You receive',`${fmtAmt(got,18,0)} ${esc(f.symbol)} (${(Number(got*10000n/supply)/100).toFixed(2)}% of ${fmtAmt(supply,18,0)})`]]:[]),
         ['Trading fee',(Number(BigInt(c[7]))/1e4)+'% per trade · creator share to '+shortA(from)]]};
     },
     tokenFrom(r){const t='0x4961817ce3ab7655aeb0a1693c07f08a5b793c56901461b33bb3753758244c6f';const l=(r.logs||[]).find(l=>l.address.toLowerCase()===this.F&&l.topics[0]===t);return l?asAddr(l.topics[1]):null},
     errors(d){const n=MON_SEL[String(d).slice(0,10)];return n?MON_ERR[n]:null}},
  ];
  const padOf=k=>PADS.find(p=>p.k===k)||PADS[0];
  function explain(e,pad){
    const d=revertData(e),p=PADS.find(x=>x.pad===pad);const m=d&&p&&p.errors&&p.errors(d);
    if(m)return new Error(m+' Nothing was sent.');
    const raw=(e&&e.message||String(e)).replace(/\.$/,'');
    if(/insufficient funds/i.test(raw))return new Error('The simulation needs more in the wallet than it holds. Nothing was sent.');
    return new Error(`${pad} would refuse this launch (${raw}${d?', error '+d.slice(0,10):''}). Nothing was sent.`);
  }

  /* ---------- form ---------- */
  const S={pad:ls.get('launchPad')||'pons',busy:false,q:null,qKey:'',salt:null,res:null,file:null,fileUrl:'',mint:null,up:null,pin:false};
  const LIM={name:32,symbol:10,desc:500};
  const nat=p=>p.kind==='sol'?'SOL':EVM[p.chain].native;
  const DEC=p=>p.kind==='sol'?9:18;
  function readForm(){
    const v=id=>(($('#'+id)||{}).value||'').trim(),p=padOf(S.pad);
    return {name:v('lchName'),symbol:v('lchSym').replace(/^\$/,''),desc:v('lchDesc'),image:v('lchImg'),x:v('lchX'),tg:v('lchTg'),web:v('lchWeb'),buyS:v('lchBuy'),opt:v('lchTier'),buy:parseAmt(v('lchBuy'),DEC(p)),agree:!!($('#lchOk')||{}).checked};
  }
  const keyOf=f=>JSON.stringify([S.pad,f.name,f.symbol,f.desc,f.image,f.x,f.tg,f.web,f.buyS,f.opt,S.file&&S.file.name,S.file&&S.file.size]);
  const okUrl=u=>!u||/^https:\/\/[^\s]+$/i.test(u);
  function validate(f,p){
    if(!p.ready)throw new Error(`${p.pad} is not available here yet.`);
    if(!f.name)throw new Error('Give the token a name.');if(f.name.length>LIM.name)throw new Error(`The name is at most ${LIM.name} characters.`);
    if(!f.symbol)throw new Error('Give the token a symbol, e.g. WREN.');if(!/^[A-Za-z0-9]{1,10}$/.test(f.symbol))throw new Error('The symbol is 1 to 10 letters or digits, no spaces.');
    if(p.kind==='sol'&&bytesU8(f.name)>32)throw new Error('pump.fun allows a name of at most 32 bytes. Shorten it (emoji take 4 bytes each).');
    if(f.desc.length>LIM.desc)throw new Error(`The description is at most ${LIM.desc} characters.`);
    if(p.img==='url'){if(!f.image)throw new Error('Add a link to the token image.');if(!/^(https:\/\/|ipfs:\/\/)[^\s]+$/i.test(f.image))throw new Error('The image link must start with https:// or ipfs://.')}
    if(p.img==='file'&&!S.file)throw new Error('Choose an image file for the token.');
    if(!okUrl(f.web))throw new Error('The website must start with https://.');
    for(const [l,u] of [['X',f.x],['Telegram',f.tg]])if(!okUrl(u))throw new Error(`The ${l} link must be a full https:// link.`);
    if(f.buy==null)throw new Error(`The first buy is a number of ${nat(p)}, e.g. 0.01.`);
  }

  /* ---------- check and launch ---------- */
  const msg=(t,kind='')=>{const m=$('#lchMsg');if(m){m.className='stk-msg '+kind;m.innerHTML=t;if(kind&&m.scrollIntoView)m.scrollIntoView({block:'nearest',behavior:'smooth'})}};
  // vanity-address search: try(i) is one attempt; yields to the page every 4096 tries so it stays responsive
  async function mine(step,label){
    const t0=Date.now();
    for(let i=1;i<=3000000;i++){if(step())return i;
      if((i&4095)===0){msg(`${I('activity')}<span>${label}… ${(i/1000).toFixed(0)}k tries</span>`);await new Promise(r=>setTimeout(r,0))}}
    throw new Error('No matching token address was found. Press Check again.');
  }
  const ethTxt=(w,n)=>fmtAmt(w,18,w<10n**15n?8:5)+' '+n;
  async function check(){
    if(S.busy)return;const p=padOf(S.pad),f=readForm();
    try{validate(f,p)}catch(e){return msg(`${I('alert')}<span>${esc(e.message)}</span>`,'bad')}
    S.busy=true;S.q=null;paint();
    try{
      if(p.kind==='sol'){await checkSol(p,f);S.qKey=keyOf(f);msg('');return}
      msg(`${I('wallet')}<span>Connecting your wallet on ${EVM[p.chain].name}…</span>`);
      const w=await evmWallet(p.chain);
      const k=keyOf(f);if(S.qKey!==k||!S.salt)S.salt=rand32();
      msg(`${I('activity')}<span>Simulating the launch on ${EVM[p.chain].name}…</span>`);
      const q=await p.prepare(f,w.from,S.salt);
      const C=EVM[p.chain];
      const [gasH,gp,bal]=await Promise.all([simulate(p.chain,q.tx,'eth_estimateGas').catch(e=>{throw explain(e,p.pad)}),rpc(p.chain,'eth_gasPrice',[]),rpc(p.chain,'eth_getBalance',[w.from,'latest'])]);
      q.gas=BigInt(gasH);q.net=q.gas*BigInt(gp);q.total=BigInt(q.tx.value)+q.net;q.bal=BigInt(bal);q.from=w.from;q.native=C.native;
      S.q=q;S.qKey=k;msg('');
    }catch(e){fail(e)}
    finally{S.busy=false;paint()}
  }
  async function checkSol(p,f){
    msg(`${I('wallet')}<span>Connecting your Solana wallet…</span>`);
    const w=await solWallet();
    if(!S.mint)S.mint=await mintKey();
    msg(`${I('activity')}<span>Asking PumpPortal to build the launch…</span>`);
    const u=await portalTx(w.from,S.mint.addr,f,URI_PH);
    msg(`${I('shield')}<span>Checking PumpPortal's transaction…</span>`);
    const v=await vetPump(u,{from:w.from,mint:S.mint.addr,name:f.name,symbol:f.symbol,uri:URI_PH,buy:f.buy});
    msg(`${I('activity')}<span>Simulating the launch on Solana…</span>`);
    const s=await simPump(u,w.from,f);
    const rows=[['Launchpad','pump.fun · transaction built by <a href="https://pumpportal.fun" target="_blank" rel="noopener">PumpPortal</a>, checked by '+N],
      ['Creating the coin','Free on pump.fun. Rent for the new accounts is in the total'],
      ['First buy',f.buy>0n?`${solTxt(f.buy)} into the curve, plus about 1.75%: 0.95% to pump.fun, 0.30% creator fee to your own creator vault, 0.5% to PumpPortal`:'None'],
      ['Trading','pump.fun takes a fee on each trade on the curve; part of it goes to your creator vault on pump.fun, where you claim it'],
      ['Image','Uploaded to IPFS when you press Launch'],
      ['Network fee',`About ${solTxt(v.fee)}`]];
    S.q={kind:'sol',from:w.from,mint:S.mint.addr,rows,total:s.cost,bal:s.bal,token:S.mint.addr};
  }
  async function launchSol(p,f,q){
    const w=await solWallet();
    if(w.from!==q.from){S.q=null;throw new Error(`Your wallet is now on ${shortA(w.from)}, not ${shortA(q.from)}. Press Check again.`)}
    const k=keyOf(f);
    if(!S.up||S.up.k!==k){msg(`${I('activity')}<span>Uploading the image and details to IPFS…</span>`);S.up={k,uri:await pumpMeta(f,S.file)}}
    msg(`${I('activity')}<span>Asking PumpPortal to build the launch…</span>`);
    const u=await portalTx(w.from,S.mint.addr,f,S.up.uri);
    msg(`${I('shield')}<span>Checking the transaction and simulating it once more…</span>`);
    await vetPump(u,{from:w.from,mint:S.mint.addr,name:f.name,symbol:f.symbol,uri:S.up.uri,buy:f.buy});
    const s=await simPump(u,w.from,f);
    if(s.cost>q.total+500000n){S.q=null;throw new Error(`The launch now costs ${solTxt(s.cost)}, more than the ${solTxt(q.total)} checked. Press Check again. Nothing was sent.`)}
    msg(`${I('wallet')}<span>Confirm the launch in ${esc(w.w.name)}…</span>`);
    const sg=await solSign(w,u,S.mint);
    remember({pad:p.k,chain:'sol',name:f.name,symbol:f.symbol,hash:sg.sig,token:S.mint.addr,at:Date.now(),state:'sent'});
    msg(`${I('activity')}<span>Sent. Waiting for Solana… <a href="${SOLX.tx}${sg.sig}" target="_blank" rel="noopener">${shortA(sg.sig)}</a></span>`);
    const r=await solSend(sg.full,sg.sig,sg.bh);
    if(r.err){remember({hash:sg.sig,state:'failed'});throw new Error(`The launch failed on Solana and created nothing. Only the network fee was spent. See ${shortA(sg.sig)} on Solscan.`)}
    if(r.expired){remember({hash:sg.sig,state:'failed'});throw new Error('The launch expired before it landed, so nothing was created. Press Launch again; it keeps the same token address.')}
    if(r.unknown)throw new Error(`The launch was sent but is not confirmed yet. Check ${shortA(sg.sig)} on Solscan before trying again.`);
    remember({hash:sg.sig,state:'done'});
    S.res={p,token:S.mint.addr,hash:sg.sig,name:f.name,symbol:f.symbol};S.q=null;S.qKey='';S.mint=null;S.up=null;msg('');
  }
  async function launch(){
    if(S.busy)return;const p=padOf(S.pad),f=readForm(),q=S.q;
    if(!q||S.qKey!==keyOf(f))return msg(`${I('alert')}<span>The form changed since the check. Press Check again.</span>`,'bad');
    if(!f.agree)return msg(`${I('alert')}<span>Tick the box above the button first.</span>`,'bad');
    S.busy=true;paint();
    try{
      if(p.kind==='sol'){await launchSol(p,f,q);return}
      const C=EVM[p.chain];const w=await evmWallet(p.chain);
      if(w.from.toLowerCase()!==q.from.toLowerCase()){S.q=null;throw new Error(`Your wallet is now on ${shortA(w.from)}, not ${shortA(q.from)}. Press Check again.`)}
      // last steps that must happen at signing time (a fresh deadline, flap.sh's image upload)
      const fin=p.finalize?await p.finalize(q,f,w.from):q.tx;
      msg(`${I('activity')}<span>Checking ${C.name} once more…</span>`);
      const tx={from:w.from,to:fin.to,data:fin.data,value:'0x'+BigInt(fin.value).toString(16)};
      let gas;try{gas=BigInt(await rpc(p.chain,'eth_estimateGas',[tx,'latest']))}catch(e){
        if(/insufficient funds/i.test(e&&e.message||''))throw new Error(`The wallet needs about ${ethTxt(q.total,C.native)} on ${C.name} (fee${f.buy>0n?', first buy':''} and gas) and holds less. Add ${C.native} on ${C.name} to ${shortA(w.from)}, then try again. Nothing was sent.`);
        throw explain(e,p.pad)}
      tx.gas='0x'+(gas*5n/4n).toString(16);
      msg(`${I('wallet')}<span>Confirm the launch in your wallet…</span>`);
      let hash;try{hash=await w.eth.request({method:'eth_sendTransaction',params:[tx]})}catch(e){if(e&&typeof e==='object')try{e.fromWallet=true}catch(x){}throw e}
      remember({pad:p.k,chain:p.chain,name:f.name,symbol:f.symbol,hash,token:q.token,at:Date.now(),state:'sent'});
      msg(`${I('activity')}<span>Sent. Waiting for ${C.name}… <a href="${C.tx}${hash}" target="_blank" rel="noopener">${shortA(hash)}</a></span>`);
      let r=null;for(let i=0;i<150&&!r;i++){r=await rpc(p.chain,'eth_getTransactionReceipt',[hash]).catch(()=>null);if(!r)await new Promise(x=>setTimeout(x,i<20?600:2000))}
      if(!r)throw new Error(`The launch was sent but is not confirmed yet. Check ${shortA(hash)} on the explorer before trying again.`);
      if(r.status!=='0x1'){remember({hash,state:'failed'});throw new Error(`The launch failed on-chain and created nothing. Only gas was spent. See ${shortA(hash)} on the explorer.`)}
      const token=p.tokenFrom(r)||q.token;
      remember({hash,token,state:'done'});
      S.res={p,token,hash,name:f.name,symbol:f.symbol};S.q=null;S.qKey='';S.salt=null;msg('');
    }catch(e){fail(e)}
    finally{S.busy=false;paint()}
  }
  function fail(e){
    const m=e&&e.message||String(e);
    if(e&&(e.code===4001||/reject|denied|cancel/i.test(m)))return msg(`${I('alert')}<span>Cancelled in your wallet. Nothing was sent.</span>`,'bad');
    if(e&&e.fromWallet)return msg(`${I('alert')}<span>Your wallet did not send the launch (“${esc(m.replace(/\.$/,''))}”). Nothing was sent. Press Launch again, or try another wallet app.</span>`,'bad');
    msg(`${I('alert')}<span>${esc(m)}</span>`,'bad');
  }
  // launches from this browser, newest first (kept only in this browser)
  function launches(){try{return JSON.parse(ls.get('launches')||'[]')}catch(e){return []}}
  function remember(x){let L=launches();const i=L.findIndex(l=>l.hash===x.hash);if(i>=0)L[i]={...L[i],...x};else L.unshift(x);ls.set('launches',JSON.stringify(L.slice(0,20)))}

  /* ---------- page ---------- */
  const chainName=k=>k==='sol'?'Solana':EVM[k].name;
  const CX=k=>k==='sol'?SOLX:EVM[k];
  function pickHTML(){
    return `<div class="lch-pick">${PADS.map(p=>`<button class="card lch-pad ${p.k===S.pad?'on':''}" data-lchpad="${p.k}"${S.busy?' disabled':''}>
      <span class="lch-ch">${ci(p.chain,18)}<span>${chainName(p.chain)}</span></span><b>${p.pad}</b><small>${p.what}</small>
      <span class="lv-pill ${p.ready&&!p.beta?'ok':''}">${p.ready?(p.beta?'<i></i>Beta':'<i></i>Ready'):'Coming soon'}</span></button>`).join('')}</div>`;
  }
  // link-only launchpads: when the Wren server can pin to IPFS, a file can be uploaded and its link filled in
  function upHTML(p){
    return `<p class="lch-h">${p.pad} saves the link, not the file. Paste a link to a square PNG, JPG, GIF or WebP that stays online${S.pin?', or upload one (up to 4 MB): it goes to public IPFS and the link is filled in':''}.</p>`+
      (S.pin?`<button type="button" class="btn ghost sm lch-up" data-lch="up"${p.ready?'':' disabled'}>${I('plus')}Upload an image</button><input id="lchUp" type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden>`:'');
  }
  async function upImg(f){
    S.busy=true;paint();
    try{
      msg(`${I('activity')}<span>Uploading the image to IPFS…</span>`);
      const cid=await pinFile('image',f,f.name||'image');
      const i=$('#lchImg');if(i)i.value='https://ipfs.io/ipfs/'+cid;
      S.q=null;preview();msg(`${I('check')}<span>Image uploaded to IPFS. Its link is filled in.</span>`);
    }catch(e){fail(e)}
    finally{S.busy=false;paint()}
  }
  function formHTML(){
    const p=padOf(S.pad),n=nat(p),dis=p.ready?'':' disabled';
    const img=p.img==='url'
      ?`<label class="lch-l">Image link<input id="lchImg" placeholder="https://… or ipfs://…" autocomplete="off"${dis}></label><div id="lchUpSlot">${upHTML(p)}</div>`
      :`<label class="lch-l">Image<input id="lchFile" type="file" accept="image/png,image/jpeg,image/gif,image/webp"${dis}></label><p class="lch-h">Square PNG, JPG, GIF or WebP, up to ${Math.round((p.maxImg||4194304)/1048576)} MB. ${p.kind==='sol'?'It goes to IPFS with the token details when you press Launch.':p.pad+' stores it with the token.'}</p>`;
    return `<div class="eyebrow">Token</div><h3>What you are launching</h3>
      <div class="lch-f" id="lchForm">
       <div class="lch-two"><label class="lch-l">Name<input id="lchName" maxlength="${LIM.name}" placeholder="e.g. Wren Test" autocomplete="off"${dis}></label>
        <label class="lch-l">Symbol<input id="lchSym" maxlength="${LIM.symbol+1}" placeholder="e.g. WTEST" autocomplete="off" autocapitalize="characters"${dis}></label></div>
       <label class="lch-l">Description <small>optional</small><textarea id="lchDesc" rows="3" maxlength="${LIM.desc}" placeholder="One or two lines about the token"${dis}></textarea></label>
       ${img}<div class="lch-prev" id="lchPrev"></div>
       <div class="lch-two"><label class="lch-l">X <small>optional</small><input id="lchX" placeholder="https://x.com/…" autocomplete="off"${dis}></label>
        <label class="lch-l">Telegram <small>optional</small><input id="lchTg" placeholder="https://t.me/…" autocomplete="off"${dis}></label></div>
       <label class="lch-l">Website <small>optional</small><input id="lchWeb" placeholder="https://…" autocomplete="off"${dis}></label>
       ${p.opts?`<label class="lch-l">${p.opts.label}<select id="${p.opts.id}" class="lch-sel"${dis}>${p.opts.choices.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label><p class="lch-h">${p.opts.help}</p>`:''}
       <label class="lch-l">First buy <small>optional</small><div class="tk-in"><input id="lchBuy" inputmode="decimal" placeholder="0" autocomplete="off"${dis}><span>${n}</span></div></label>
       <p class="lch-h">Bought in the same transaction that creates the token, before anyone else can trade. Leave it empty to launch without buying.</p>
      </div>`;
  }
  function reviewHTML(){
    const p=padOf(S.pad);
    if(S.res){const r=S.res,C=CX(r.p.chain);
      return `<div class="eyebrow">Launched</div><h3>${esc(r.name)} ($${esc(r.symbol)}) is live</h3>
       <div class="lv-srcrow"><div><b>Token</b><small class="mono">${r.token||'see the transaction'}</small></div>${r.token?`<span><button class="btn ghost sm" data-copy="${r.token}">${I('copy')}Copy</button></span>`:'<span></span>'}<span></span></div>
       <div class="be-row">${r.token?`<a class="btn light sm" href="#/token/${r.p.chain}/${r.token}">${I('bars')}Open in ${N}</a><a class="btn ghost sm" href="${r.p.page(r.token)}" target="_blank" rel="noopener">${r.p.pad} ${I('ext')}</a><a class="btn ghost sm" href="${C.addr}${r.token}" target="_blank" rel="noopener">Explorer ${I('ext')}</a>`:''}<a class="btn ghost sm" href="${C.tx}${r.hash}" target="_blank" rel="noopener">Transaction ${I('ext')}</a></div>
       <p class="fine">${N} does not list, promote or trade this token for you. Share the address yourself, and only from accounts you control.</p>
       <div class="be-row"><button class="btn ghost sm" data-lch="new">${I('plus')}Launch another</button></div>`}
    const q=S.q;
    if(!p.ready)return `<div class="eyebrow">Review</div><h3>${p.pad} is coming</h3><p class="muted">${p.why||`A launchpad is switched on here once its contract calls have been checked against ${chainName(p.chain)}.`}${p.site?` Until then, launch on <a href="${p.site}" target="_blank" rel="noopener">${p.siteL}</a> directly.`:''}</p>`;
    const C=CX(p.chain),sol=p.kind==='sol',amt=sol?solTxt:w=>ethTxt(w,C.native);
    const rows=q?[...(sol?[]:[['Launchpad',`${p.pad} · <a class="mono" href="${C.addr}${q.tx.to}" target="_blank" rel="noopener">${shortA(q.tx.to)}</a>`]]),...q.rows,
      ...(sol?[]:[['Network fee',`About ${ethTxt(q.net,C.native)} (${q.gas.toLocaleString('en-US')} gas)`]]),['Total from your wallet',sol?`<b>${amt(q.total)}</b> <small class="muted">from the simulation</small>`:`<b>About ${amt(q.total)}</b>`],
      ['Your wallet',`${shortA(q.from)} holds ${amt(q.bal)}${q.bal<q.total?' <span class="lch-bad">· not enough</span>':''}`],
      ...(q.token?[['Token address',`<span class="mono">${q.token}</span>`]]:[])]:[];
    return `<div class="eyebrow">Review</div><h3>${q?'Simulation passed':'Check before you sign'}</h3>
      ${q?`<p class="muted lch-ok">${I('check')}The launch ran in a simulation on ${C.name} from your address and created the token below. Nothing has been sent yet.</p>
        <div class="lch-rows">${rows.map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join('')}</div>
        <label class="lch-agree"><input type="checkbox" id="lchOk"><span>I am launching this token myself. ${N} does not review, list or promote it, a launch cannot be undone, and the token's price can go to zero.</span></label>
        <button class="btn light tk-go" data-lch="launch"${S.busy?' disabled':''}>${I('zap')}Launch on ${p.pad}</button>
        <button class="btn ghost sm lch-re" data-lch="check"${S.busy?' disabled':''}>Check again</button>`
       :`<p class="muted">${N} reads ${p.pad}'s live terms, builds the launch and runs it in a simulation from your address first. You see the fee, the first buy, the gas and the new token's address before your wallet opens.</p>
        <button class="btn light tk-go" data-lch="check"${S.busy?' disabled':''}>${I('shield')}Check the launch</button>`}
      <p class="stk-msg" id="lchMsg"></p>
      ${p.beta?`<p class="fine lch-beta"><b>Beta.</b> ${p.pad}'s calls were checked against ${C.name} mainnet by simulation; ${N} has not made a real launch through it yet. Start with a small first buy, or none.</p>`
        :q&&q.beta?`<p class="fine lch-beta"><b>Beta.</b> ${q.beta} was checked against ${C.name} mainnet by simulation; ${N} has not made a real launch with one yet. Start with a small first buy, or none.</p>`:''}
      <p class="fine">${sol?`Signed by your own wallet on Solana; the token key is made in this tab and never leaves it. ${N}'s server only hands out the one-time IPFS upload link: it never sees the launch and holds no key. ${N} adds no fee: you pay pump.fun's fees, PumpPortal's 0.5% on a first buy, and the network fee.`:`Signed by your own wallet on ${C.name}. ${N}'s server never sees the launch and holds no key, and ${N} adds no fee: you pay ${p.pad}'s fee and gas only.`}</p>`;
  }
  function recentHTML(){
    const L=launches();if(!L.length)return '';
    return `<div class="card stk-card"><div class="eyebrow">This browser</div><h3>Your launches</h3>${L.slice(0,8).map(l=>{const p=padOf(l.pad),C=CX(l.chain);return `<div class="lv-srcrow"><div><b>${esc(l.name||'')} <span class="muted">$${esc(l.symbol||'')}</span></b><small class="muted">${p.pad} · ${chainName(l.chain)} · ${new Date(l.at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})} · ${l.state==='done'?'launched':l.state==='failed'?'failed':'sent'}</small></div>
      ${l.token&&l.state==='done'?`<a class="btn ghost sm" href="#/token/${l.chain}/${l.token}">Open</a>`:'<span></span>'}${C?`<a class="mono" href="${C.tx}${l.hash}" target="_blank" rel="noopener">${shortA(l.hash)} ${I('ext')}</a>`:'<span></span>'}</div>`}).join('')}
      <p class="fine">Kept only in this browser.</p></div>`;
  }
  function page(){
    return `<div class="page">${head('Launchpads','rocket','Launch',`Create a token on a public launchpad from your own wallet. ${N} builds the launchpad's transaction, simulates it and shows every fee before you sign.`)}
     <div class="eyebrow" style="margin-top:22px">1 · Launchpad</div>${pickHTML()}
     <div class="stk-grid lch-grid"><div class="card stk-card" id="lchFormCard">${formHTML()}</div><div class="card stk-card" id="lchReview">${reviewHTML()}</div></div>
     <div id="lchRecent">${recentHTML()}</div>
     <p class="fine">Launching a token is your decision and your risk. Launchpads are run by their own teams; ${N} is not affiliated with them. <a href="docs.html#/app/launch">How Launch works</a>.</p></div>`;
  }
  function paint(){
    if(CUR.split('/')[0]!=='launch')return;
    const r=$('#lchReview');if(r){const m=($('#lchMsg')||{}).outerHTML,ok=!!($('#lchOk')||{}).checked;r.innerHTML=reviewHTML();if(m&&$('#lchMsg'))$('#lchMsg').outerHTML=m;if(ok&&$('#lchOk'))$('#lchOk').checked=true}
    $$('[data-lchpad]').forEach(b=>{b.disabled=S.busy;b.classList.toggle('on',b.dataset.lchpad===S.pad)});
    const rc=$('#lchRecent');if(rc)rc.innerHTML=recentHTML();
  }
  function preview(){
    const el=$('#lchPrev');if(!el)return;const u=(($('#lchImg')||{}).value||'').trim();
    // an ipfs:// link is shown through the Wren API when there is one, then the public gateways (as token logos are)
    let api='';try{api=BE.base()||''}catch(e){}
    const cid=/^(?:ipfs:\/\/(?:ipfs\/)?|https:\/\/ipfs\.io\/ipfs\/)([A-Za-z0-9]{40,120}(\/[A-Za-z0-9._-]{1,80})?)$/.exec(u);
    const src=S.fileUrl||(cid?(api?api+'/ipfs/':'https://ipfs.io/ipfs/')+cid[1]:/^https:\/\/\S+$/i.test(u)?u:'');
    el.innerHTML=src?`<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="${cid?'window.__ipfsNext?__ipfsNext(this):this.remove()':'this.remove()'}">`:'';
  }
  function setPad(k){
    if(S.busy||k===S.pad)return;const keep={};['lchName','lchSym','lchDesc','lchImg','lchX','lchTg','lchWeb'].forEach(id=>{const e=$('#'+id);if(e)keep[id]=e.value});
    S.pad=k;ls.set('launchPad',k);S.q=null;S.qKey='';S.res=null;S.file=null;if(S.fileUrl){URL.revokeObjectURL(S.fileUrl);S.fileUrl=''}
    const fc=$('#lchFormCard');if(fc)fc.innerHTML=formHTML();Object.entries(keep).forEach(([id,v])=>{const e=$('#'+id);if(e&&!e.disabled)e.value=v});preview();paint();
  }

  // pump.fun is offered only when this Wren server can hand out IPFS upload links
  let pinAsk=null;
  function pinState(){
    const p=padOf('pump');if(pinAsk||S.pin)return;let api='';try{api=BE.base()||''}catch(e){}if(!api)return;
    pinAsk=fetch(api+'/launch/pin').then(r=>r.ok?r.json():null).then(j=>{if(j&&j.enabled&&!S.pin){S.pin=true;p.ready=true;
      const pk=$('.lch-pick');if(pk)pk.outerHTML=pickHTML();
      if(S.pad==='pump'){const fc=$('#lchFormCard');if(fc){fc.innerHTML=formHTML();preview()}}
      else{const sl=$('#lchUpSlot');if(sl)sl.innerHTML=upHTML(padOf(S.pad))}paint()}}).catch(()=>{}).finally(()=>{pinAsk=null});
  }

  /* ---------- wiring ---------- */
  P.rocket='<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>';
  {const m=NAV[0].items,i=m.findIndex(x=>x[0]==='wallet');if(!m.some(x=>x[0]==='launch'))m.splice(i+1,0,['launch','Launch','rocket'])}
  {const sh=NAV.find(g=>g.sheetOnly);if(sh&&!sh.items.some(x=>x[0]==='launch'))sh.items.unshift(['launch','Launch','rocket'])}
  TITLES.launch=['LAUNCH','Launch'];
  ROUTES.launch=()=>page();
  {const _la=LIVE.after;LIVE.after=(b,a)=>{_la(b,a);if(b==='launch'){S.res=null;preview();pinState()}}}
  document.addEventListener('click',e=>{
    let x;
    if(x=e.target.closest('[data-lchpad]')){e.preventDefault();setPad(x.dataset.lchpad);return}
    if(x=e.target.closest('[data-lch]')){e.preventDefault();const a=x.dataset.lch;
      if(a==='check')check();else if(a==='launch')launch();else if(a==='up'){const u=$('#lchUp');if(u&&!S.busy)u.click()}else if(a==='new'){S.res=null;['lchName','lchSym','lchDesc','lchImg','lchBuy'].forEach(id=>{const e=$('#'+id);if(e)e.value=''});preview();paint()}}
  });
  // any edit to the form voids the last check, so what is signed is always what was simulated
  document.addEventListener('input',e=>{
    if(!e.target.closest||!e.target.closest('#lchForm'))return;
    if(e.target.id==='lchSym'){const v=e.target.value.toUpperCase();if(v!==e.target.value)e.target.value=v}
    if(e.target.id==='lchImg')preview();
    if(S.q){S.q=null;paint()}
  });
  document.addEventListener('change',e=>{
    if(e.target&&e.target.id==='lchTier'){if(S.q){S.q=null;paint()}return}
    if(e.target&&e.target.id==='lchUp'){const f=e.target.files&&e.target.files[0];e.target.value='';if(!f||S.busy)return;
      if(!/^image\/(png|jpeg|gif|webp)$/.test(f.type))return toast('Choose a PNG, JPG, GIF or WebP image.');
      if(f.size>4*1024*1024)return toast('The image is over 4 MB. Choose a smaller one.');
      upImg(f);return}
    if(!e.target||e.target.id!=='lchFile')return;const f=e.target.files&&e.target.files[0];
    if(S.fileUrl){URL.revokeObjectURL(S.fileUrl);S.fileUrl=''}S.file=null;
    if(f){if(!/^image\/(png|jpeg|gif|webp)$/.test(f.type)){toast('Choose a PNG, JPG, GIF or WebP image.');e.target.value=''}else if(f.size>(padOf(S.pad).maxImg||4*1024*1024)){toast(`The image is over ${Math.round((padOf(S.pad).maxImg||4*1024*1024)/1048576)} MB. Choose a smaller one.`);e.target.value=''}else{S.file=f;S.fileUrl=URL.createObjectURL(f)}}
    preview();if(S.q){S.q=null;paint()}
  });
  return {PADS,calldata,keccak,k256,selector,parseAmt,fmtAmt};
})();
/* LAUNCH:END */
