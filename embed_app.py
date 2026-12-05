"""Link the landing page to the app and the docs.

index.html used to carry full copies of app.html and docs.html ("one-file mode"). That doubled the landing page's
download and made "Launch app" swap the page in place, so the address bar, refresh and the back button did not
match what was on screen. The landing page now links to app.html and docs.html as real pages. Old links of the
form index.html#app and index.html#docs still work: they redirect.
Idempotent: removes any earlier embed block and writes the small redirect script once."""
import re, pathlib
root = pathlib.Path(__file__).parent
p = root / 'index.html'
idx = p.read_text()
SHELL = r'''<script>
/* Old one-file links: index.html#app and index.html#docs open the real pages. */
(function(){function go(){var h=location.hash;
  if(/^#\/?app$/.test(h))location.replace('app.html#/overview');
  else if(/^#\/?docs$/.test(h))location.replace('docs.html#/');}
  go();window.addEventListener('hashchange',go);
})();
</script>'''
block = '<!--APP-EMBED-START-->\n' + SHELL + '\n<!--APP-EMBED-END-->'
idx = re.sub(r'<!--APP-EMBED-START-->.*?<!--APP-EMBED-END-->\n?', '', idx, flags=re.S)
idx = idx.replace('</body>', block + '\n</body>', 1)
p.write_text(idx)
print('landing links to app.html and docs.html')
