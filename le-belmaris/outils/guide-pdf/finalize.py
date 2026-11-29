import pymupdf, json, sys, os
src, out, lang = sys.argv[1], sys.argv[2], sys.argv[3]
L = json.load(open('pdf_langs.json'))[lang]
d = pymupdf.open(src)
pages = json.load(open('pages-%s.json' % lang))
labels = [(c['id'], c['label']) for c in json.load(open('chapters-%s.json' % lang))]
toc = [[1, L["outline"][0], 1], [1, L["outline"][1], 2], [1, L["outline"][2], 2]]
toc += [[1, f"{i+1:02d} · {t}", pages[k]] for i, (k, t) in enumerate(labels)]
toc += [[1, L["outline"][3], d.page_count]]
d.set_toc(toc)
d.set_metadata({"title": L["title"], "author": "Le Belmaris", "subject": L["subject"], "creator": "lebelmaris.fr/Guide_De_Bienvenue/" + L["path"], "producer": "", "keywords": ""})
d.set_pagemode("UseOutlines")
d.save(out, garbage=4, deflate=True)
print(out, d.page_count, os.path.getsize(out)//1024, 'KB')
