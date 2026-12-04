"""Embed app.html and docs.html into index.html so the whole site works from this one file.
No iframe: a link to app.html or docs.html swaps the page in place; "Back to home" reloads.
Run again after editing app.html or docs.html:  python3 embed_app.py"""
import re, pathlib
root = pathlib.Path(__file__).parent
idx = (root / 'index.html').read_text()
app = (root / 'app.html').read_text().replace('</script', '<\\/script')
docs_p = root / 'docs.html'
docs = docs_p.read_text().replace('</script', '<\\/script') if docs_p.exists() else ''
SHELL = r'''<script>
/* One-file mode: the app and the docs travel inside this page. Links to app.html / docs.html swap the page in place;
   the click handler sits on window and is re-added after each document.write. Served as real files, those links work as usual. */
(function(){
  if(window.__WREN)return;
  var W=window.__WREN={app:document.getElementById('appSrc').textContent,docs:document.getElementById('docsSrc').textContent};
  W.open=function(which,hash){
    var src=W[which];if(!src)return false;src=src.split('<\\/script').join('</'+'script');
    try{history.replaceState(null,'',location.pathname+location.search+(hash||''))}catch(e){}
    document.open();document.write(src);document.close();window.scrollTo(0,0);
    window.addEventListener('click',onClick,true);   // document.open() erases window listeners: put it back
    return true;
  };
  function onClick(e){
    var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;
    var h=a.getAttribute('href')||'';var m=/^(?:\.\/)?(app|docs)\.html(#.*)?$/.exec(h);
    if(m&&W[m[1]]){e.preventDefault();e.stopPropagation();W.open(m[1],m[2]||(m[1]==='app'?'#/overview':'#/'));return}
    if(/^(?:\.\/)?index\.html(#.*)?$/.test(h)){e.preventDefault();e.stopPropagation();try{history.replaceState(null,'',location.pathname+location.search)}catch(er){}location.reload()}
  }
  window.addEventListener('click',onClick,true);
  if(/^#\/?app$/.test(location.hash))W.open('app','#/overview');
  else if(/^#\/?docs$/.test(location.hash))W.open('docs','#/');
})();
</script>'''
block = ('<!--APP-EMBED-START-->\n<script type="text/plain" id="appSrc">' + app + '</script>\n'
         '<script type="text/plain" id="docsSrc">' + docs + '</script>\n' + SHELL + '\n<!--APP-EMBED-END-->')
idx = re.sub(r'<!--APP-EMBED-START-->.*?<!--APP-EMBED-END-->\n?', '', idx, flags=re.S)
idx = idx.replace('</body>', block + '\n</body>', 1)
(root / 'index.html').write_text(idx)
print('embedded app', len(app), 'chars, docs', len(docs), 'chars')
