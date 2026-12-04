"""Idempotently installs the Wren medallion logo into index.html and app.html.
Run after theme/apply_theme.py, then run embed_app.py."""
import re, base64, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
B = root / 'brand'
G, N, D = '#bf9550', '#fbf4e4', '#5e3f1a'

# compact solid-colour mark (no gradient ids, safe to repeat many times on a page)
SM = ('<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><circle cx="32" cy="32" r="31" fill="%s" stroke="#d8b878" stroke-width="1"/>'
      '<circle cx="32" cy="32" r="28" fill="none" stroke="%s" stroke-width="2"/><g fill="%s">'
      '<path d="M35.5 25.5 41.5 14.2c.5-.9 1.8-.7 2 .3l.3 1.4c.2.8 0 1.7-.4 2.4l-5 8.6z"/>'
      '<ellipse cx="30.5" cy="27.4" rx="8.2" ry="5.7" transform="rotate(-14 30.5 27.4)"/><circle cx="23.6" cy="23.2" r="4.4"/>'
      '<path d="M19.6 22.2 14.6 23.6l5.2.9z"/><path d="M32 32.6 47 38.6H17z"/><rect x="16" y="39.6" width="32" height="2.4" rx=".5"/>'
      '<rect x="19" y="43" width="4" height="7"/><rect x="26" y="43" width="4" height="7"/><rect x="34" y="43" width="4" height="7"/>'
      '<rect x="41" y="43" width="4" height="7"/><rect x="15" y="50.6" width="34" height="2.6" rx=".5"/></g>'
      '<circle cx="22.9" cy="22.6" r="1" fill="%s"/></svg>') % (N, G, G, D)

# detailed mark (gradients) for the single hero instance
LG = (B / 'mark.svg').read_text()
LG = re.sub(r'<!--.*?-->', '', LG, flags=re.S)
LG = re.sub(r'\s*\n\s*', '', LG).replace("'", '"')

FAV = '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,%s">' % base64.b64encode(SM.encode()).decode()

CSS_COMMON = """/* LOGO:START */
.logo{background:none!important;box-shadow:none!important;border-radius:50%!important;filter:drop-shadow(0 2px 4px rgba(120,85,35,.22))}
.logo svg{width:100%!important;height:100%!important}
"""
CSS_LANDING = CSS_COMMON + """.app-icon-wrap{width:112px;height:112px}
.app-icon{width:112px;height:112px;border-radius:50%;background:none!important;box-shadow:0 22px 44px -14px rgba(150,110,50,.45)!important}
.app-icon .inner{width:112px;height:112px;border-radius:50%;background:none!important}
.app-icon .inner svg{width:112px;height:112px}
/* LOGO:END */"""
CSS_APP = CSS_COMMON + """.chat .bigicon{width:76px;height:76px;border-radius:50%!important;background:none!important;box-shadow:0 14px 30px -12px rgba(150,110,50,.45)!important}
.chat .bigicon svg{width:76px;height:76px}
.msg.a .av{background:none!important}.msg.a .av svg{width:100%;height:100%}
/* LOGO:END */"""


def put_css(s, css):
    s = re.sub(r'/\* LOGO:START \*/.*?/\* LOGO:END \*/\n?', '', s, flags=re.S)
    i = s.index('</style>')
    return s[:i] + css + '\n' + s[i:]


def put_fav(s):
    s = re.sub(r'<link rel="icon"[^>]*>\n?', '', s, count=1)
    return s.replace('</title>', '</title>\n' + FAV, 1)


# landing
p = root / 'index.html'
s = p.read_text()
s = put_css(s, CSS_LANDING)
s = put_fav(s)
s = s.replace('<div class="inner" data-logo></div>', '<div class="inner" data-logo-lg></div>')
s = re.sub(r"const LOGO_LG = '.*?';\n", '', s, count=1)
s = re.sub(r"const LOGO = '.*?';\n", lambda m: "const LOGO = '%s';\nconst LOGO_LG = '%s';\n" % (SM, LG), s, count=1)
if "data-logo-lg]').forEach" not in s:
    s = s.replace("$$('[data-logo]').forEach(e => e.innerHTML = LOGO);",
                  "$$('[data-logo]').forEach(e => e.innerHTML = LOGO);\n$$('[data-logo-lg]').forEach(e => e.innerHTML = LOGO_LG);", 1)
p.write_text(s)

# app
p = root / 'app.html'
s = p.read_text()
s = put_css(s, CSS_APP)
s = put_fav(s)
s = re.sub(r"const LOGO='.*?';\nconst LOGO_W=.*?;\n", lambda m: "const LOGO='%s';\nconst LOGO_W=LOGO;\n" % SM, s, count=1)
p.write_text(s)
print('ok')
