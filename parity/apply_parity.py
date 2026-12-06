"""Reference-app layout (Home/Markets/Developers, new nav, All-chains cards). Idempotent.
Order: ... -> live/apply_live.py -> parity/apply_parity.py -> embed_app.py"""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
p = root / 'app.html'
s = p.read_text()
JS = (root / 'parity' / 'parity.js').read_text() + (root / 'parity' / 'cmds.js').read_text() + (root / 'parity' / 'watch.js').read_text() + (root / 'parity' / 'backend.js').read_text()
CSS = (root / 'parity' / 'parity.css').read_text()
def sub1(old, new):
    global s
    if new in s: return
    if old not in s: raise SystemExit('pattern not found: ' + old[:80])
    s = s.replace(old, new, 1)
s = re.sub(r'/\* PARITYCSS:START \*/.*?/\* PARITYCSS:END \*/\n?', '', s, flags=re.S)
i = s.index('</style>'); s = s[:i] + CSS + s[i:]
s = re.sub(r'/\* PARITY:START \*/.*?/\* PARITY:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* BACKEND:START \*/.*?/\* BACKEND:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* CMDS:START \*/.*?/\* CMDS:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* WATCH:START \*/.*?/\* WATCH:END \*/\n?', '', s, flags=re.S)
i = s.index('\nlet CUR='); s = s[:i + 1] + JS + s[i + 1:]
sub1("let CUR=(location.hash||'').replace(/^#\\/?/,'')||'terminal';", "let CUR=(location.hash||'').replace(/^#\\/?/,'')||'overview';")
sub1("if(!ROUTES[base]){go('terminal');return}", "if(!ROUTES[base]){go('overview',false,true);return}")
sub1("CFG={name:'Wren',ver:'4.9.0',pkg:'@wrenagentic/mcp',bin:'wren',appVer:'1.1.0',docs:'#',", "CFG={name:'Wren',ver:'0.1.2',pkg:'@wrenagent/mcp',bin:'wren',appVer:'1.1.0',docs:'docs.html',")
sub1("const openSearch=()=>{state.wallet='trade';go('trade/'+state.tchain);setTimeout(()=>$('#tq')&&$('#tq').focus(),60)};",
     "const openSearch=()=>{go('markets');setTimeout(()=>$('#mq')&&$('#mq').focus(),80)};")
# sheet: skip the empty group label
sub1("NAV.map(g=>`<div class=\"sb-label\" style=\"padding:12px 10px 4px\">${g.g}</div>`+", "NAV.map(g=>(g.g?`<div class=\"sb-label\" style=\"padding:12px 10px 4px\">${g.g}</div>`:'')+")
# holders column in trade tables
sub1("<td class=\"num\">${t[9]||'n/a'}</td><td class=\"num\">n/a</td></tr>", "<td class=\"num\">${t[9]||'n/a'}</td><td class=\"num\">${t[15]!=null?(+t[15]).toLocaleString('en-US'):'n/a'}</td></tr>")
# "What you get" panel, reference wording
old_wyg = re.search(r"\[\['bot','Terminal','One place to ask.*?\]\]\n", s)
if old_wyg:
    s = s.replace(old_wyg.group(0), "[['msg','Terminal','Ask, research and trade in plain language.'],['wallet','App wallet',`${N} holds the key for you on Base, Robinhood Chain and Solana.`],['bot','Agents','Workers that keep watching a token or a chain for you.'],['plug','Your AI tools',`Use ${N} from Claude or Cursor through the MCP.`]]\n", 1)
sub1('<div class="wyg-foot"><span>${I(\'shield\')}Session-gated money paths</span><span>${I(\'zap\')}On-chain deposit confirm</span><span>${I(\'key\')}Wallet sign-in · free to start</span></div>',
     '<div class="wyg-foot"><span>${I(\'key\')}Sign to prove ownership, no gas</span><span>${I(\'lock\')}No email, no password</span><span>${I(\'zap\')}Free to start</span></div>')
sub1("<div class=\"w\">MetaMask · WalletConnect · Coinbase · sign to prove ownership (no gas)</div>",
     "<div class=\"w\">MetaMask · WalletConnect · Coinbase. Just looking? <a href=\"#/markets\">Browse markets</a> without signing in.</div>")
sub1("<div class=\"msg a\"><span class=\"av\">${LOGO}</span><div>${m.t==='…'?'<span class=\"typing\"><span></span><span></span><span></span></span>':esc(m.t)}</div></div>",
     "<div class=\"msg a\"><span class=\"av\">${LOGO}</span><div>${m.t==='…'?'<span class=\"typing\"><span></span><span></span><span></span></span>':m.h||esc(m.t)}</div></div>")
p.write_text(s)
print('parity applied')
