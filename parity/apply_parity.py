"""Reference-app layout (Home/Markets/Developers, new nav, All-chains cards). Idempotent.
Order: ... -> live/apply_live.py -> parity/apply_parity.py -> embed_app.py"""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
p = root / 'app.html'
s = p.read_text()
JS = (root / 'parity' / 'parity.js').read_text() + (root / 'parity' / 'cmds.js').read_text() + (root / 'parity' / 'watch.js').read_text() + (root / 'parity' / 'backend.js').read_text() + (root / 'parity' / 'real.js').read_text() + (root / 'parity' / 'stake.js').read_text() + (root / 'parity' / 'launch.js').read_text()
CSS = (root / 'parity' / 'parity.css').read_text() + (root / 'parity' / 'launch.css').read_text()
def sub1(old, new):
    global s
    if new in s: return
    if old not in s: raise SystemExit('pattern not found: ' + old[:80])
    s = s.replace(old, new, 1)
s = re.sub(r'/\* PARITYCSS:START \*/.*?/\* PARITYCSS:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* LAUNCHCSS:START \*/.*?/\* LAUNCHCSS:END \*/\n?', '', s, flags=re.S)
i = s.index('</style>'); s = s[:i] + CSS + s[i:]
s = re.sub(r'/\* PARITY:START \*/.*?/\* PARITY:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* BACKEND:START \*/.*?/\* BACKEND:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* CMDS:START \*/.*?/\* CMDS:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* WATCH:START \*/.*?/\* WATCH:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* REAL:START \*/.*?/\* REAL:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* STAKE:START \*/.*?/\* STAKE:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* LAUNCH:START \*/.*?/\* LAUNCH:END \*/\n?', '', s, flags=re.S)
i = s.index('\nlet CUR='); s = s[:i + 1] + JS + s[i + 1:]
sub1("let CUR=(location.hash||'').replace(/^#\\/?/,'')||'terminal';", "let CUR=(location.hash||'').replace(/^#\\/?/,'')||'overview';")
sub1("if(!ROUTES[base]){go('terminal');return}", "if(!ROUTES[base]){go('overview',false,true);return}")
sub1("CFG={name:'Wren',ver:'4.9.0',pkg:'@wrenagentic/mcp',bin:'wren',appVer:'1.1.0',docs:'#',", "CFG={name:'Wren',ver:'0.1.3',pkg:'@wrenagent/mcp',bin:'wren',appVer:'0.3.0',docs:'docs.html',")
sub1("const openSearch=()=>{state.wallet='trade';go('trade/'+state.tchain);setTimeout(()=>$('#tq')&&$('#tq').focus(),60)};",
     "const openSearch=()=>{go('markets');setTimeout(()=>$('#mq')&&$('#mq').focus(),80)};")
# sheet: skip the empty group label
sub1("NAV.map(g=>`<div class=\"sb-label\" style=\"padding:12px 10px 4px\">${g.g}</div>`+", "NAV.map(g=>(g.g?`<div class=\"sb-label\" style=\"padding:12px 10px 4px\">${g.g}</div>`:'')+")
# holders column in trade tables
sub1("<td class=\"num\">${t[9]||'n/a'}</td><td class=\"num\">n/a</td></tr>", "<td class=\"num\">${t[9]||'n/a'}</td><td class=\"num\">${t[15]!=null?(+t[15]).toLocaleString('en-US'):'n/a'}</td></tr>")
# "What you get" panel, reference wording
old_wyg = re.search(r"\[\['bot','Terminal','One place to ask.*?\]\]\n", s)
if old_wyg:
    s = s.replace(old_wyg.group(0), "[['msg','Terminal','Ask and research tokens in plain language.'],['wallet','App wallet',`${N} holds the key for you on Base, Robinhood Chain and Solana.`],['bot','Agents','Named agents with a goal and a notes log. With a schedule, the server runs them while its AI is on.'],['plug','Your AI tools',`Use ${N} from Claude or Cursor through the MCP.`]]\n", 1)
# trading from the app wallet is not live yet, so the Terminal card does not promise it
s = s.replace("['msg','Terminal','Ask, research and trade in plain language.'],", "['msg','Terminal','Ask and research tokens in plain language.'],")
sub1('<div class="wyg-foot"><span>${I(\'shield\')}Session-gated money paths</span><span>${I(\'zap\')}On-chain deposit confirm</span><span>${I(\'key\')}Wallet sign-in · free to start</span></div>',
     '<div class="wyg-foot"><span>${I(\'key\')}Sign to prove ownership, no gas</span><span>${I(\'lock\')}Email or wallet, no password</span><span>${I(\'zap\')}Free to start</span></div>')
sub1("<div class=\"w\">MetaMask · WalletConnect · Coinbase · sign to prove ownership (no gas)</div>",
     "<div class=\"w\">MetaMask · WalletConnect · Coinbase. Just looking? <a href=\"#/markets\">Browse markets</a> without signing in.</div>")
sub1("<div class=\"msg a\"><span class=\"av\">${LOGO}</span><div>${m.t==='…'?'<span class=\"typing\"><span></span><span></span><span></span></span>':esc(m.t)}</div></div>",
     "<div class=\"msg a\"><span class=\"av\">${LOGO}</span><div>${m.t==='…'?'<span class=\"typing\"><span></span><span></span><span></span></span>':m.h||esc(m.t)}</div></div>")
# --- no demo content (see parity/real.js for the pages rebuilt on real data) ---
sub1('<p style="margin-top:14px">Demo build — wallet sign-in is not wired up yet.</p>',
     '<p style="margin-top:14px">Sign-in needs a Wren server. On wrenagent.app it is already set; for your own copy, add the server URL in Settings.</p>')
sub1("toast('Demo: this tab is not built yet')", "toast('Not available yet')")
sub1("return `(Demo reply) In the live app I would call the matching read tools for this. Connect a backend to make this terminal answer for real.`;",
     "return `Type help to see the built-in commands.`;")
sub1("if(/what can you do/.test(q))return `I can research tokens, compare markets, set up recurring buys, spawn agents that remember their goal, and build a single-file website for you. Sign in to let me act on your wallet — reads work without it.`;",
     "if(/what can you do/.test(q))return `Type help to see the built-in commands.`;")
sub1("tabs('walletTabs',[['wallet','Wallet','wallet'],['trade','Trade','swap'],['approvals','Approvals','shield']],state.wallet)",
     "tabs('walletTabs',[['wallet','Wallet','wallet'],['trade','Trade','swap']],state.wallet)")
sub1("<a href=\"#/radar\">Groves</a><a href=\"#/terminal\">Ask ${N} to trade ${I('ext','width:12px')}</a>",
     "<a href=\"#/radar\">Token Radar</a><a href=\"#/terminal\">Ask ${N}</a>")
sub1("['Trade in the app',['n:No','y:Signed by the app wallet','y:Signed by the app wallet','y:Signed by the app wallet']],",
     "['Trade in the app',['n:No','Coming (signing is off on the hosted server)','Coming (signing is off on the hosted server)','Coming (signing is off on the hosted server)']],")
sub1("<div class=\"setting\"><div><b>Sound Effects</b></div><button class=\"switch\" onclick=\"this.classList.toggle('on')\"></button></div>", "<!--settings: appearance-->")
sub1("<p class=\"mono muted\" style=\"font-size:11px;margin-top:20px\">${N.toUpperCase()} V${CFG.appVer}</p>",
     "<p class=\"mono muted\" style=\"font-size:11px;margin-top:20px\">${N.toUpperCase()} APP V${CFG.appVer} · MCP ${CFG.ver}</p>")
p.write_text(s)
print('parity applied')
