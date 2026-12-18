"""Assemble a legacy single-file rack: python3 tools/build_legacy.py body  ->  dist/legacy/body.html"""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for name in sys.argv[1:] or sorted(os.listdir(os.path.join(root, 'legacy'))):
    d = os.path.join(root, 'legacy', name)
    if not os.path.isdir(d): continue
    rd = lambda f: open(os.path.join(d, f), encoding='utf-8').read()
    html = (rd('head.html') + rd('style.css').rstrip('\n') + '\n' + rd('body.html') + '<script>\n'
            + rd('core.js').rstrip('\n') + '\n' + rd('ui.js').rstrip('\n') + '\n</script>\n</body>\n</html>\n')
    os.makedirs(os.path.join(root, 'dist', 'legacy'), exist_ok=True)
    out = os.path.join(root, 'dist', 'legacy', name + '.html')
    open(out, 'w', encoding='utf-8').write(html); print(out, len(html))
