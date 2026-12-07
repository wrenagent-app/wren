"""Installs the real Base / Solana / Robinhood Chain marks into app.html and index.html (idempotent).
Run after theme/apply_theme.py and brand/apply_logo.py, then run embed_app.py."""
import re, json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent

# solid fills only: gradient ids break when the first copy sits in a hidden element
BASE = ('<svg viewBox="0 0 111 111" xmlns="http://www.w3.org/2000/svg"><circle cx="55.5" cy="55.5" r="55.5" fill="#fff"/>'
        '<path transform="translate(6 6) scale(.9)" d="M54.92 110.03C85.37 110.03 110.06 85.4 110.06 55.01C110.06 24.62 85.37 0 54.92 0C26.04 0 2.34 22.17 0 50.38H72.88V59.62H0C2.34 87.84 26.04 110.03 54.92 110.03Z" fill="#0052FF"/></svg>')
SOL = ('<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="60" fill="#000"/>'
       '<g transform="translate(26 33) scale(.171)">'
       '<path d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z" fill="#9945FF"/>'
       '<path d="M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z" fill="#14F195"/>'
       '<path d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z" fill="#5FA8E8"/>'
       '</g></svg>')
RH = ('<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="10" fill="#CCFF00"/>'
      '<path transform="translate(4.6 4.4) scale(.45)" d="M2.84 24h.53c.096 0 .192-.048.224-.128C7.591 13.696 11.94 8.656 14.67 5.638c.112-.128.064-.225-.096-.225h-4.88a.55.55 0 0 0-.45.225L5.746 9.972c-.514.642-.642 1.236-.642 2.086v4.43c-1.14 3.194-1.862 5.361-2.392 7.32-.032.125.016.192.129.192M20.447.646c-.754-.802-4.157-.834-5.73-.224a3 3 0 0 0-.786.465 41 41 0 0 0-3.323 3.178c-.112.113-.064.225.097.225h5.409c.497 0 .786.289.786.786v6.1c0 .16.128.208.225.064l3.258-4.254c.53-.69.69-.898.835-1.861.192-1.413.08-3.58-.77-4.479m-6.982 16.18 2.231-3.676a.7.7 0 0 0 .064-.29V6.73c0-.16-.112-.225-.224-.097-3.355 3.74-5.971 7.672-8.395 12.407-.06.12.016.225.16.177l5.009-1.54c.565-.174.882-.402 1.155-.852" fill="#000"/></svg>')
MARKS = {'Base': BASE, 'Solana': SOL, 'Robinhood': RH, 'Robinhood Chain': RH}
LOGOS = json.loads((root / 'brand' / 'logos.json').read_text())  # data URIs of official brand marks
import base64 as _b64
LOGOS['Elysium'] = 'brand/elysium.png'  # official avatar of x.com/enter_elysium
LOGOS['Aeon'] = 'data:image/jpeg;base64,' + _b64.b64encode((root / 'brand' / 'aeon.jpg').read_bytes()).decode()
(root / 'brand' / 'logos.json').write_text(json.dumps(LOGOS))
ELY_IMG = '<img src="%s" alt="" style="width:100%%;height:100%%;display:block">' % LOGOS['Elysium']

# ---------- app.html ----------
p = root / 'app.html'
s = p.read_text()
for k, svg in (('base', BASE), ('rh', RH), ('sol', SOL), ('ely', ELY_IMG)):
    s = re.sub(r"(  %s:\{n:'[^']+',s:'[^']+',k:'[^']+',cls:'[^']+',svg:')[^']*(')" % k,
               lambda m: m.group(1) + svg + m.group(2), s, count=1)
# restore the chains' own accent colours (undo the earlier warm substitutes)
for warm, orig in [('#c98a3d', '#3b6cff'), ('#b0603a', '#9945ff'), ('#7a5426', '#1f3a8a'), ('#24180c', '#0c1633'),
                   ('#7a3e22', '#4c2a80'), ('#241008', '#1a1030')]:
    s = s.replace(warm, orig)
for name, label in (('MetaMask', 'MetaMask'), ('WalletConnect', 'WalletConnect'), ('Coinbase', 'Coinbase Wallet')):
    s = re.sub(r'<span class="wi"[^>]*>(?:[A-Z]|<img[^>]*>)</span>%s</button>' % label,
               lambda m: '<span class="wi" style="background:none;padding:0"><img src="%s" alt="" style="width:100%%;height:100%%;border-radius:inherit;display:block"></span>%s</button>' % (LOGOS[name], label), s, count=1)
p.write_text(s)

# ---------- index.html (landing only, embed is regenerated afterwards) ----------
p = root / 'index.html'
s = p.read_text()
CSS = """/* CHAINS:START */
.chain h4{display:flex;align-items:center;gap:10px}
.chain h4 .cm,.logo-item .cm{width:26px;height:26px;flex-shrink:0;display:inline-grid;filter:drop-shadow(0 1px 2px rgba(0,0,0,.18))}
.chain h4 .cm svg,.logo-item .cm svg{width:100%;height:100%}
.logo-item{filter:none!important;opacity:1!important}
.logo-item img.cm{border-radius:7px;object-fit:contain}
/* CHAINS:END */"""
s = re.sub(r'/\* CHAINS:START \*/.*?/\* CHAINS:END \*/\n?', '', s, flags=re.S)
i = s.index('</style>')
s = s[:i] + CSS + '\n' + s[i:]
for name, svg in (('Solana', SOL), ('Base', BASE), ('Robinhood Chain', RH)):
    s = re.sub(r'<div class="chain"><h4>(?:<span class="cm">.*?</span>)?%s</h4>' % re.escape(name),
               lambda m: '<div class="chain"><h4><span class="cm">%s</span>%s</h4>' % (svg, name), s, count=1)
import base64
uri = lambda svg: 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()
marks = dict(LOGOS); marks.update({'Solana': uri(SOL), 'Robinhood': uri(RH), 'Base': uri(BASE)})
# the read-only EVM chains: reuse the marks drawn in app.html's chain registry
_app = (root / 'app.html').read_text()
for _k, _n in (('bnb', 'BNB Chain'), ('eth', 'Ethereum'), ('arb', 'Arbitrum'), ('poly', 'Polygon'), ('avax', 'Avalanche'), ('op', 'Optimism')):
    _m = re.search(r"  %s:\{n:'[^']+',s:'[^']+',k:'[^']+',cls:'[^']+',svg:'([^']*)'" % _k, _app)
    if _m:
        marks[_n] = uri(_m.group(1).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1))
js_marks = 'const CHAIN_MARKS = %s;\n' % json.dumps(marks)
s = re.sub(r'const CHAIN_MARKS = .*?;\n', '', s, count=1)
old = "const item = n => `<div class=\"logo-item\"><span class=\"mk\">${esc(n === '0x' ? '0x' : n[0])}</span>${esc(n)}</div>`;"
new = ("const item = n => CHAIN_MARKS[n] ? `<div class=\"logo-item\"><img class=\"cm\" alt=\"\" src=\"${CHAIN_MARKS[n]}\">${esc(n)}</div>`"
       " : `<div class=\"logo-item\"><span class=\"mk\">${esc(n === '0x' ? '0x' : n[0])}</span>${esc(n)}</div>`;")
m = re.search(r"const item = n => [^\n]*;\n", s)
s = s[:m.start()] + js_marks + new + '\n' + s[m.end():]
p.write_text(s)
print('chains ok')
