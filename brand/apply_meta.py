"""Add link-preview tags (Open Graph and X cards), a canonical URL and a touch icon to each page's <head>.
Idempotent: the block between the META markers is replaced on every run."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://wrenagent.app'
IMG = SITE + '/brand/og-image.jpg'
DESC = ('The onchain AI trading terminal. Live markets, honeypot screening and an AI terminal '
        'across Elysium, Base, Robinhood Chain, Solana and HyperEVM.')
PAGES = {
    'index.html': ('Wren — the onchain AI trading terminal', SITE + '/'),
    'app.html': ('Wren — AI Terminal', SITE + '/app.html'),
    'docs.html': ('Wren Docs', SITE + '/docs.html'),
}


def block(title, url):
    tags = [
        f'<link rel="canonical" href="{url}">',
        '<link rel="apple-touch-icon" href="brand/wren-icon-192.png">',
        '<meta name="theme-color" content="#130f0b">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Wren">',
        f'<meta property="og:title" content="{title}">',
        f'<meta property="og:description" content="{DESC}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{IMG}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="Wren, the onchain AI trading terminal. Spot the trap before you trade. wrenagent.app">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="twitter:site" content="@wrenagentapp">',
        f'<meta name="twitter:title" content="{title}">',
        f'<meta name="twitter:description" content="{DESC}">',
        f'<meta name="twitter:image" content="{IMG}">',
    ]
    return '<!--META-START-->\n' + '\n'.join(tags) + '\n<!--META-END-->\n'


for name, (title, url) in PAGES.items():
    p = root / name
    s = p.read_text()
    # only the page's own <head>: index.html also carries app.html and docs.html as embedded text further down
    head_end = s.index('</head>')
    head, rest = s[:head_end], s[head_end:]
    head = re.sub(r'<!--META-START-->.*?<!--META-END-->\n', '', head, flags=re.S)
    i = head.index('</title>') + len('</title>')
    head = head[:i] + '\n' + block(title, url).rstrip('\n') + head[i:]
    p.write_text(head + rest)
    print('meta', name)
