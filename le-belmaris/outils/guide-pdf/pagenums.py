import pymupdf, json, sys
d = pymupdf.open(sys.argv[1])
ids = [c['id'] for c in json.load(open('chapters.json'))]
toc = d[1]
links = [l for l in toc.get_links() if l.get('kind') in (pymupdf.LINK_GOTO, pymupdf.LINK_NAMED)]
links.sort(key=lambda l: l['from'].y0)
res = {}
for i, l in zip(ids, links):
    pg = l.get('page')
    if pg is None or pg < 0:
        dest = d.resolve_link(l['uri']) if l.get('uri') else None
        pg = dest[0] if dest else -1
    res[i] = pg + 1
print(json.dumps(res)); json.dump(res, open('pages.json', 'w'))
