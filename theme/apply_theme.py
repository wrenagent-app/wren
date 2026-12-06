"""Apply the 'Aegean' theme (Greek temple artwork) to index.html and app.html.
Idempotent: re-running replaces the previous theme block. Then run embed_app.py."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
# Served as files so the browser caches them. Desktop gets the wide 2880px art; tablets and phones
# get portrait crops of the same art, so the sky is never stretched past its resolution.
TEMPLE = 'url("theme/temple.webp")'
TEMPLE_M = ('@media (max-width:1180px){:root{--temple:url("theme/temple-t.webp")}}'
            '@media (max-width:760px){:root{--temple:url("theme/temple-m.webp")}}')
FONTS = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;450;500;600;700;800&display=swap'
MEANDER = ("url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='14' viewBox='0 0 28 14'%3E"
           "%3Cpath d='M0 1.5H28M0 12.5H28M2 12.5V4.5H12V10.5H6V7.5H9M16 1.5V9.5H26V3.5H20V6.5H23' fill='none' stroke='%23b08c68' stroke-width='1.4'/%3E%3C/svg%3E\")")

LANDING = """
/* THEME:AEGEAN-START */
:root{--background:42 60% 96%;--foreground:30 32% 17%;--card:45 70% 98%;--primary:38 60% 68%;--primary-foreground:30 40% 15%;
  --secondary:40 45% 91%;--muted:40 42% 91%;--muted-foreground:32 14% 36%;--accent:40 45% 91%;--border:38 36% 83%;--brand:34 48% 44%;
  --green:84 50% 34%;--gold:36 45% 55%;--sky:34 50% 52%;
  --serif:"Cormorant Garamond",Georgia,"Times New Roman",serif;--caps:Cinzel,Georgia,serif;--temple:TEMPLE_URL;--meander:MEANDER_URL}
TEMPLE_M
.dark{--background:30 22% 8%;--foreground:42 45% 90%;--card:30 20% 12%;--primary:38 60% 72%;--primary-foreground:30 40% 12%;
  --secondary:30 18% 17%;--muted:30 18% 16%;--muted-foreground:38 16% 68%;--accent:30 18% 17%;--border:30 18% 22%;--brand:38 60% 76%;--green:84 45% 55%;--sky:38 55% 62%}
body::before{background:radial-gradient(circle,hsl(var(--sky)/.07),transparent 60%)}
.dark body::after{background-image:radial-gradient(circle,rgba(244,236,217,.05) 1px,transparent 1px)}
h1,h2,h3,.text-heading{font-family:var(--serif);font-weight:700;letter-spacing:-.005em}
.text-heading{font-size:clamp(34px,4.4vw,56px);line-height:1.02}
.cta h2{font-family:var(--serif);font-weight:700;letter-spacing:-.01em;font-size:clamp(40px,5.2vw,64px)}
.step h3,.cap .h,.flow h3,.feats h4,.chain h4,.stat .l{font-family:var(--serif);font-size:19px;font-weight:700;letter-spacing:0}
.stat .n{font-family:var(--serif);font-weight:700;font-size:46px;letter-spacing:-.01em;font-variant-numeric:lining-nums}
h1,h2,h3,.text-heading{font-variant-numeric:lining-nums}
.brand .ver{font-family:Inter,system-ui,sans-serif;letter-spacing:0;font-weight:500}
.section-label{font-family:var(--caps);letter-spacing:.16em;font-weight:600;border-color:hsl(var(--gold)/.55);background:hsl(var(--gold)/.12);color:hsl(var(--foreground))}
.section-label::before{background:hsl(var(--gold))}
.brand{font-family:var(--caps);letter-spacing:.08em;font-weight:600}
.logo{background:#fbf4e4;box-shadow:inset 0 0 0 1px rgba(201,169,110,.7)}
.glass-pill{background:rgba(251,247,238,.86);border-color:rgba(176,140,104,.28)}
.dark .glass-pill{background:rgba(28,22,15,.9);border-color:#3a2f22}
.btn-primary{background:linear-gradient(180deg,#efd9a6,#dcb874)!important;border-color:#cfa960!important;color:#3a2a14!important}
.btn-primary:hover{box-shadow:0 6px 22px hsl(var(--gold)/.45)}
.ver::before,.ok{color:hsl(var(--green))}
/* hero artwork */
.hero-section{background:none!important;overflow:hidden;isolation:isolate}
.hero-bg{position:absolute;left:0;right:0;top:0;height:min(900px,calc(100vh + 80px));z-index:-1;overflow:hidden;pointer-events:none}
.hero-bg .art{position:absolute;inset:-4%;background:var(--temple) center 45%/cover no-repeat;animation:kenburns 30s ease-in-out infinite alternate;will-change:transform}
.hero-bg::after{content:"";position:absolute;inset:0;background:
  radial-gradient(ellipse 40% 30% at 50% 52%,hsl(var(--background)/.6),hsl(var(--background)/0) 72%),
  linear-gradient(180deg,hsl(var(--background)/0) 0%,hsl(var(--background)/.08) 45%,hsl(var(--background)/.7) 80%,hsl(var(--background)) 100%)}
.hero-bg .art{filter:saturate(1.08)}
.dark .hero-bg .art{filter:brightness(.55)}
.cloud{position:absolute;top:var(--y);left:-30%;width:var(--w);height:calc(var(--w)*.32);border-radius:50%;background:radial-gradient(ellipse at center,rgba(255,255,255,.85),rgba(255,255,255,0) 68%);filter:blur(6px);animation:drift var(--d) linear infinite;animation-delay:var(--dl);opacity:.75}
.dark .cloud{opacity:.18}
@keyframes kenburns{from{transform:scale(1) translate(0,0)}to{transform:scale(1.08) translate(-1.5%,-1%)}}
@keyframes drift{from{transform:translateX(0)}to{transform:translateX(170vw)}}
.app-icon{background:#fbf4e4;box-shadow:0 22px 44px -12px rgba(150,110,50,.45),inset 0 0 0 2px rgba(201,169,110,.75)}
.app-icon .inner{background:#f3e6c8}
.app-icon-wrap .glow{background:radial-gradient(circle,rgba(201,169,110,.35),transparent 70%)}
.hero h1{font-family:var(--serif);font-weight:700;letter-spacing:-.015em;line-height:.98;font-size:clamp(52px,7.4vw,96px);text-shadow:0 2px 24px hsl(var(--background)/.9)}
.hero p.sub{color:hsl(var(--foreground)/.78);text-shadow:0 1px 12px hsl(var(--background))}
.text-gradient-brand{background:linear-gradient(90deg,#8a6430,#c99a52 55%,#e0bf7e)!important;-webkit-background-clip:text!important;background-clip:text!important}
.dark .text-gradient-brand{background:linear-gradient(90deg,#f4ecd9,#c9a96e)!important;-webkit-background-clip:text!important;background-clip:text!important}
.ca{background:hsl(var(--card)/.8);backdrop-filter:blur(8px)}
.logo-item .mk{background:hsl(var(--sky)/.8);color:#fff}
.dark .logo-item .mk{background:hsl(var(--gold)/.8);color:#2a1f12}
.client-tabs{background:hsl(var(--card)/.75);backdrop-filter:blur(8px)}
.window-bar{background:hsl(var(--muted))}
.dark .window-bar{background:hsl(30 18% 16%)}
.window{box-shadow:0 28px 60px -22px rgba(120,85,35,.22),0 2px 6px rgba(0,0,0,.04)}
/* greek-key dividers */
section.band{border-top:0;position:relative}
section.band::before{content:"";position:absolute;top:0;left:0;right:0;height:14px;background:var(--meander) repeat-x center/28px 14px;opacity:.55}
.dark section.band::before{opacity:.35}
footer{border-top:0;position:relative}
footer::before{content:"";position:absolute;top:0;left:0;right:0;height:14px;background:var(--meander) repeat-x center/28px 14px;opacity:.55}
/* closing CTA on the temple floor */
.cta{overflow:hidden;isolation:isolate}
.cta::after{content:"";position:absolute;inset:0;z-index:-2;background:linear-gradient(180deg,hsl(var(--background)) 0%,hsl(var(--background)/.72) 42%,hsl(var(--background)/.5) 100%),var(--temple) center 88%/cover no-repeat}
.dark .cta::after{background:linear-gradient(180deg,hsl(var(--background)) 0%,hsl(var(--background)/.82) 45%,hsl(var(--background)/.7) 100%),var(--temple) center 88%/cover no-repeat}
.cta::before{z-index:-1;background:radial-gradient(circle,hsl(var(--background)/.85),transparent 70%)!important}
.cmd-pill{background:hsl(var(--card)/.85);backdrop-filter:blur(8px)}
.hero .btn-secondary,.cta .btn-secondary{background:hsl(var(--card)/.78);backdrop-filter:blur(8px)}
@media (prefers-reduced-motion:reduce){.hero-bg .art,.cloud{animation:none!important}.cloud{display:none}}
@media (pointer:coarse){.copy-btn{min-width:36px;min-height:36px}.seg button{min-height:34px}.foot-cols a{padding:6px 0;margin-bottom:4px}.link-arrow{min-height:36px}}
/* THEME:AEGEAN-END */
"""

APP = """
/* THEME:AEGEAN-START */
:root{--background:42 60% 96%;--foreground:30 32% 17%;--card:45 70% 98%;--primary:38 60% 68%;--primary-foreground:30 40% 15%;--muted:40 42% 90%;
  --muted-foreground:32 12% 36%;--border:38 36% 82%;--sidebar:42 52% 93%;--elev:40 45% 93%;--green:84 50% 34%;--amber:32 70% 42%;--gold:32 32% 55%;
  --serif:"Cormorant Garamond",Georgia,"Times New Roman",serif;--caps:Cinzel,Georgia,serif;--temple:TEMPLE_URL}
TEMPLE_M
.dark{--background:30 22% 7%;--foreground:42 45% 90%;--card:30 20% 11%;--primary:38 60% 72%;--primary-foreground:30 40% 12%;--muted:30 18% 16%;
  --muted-foreground:38 16% 68%;--border:30 18% 20%;--sidebar:30 24% 6%;--elev:30 20% 13%;--green:84 45% 55%}
.main{position:relative;isolation:isolate}
.main::before{content:"";position:absolute;left:0;right:0;top:0;height:420px;z-index:-1;pointer-events:none;background:var(--temple) center 42%/cover no-repeat;opacity:.85;
  -webkit-mask-image:linear-gradient(#000 0%,rgba(0,0,0,.55) 45%,transparent 100%);mask-image:linear-gradient(#000 0%,rgba(0,0,0,.55) 45%,transparent 100%)}
.dark .main::before{opacity:.5;filter:brightness(.95) saturate(1.1)}
.topbar{background:hsl(var(--background)/.72)}
.ph h1,.chat h1,.build h1,.gate h2,.howto h3,.tpl h3,.trust h3,.stepc h3,.chain-card h3,.skill .h b{font-family:var(--serif);font-weight:700;letter-spacing:-.005em}
.ph h1{font-size:38px}.chat h1{font-size:40px;line-height:1.05}.build h1{font-size:34px}.gate h2{font-size:30px}.tpl h3,.chain-card h3,.skill .h b{font-size:21px}
.sb-head b,.m-brand{font-family:var(--caps);letter-spacing:.08em}
.sb-label{font-family:var(--caps);letter-spacing:.18em;font-weight:600}
.logo{background:#f4ecd9;box-shadow:inset 0 0 0 1.5px #c9a96e}
.chat .bigicon,.gate-ic{background:linear-gradient(180deg,#f0dcae,#c99a52);border:0;box-shadow:inset 0 0 0 2px rgba(255,250,240,.6),0 14px 30px -12px rgba(150,110,50,.5);color:#3a2a14}
.newchat,.btn-signin,.btn.light,.wbtn{box-shadow:0 1px 0 rgba(255,255,255,.15) inset}
.btn.light:hover,.btn-signin:hover{box-shadow:0 6px 20px hsl(var(--gold)/.4)}
.tabs button.on{box-shadow:0 0 0 1px hsl(var(--gold)/.5)}
.nav-item.active::before{background:hsl(var(--gold))}
.gate{box-shadow:0 0 120px hsl(var(--gold)/.1)}
.composer{box-shadow:0 18px 40px -18px rgba(60,40,15,.35)}
.sheet{background:hsl(var(--card))}
.bnav .on::before{background:hsl(var(--gold))}
.conn{border-color:hsl(var(--green)/.4);background:hsl(var(--green)/.1);color:hsl(var(--green))}
/* THEME:AEGEAN-END */
"""

def apply(path, css, hero=False):
    s = path.read_text()
    s = re.sub(r'\n/\* THEME:AEGEAN-START \*/.*?/\* THEME:AEGEAN-END \*/\n', '', s, flags=re.S)
    css = css.replace('TEMPLE_URL', TEMPLE).replace('TEMPLE_M', TEMPLE_M).replace('MEANDER_URL', MEANDER)
    i = s.index('</style>')
    s = s[:i] + css + s[i:]
    s = re.sub(r'https://fonts\.googleapis\.com/css2\?[^"]+', FONTS, s, count=1)
    if hero and 'class="hero-bg"' not in s:
        clouds = ''.join(f'<span class="cloud" style="--y:{y}%;--w:{w}px;--d:{d}s;--dl:-{dl}s"></span>'
                         for y, w, d, dl in [(6, 420, 95, 10), (14, 300, 120, 70), (3, 520, 140, 40), (22, 260, 110, 85)])
        s = s.replace('<section class="hero-section hero">',
                      f'<section class="hero-section hero">\n  <div class="hero-bg" aria-hidden="true"><div class="art"></div>{clouds}</div>', 1)
    path.write_text(s)

apply(root / 'index.html', LANDING, hero=True)
apply(root / 'app.html', APP)
s = (root / 'app.html').read_text().replace("cv.style.background='#0a0a0a'", "cv.style.background='#1a140d'")
s = s.replace("cv.style.background='#0d1724'", "cv.style.background='#1a140d'")
# no blue anywhere: warm replacements for chain / wallet accent colours
for a, b in [('#1f3a8a', '#7a5426'), ('#0c1633', '#24180c'), ('#3b6cff', '#c98a3d'), ('#9945ff', '#b0603a'),
             ('#3b99fc', '#c9a35a'), ('#0052ff', '#b8822f'), ('#6b7cff', '#d39a5e'), ('#4c2a80', '#7a3e22'),
             ('#1a1030', '#241008'), ('hsl(220 80% 60%/.5)', 'hsl(38 70% 55%/.5)'), ('hsl(220 80% 70%)', 'hsl(38 70% 62%)')]:
    s = s.replace(a, b)
(root / 'app.html').write_text(s)
print('theme applied')
