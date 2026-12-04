"""Installs the live data layer (live/live.js + live/live.css) into app.html. Idempotent.
Order: theme/apply_theme.py -> brand/apply_logo.py -> brand/apply_chains.py -> live/apply_live.py -> embed_app.py"""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
p = root / 'app.html'
s = p.read_text()
JS = (root / 'live' / 'live.js').read_text()
JS = JS.replace('  /*@LAUNCHPADS*/\n', (root / 'live' / 'launchpads.js').read_text() + (root / 'live' / 'safety.js').read_text() + (root / 'live' / 'tokenpage.js').read_text())
CSS = (root / 'live' / 'live.css').read_text()

def sub1(old, new, must=True):
    global s
    if new in s:
        return
    if old not in s:
        if must:
            raise SystemExit('pattern not found: ' + old[:80])
        return
    s = s.replace(old, new, 1)

# css
s = re.sub(r'/\* LIVECSS:START \*/.*?/\* LIVECSS:END \*/\n?', '', s, flags=re.S)
i = s.index('</style>')
s = s[:i] + CSS + s[i:]

# js block right after the ROUTES object
s = re.sub(r'/\* LIVE:START \*/.*?/\* LIVE:END \*/\n?', '', s, flags=re.S)
s = re.sub(r'/\* PARITY:START \*/.*?/\* PARITY:END \*/\n?', '', s, flags=re.S)  # parity/apply_parity.py re-adds it
s = re.sub(r'/\* BACKEND:START \*/.*?/\* BACKEND:END \*/\n?', '', s, flags=re.S)
m = re.search(r'\n};\nlet CUR=', s)
s = s[:m.start() + 4] + JS + s[m.start() + 4:]

# router: chain titles, sidebar highlight, live hook
sub1("const cur=base==='trade'?`trade/${state.tchain}`:base;",
     "const cur=base==='trade'?`trade/${state.tchain}`:base==='chains'&&arg&&LIVE.chainKey(arg)?'chains/'+LIVE.chainKey(arg):base;")
sub1("const ptitle=base==='trade'?'Trading':",
     "const ptitle=base==='chains'&&arg&&LIVE.chainKey(arg)?CH[LIVE.chainKey(arg)].n:base==='trade'?'Trading':")
sub1("  bind(base);\n}", "  bind(base);\n  LIVE.after(base,arg);\n}")

# sidebar + chain cards point at the new chain pages
for k in ('ely', 'base', 'rh', 'sol'):
    s = s.replace("['trade/%s'," % k, "['chains/%s'," % k)
sub1('<a class="btn light" href="#/trade/${k}">Open ${CH[k].n}</a><button class="btn ghost" onclick="toast(\'Explorer link (demo)\')">${I(\'ext\')}Explorer</button>',
     '<a class="btn light" href="#/chains/${k}">Open ${CH[k].n}</a><a class="btn ghost" href="#/trade/${k}">${I(\'swap\')}Trade</a>')

# trade table: live rows, live filters, token images, live label
sub1("let L=[...(TOK[state.tchain]||[])];", "let L=[...(LIVE.rows(state.tchain,state.sort)||TOK[state.tchain]||[])];")
sub1("const fl=FILTERS[state.tchain]||[['all','All','']];", "const fl=LIVE.filters(state.tchain,state.sort)||FILTERS[state.tchain]||[['all','All','']];")
s = s.replace('<span class="av" style="background:${avc(t[0])}">${esc(t[0][0])}</span>', '${LIVE.avatar(t[0],t[12])}')
s = s.replace('<span class="sample">SAMPLE DATA · NOT LIVE</span>', '<span class="sample" data-livelbl>SAMPLE DATA · NOT LIVE</span>')
sub1('<div class="note">${I(\'alert\')}<span>Some providers failed', '<div class="note" id="provNote" data-sample-note>${I(\'alert\')}<span>Some providers failed')
sub1('<div class="note" style="margin-top:10px">${I(\'alert\')}<span>Several tokens on this page share a symbol',
     '<div class="note" data-sample-note style="margin-top:10px">${I(\'alert\')}<span>Several tokens on this page share a symbol')
sub1("<p class=\"rank\">${so[3]} <span", "<p class=\"rank\">${so[3]} ${LIVE.rows(state.tchain,state.sort)?'<style>[data-sample-note]{display:none}</style>':''}<span")

# block ticker: real Elysium block + Montra indexer lag
s = re.sub(r"// live-ish block counter\nlet blk=16252093;setInterval\(.*?\},2000\);\n", "// live block ticker (Elysium RPC + Montra indexer lag)\nLIVE.ticker();\n", s, count=1, flags=re.S)
if 'LIVE.ticker();' not in s:
    raise SystemExit('ticker patch failed')

# small text gaps vs. the reference app
sub1('<div class="page">${head(\'Account\',\'plug\',`Connect ${N} to your AI tools`,`This app and the ${N} MCP server run on the same account. Install the MCP in your editor or coding agent and what it saves is the memory and vault you see here.`)}\n  <div class="steps-list">',
     '<div class="page">${head(\'Account\',\'plug\',`Connect ${N} to your AI tools`,`This app and the ${N} MCP server run on the same account. Install the MCP in your editor or coding agent and what it saves is the memory and vault you see here.`)}\n  <div class="eyebrow" style="margin-top:24px">Runtime</div><div class="steps-list">')
sub1('Sign in with your wallet to list, create and revoke them.</p><button class="btn light" style="margin-top:12px" data-signin>${I(\'wallet\')}Connect wallet</button></div></div>',
     'Sign in with your wallet to list, create and revoke them.</p><button class="btn light" style="margin-top:12px" data-signin>${I(\'wallet\')}Connect wallet</button> <a class="btn ghost" style="margin-top:12px" href="#/connect">${I(\'plug\')}Connect your AI Terminal</a></div></div>')
sub1('<span class="badge" style="padding:0 10px;margin-top:12px">Not available yet</span></div>',
     '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px"><span class="badge" style="padding:0 10px">Not available yet</span><a class="btn ghost sm" href="#/profile">See provider keys</a></div></div>')
sub1("['prov','Provider keys']", "['prov','Provider keys <span class=\"soon-tag\">SOON</span>']")
sub1('Checked by ${N}</p>', 'Checked by ${N} · ${N.toLowerCase()}agentic.com</p>')

# All chains page: live block heights + newest launch per chain
s = re.sub(r"\['Live status in the app',\[.*?\]\],\n   \['Market catalog',\[.*?\}\)\]\];",
    "['Live status in the app',cols.map(k=>`<span class=\"lv-pill\" data-chst=\"${k}\"><i></i>Connecting…</span><div class=\"mono muted\" style=\"font-size:12px;margin-top:6px\" data-chblk=\"${k}\">${k==='sol'?'Slot':'Block'} —</div>`)],\n   ['Newest launch',cols.map(k=>`<span class=\"mono\" data-chlp=\"${k}\" style=\"display:inline-flex;gap:6px;align-items:center\">—</span><div class=\"mono muted\" style=\"font-size:11px;margin-top:4px\" data-chlps=\"${k}\">loading…</div>`)]];",
    s, count=1, flags=re.S)
if 'data-chst' not in s:
    raise SystemExit('chains rows patch failed')
sub1("The only live block feed in the app is Elysium's; the market catalog row counts tokens indexed from public providers, not chain activity.",
     "Block heights are read live from each chain's public RPC every 20 seconds; the newest launch comes straight from each launchpad (Montra, Bankr and Clanker, Pons, pump.fun).")

# Pons Advisor: real checks
sub1("['skTabs','apiTabs','chkTabs','bTabs']", "['skTabs','apiTabs','bTabs']")
sub1('<div class="eyebrow" style="margin-top:16px">Token contract address</div>', '<div class="eyebrow" style="margin-top:16px" id="chkLbl">Token contract address</div>')
s = re.sub(r"const cb=\$\('#chkBtn'\);if\(cb\)cb\.onclick=\(\)=>\{.*?\};\n", "const cb=$('#chkBtn');if(cb){cb.onclick=()=>LIVE.check($('#chkIn').value.trim());$('#chkIn').onkeydown=e=>{if(e.key==='Enter')cb.click()}}\n", s, count=1, flags=re.S)
if 'LIVE.check(' not in s:
    raise SystemExit('check patch failed')

# token rows open the live token page
sub1('${L.map(t=>`<tr><td><div class="tok">${LIVE.avatar(t[0],t[12])}', '${L.map(t=>`<tr${t[13]?` data-tok="${esc(t[13])}" data-tch="${t[14]}"`:\'\'}><td><div class="tok">${LIVE.avatar(t[0],t[12])}')
sub1('<div class="tcards">${L.map(t=>`<div class="tcard"><div class="top"><div class="tok">${LIVE.avatar(t[0],t[12])}', '<div class="tcards">${L.map(t=>`<div class="tcard"${t[13]?` data-tok="${esc(t[13])}" data-tch="${t[14]}"`:\'\'}><div class="top"><div class="tok">${LIVE.avatar(t[0],t[12])}')
# tiny prices in DEX style: $0.0₇2638
sub1("const fp=n=>n==null?'n/a':n>=1?'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'$'+(+n.toPrecision(4)).toString();",
     "const fp=n=>{if(n==null||n===''||!isFinite(n))return 'n/a';n=+n;if(n>=1)return '$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n>=1000?2:4});if(n<=0)return '$0';if(n>=1e-4)return '$'+(+n.toPrecision(4));const z=Math.floor(-Math.log10(n));return '$0.0'+[...String(z)].map(c=>'₀₁₂₃₄₅₆₇₈₉'[c]).join('')+String(Math.round(n*10**(z+4))).slice(0,4)};")

p.write_text(s)
print('live ok')
