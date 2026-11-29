import pymupdf, json, sys, os
src, out = sys.argv[1], sys.argv[2]
d = pymupdf.open(src)
pages = json.load(open('pages.json'))
labels = [("essentiel","L’essentiel"),("stationnement","Stationnement"),("maison","La maison"),("television","Télévision"),
          ("regles","Règles"),("depart","Avant de partir"),("wimereux","Wimereux"),("adresses","Bonnes adresses"),
          ("conseils","Conseils"),("urgences","Urgences")]
toc = [[1, "Couverture", 1], [1, "Sommaire", 2], [1, "Bienvenue", 2]]
toc += [[1, f"{i+1:02d} · {t}", pages[k]] for i, (k, t) in enumerate(labels)]
toc += [[1, "Version en ligne", d.page_count]]
d.set_toc(toc)
d.set_metadata({"title": "Le Belmaris · Guide de bienvenue", "author": "Le Belmaris", "subject": "Guide de bienvenue des voyageurs — Wimereux, Côte d’Opale",
                "creator": "lebelmaris.fr/Guide_De_Bienvenue", "producer": "", "keywords": ""})
d.set_pagemode("UseOutlines")
d.save(out, garbage=4, deflate=True)
print(out, d.page_count, os.path.getsize(out)//1024, 'KB')
