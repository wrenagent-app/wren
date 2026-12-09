"""Build the Guide, App and Tools pages of docs.html from docs-src/*.md. Idempotent. Needs the `markdown` package (pip install markdown==3.7)."""
import html, json, pathlib, re
import markdown

root = pathlib.Path(__file__).resolve().parent.parent
SRC = root / 'docs-src'
GUIDE = ['index', 'getting-started', 'install', 'clients', 'cli', 'configuration', 'security', 'troubleshooting']
APP = ['app/index', 'app/overview', 'app/terminal', 'app/watchlist', 'app/agents', 'app/trading-wallet', 'app/wren', 'app/stake', 'app/launch', 'app/install', 'app/api-market', 'app/skills']
TOOLS = ['tools/index', 'tools/market', 'tools/memory-vault', 'tools/agents']


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')


def page(name, group=None):
    raw = (SRC / f'{name}.md').read_text()
    m = re.match(r'---\n(.*?)\n---\n', raw, re.S)
    meta = dict(re.findall(r'^(\w+):\s*"?(.*?)"?$', m.group(1), re.M))
    body = markdown.markdown(raw[m.end():], extensions=['fenced_code', 'tables'])
    heads = []

    def head(mo):
        lvl, text = int(mo.group(1)), mo.group(2)
        plain = re.sub(r'<[^>]+>', '', html.unescape(text))
        sid = slug(plain)
        heads.append([lvl, sid, plain])
        return f'<h{lvl} id="{sid}">{text}<a class="anchor" href="#" data-anchor="{sid}" aria-label="Link to section">#</a></h{lvl}>'
    body = re.sub(r'<h([23])>(.*?)</h\1>', head, body)

    def code(mo):
        lang = mo.group(1) or 'text'
        return f'<div class="code"><div class="code-bar"><span>{lang}</span><button class="copy" type="button">Copy</button></div><pre><code>{mo.group(2)}</code></pre></div>'
    body = re.sub(r'<pre><code(?: class="language-(\w+)")?>(.*?)</code></pre>', code, body, flags=re.S)
    body = body.replace('<table>', '<div class="table"><table>').replace('</table>', '</table></div>')
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', body))).strip()
    title = meta['title']
    return {'route': meta['route'], 'title': title, 'label': title, 'group': group, 'html': body, 'heads': heads, 'text': text}


p = root / 'docs.html'
s = p.read_text()
m = re.search(r'(<script id="pages" type="application/json">)(.*?)(</script>)', s, re.S)
pages = [page(n) for n in GUIDE] + [page(n, 'App') for n in APP] + [page(n, 'Tools') for n in TOOLS]
data = json.dumps(pages, ensure_ascii=False).replace('</', '<\\/')
s = s[:m.start(2)] + data + s[m.end(2):]
p.write_text(s)
print('docs:', len(pages), 'pages')
