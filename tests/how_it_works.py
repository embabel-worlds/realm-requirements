#!/usr/bin/env python3
"""The Cypher the page shows is the Cypher that runs. `--write` puts views/ into the page; without it, exits 1 when they differ."""
import html, pathlib, re, sys, yaml
root = pathlib.Path(__file__).resolve().parent.parent
page = root / 'apps/requirements.html'
views = yaml.safe_load((root / 'views/requirements.yml').read_text())
def one(v):
    asks = v['description'].split('SELECT THIS')[0].strip()
    params = ', '.join(f"{n} ({'required' if p.get('required') else 'default ' + str(p.get('default'))})" for n, p in v.get('params', {}).items())
    return f"<h4>{v['name']}{': ' + html.escape(params) if params else ''}</h4>\n<p>{html.escape(asks)}</p>\n<pre>{html.escape(v['cypher'].rstrip())}</pre>"
text = page.read_text()
want = re.sub(r'<!-- views:start -->.*?<!-- views:end -->', lambda _: '<!-- views:start -->\n' + '\n'.join(map(one, views)) + '\n<!-- views:end -->', text, flags=re.S)
if '--write' in sys.argv: page.write_text(want)
elif want != text: sys.exit('the page shows other Cypher than views/ holds: run tests/how_it_works.py --write')
print('ok   How it works shows the Cypher that runs')
