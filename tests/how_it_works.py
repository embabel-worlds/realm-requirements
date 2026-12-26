#!/usr/bin/env python3
"""The Cypher each page shows is the Cypher that runs. `--write` puts views/ into the pages; without it, exits 1 when they differ."""
import html, pathlib, re, sys, yaml
root = pathlib.Path(__file__).resolve().parent.parent
def one(v):
    asks = v['description'].split('SELECT THIS')[0].strip()
    params = ', '.join(f"{n} ({'required' if p.get('required') else 'default ' + str(p.get('default'))})" for n, p in v.get('params', {}).items())
    return f"<h4>{v['name']}{': ' + html.escape(params) if params else ''}</h4>\n<p>{html.escape(asks)}</p>\n<pre>{html.escape(v['cypher'].rstrip())}</pre>"
pages = {'apps/requirements.html': 'views/requirements.yml', 'apps/layer.html': 'views/layer.yml'}
for name, declared in pages.items():
    page, text = root / name, (root / name).read_text()
    views = yaml.safe_load((root / declared).read_text())
    want = re.sub(r'<!-- views:start -->.*?<!-- views:end -->', lambda _: '<!-- views:start -->\n' + '\n'.join(map(one, views)) + '\n<!-- views:end -->', text, flags=re.S)
    if '--write' in sys.argv: page.write_text(want)
    elif want != text: sys.exit(f'{name} shows other Cypher than {declared} holds: run tests/how_it_works.py --write')
print('ok   How it works shows the Cypher that runs')
