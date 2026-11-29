"""Construit le guide de bienvenue en 4 langues.
usage : build_guide.py <source guide.html> <dossier Guide_De_Bienvenue>
"""
import re, sys, os, hashlib
sys.path.insert(0, os.path.dirname(__file__))
import i18n, tr_guide1, tr_guide2

PDF = {'fr': 'Guide-de-bienvenue-Le-Belmaris.pdf', 'en': 'Welcome-guide-Le-Belmaris.pdf',
       'nl': 'Welkomstgids-Le-Belmaris.pdf', 'de': 'Willkommensmappe-Le-Belmaris.pdf'}
IDX = {'en': 0, 'nl': 1, 'de': 2}
AIRBNB = {'en': 'https://www.airbnb.com/rooms/1696355783970532804', 'nl': 'https://www.airbnb.nl/rooms/1696355783970532804', 'de': 'https://www.airbnb.de/rooms/1696355783970532804'}
BOOKING = {'en': 'en-gb', 'nl': 'nl', 'de': 'de'}
T = {**tr_guide1.T, **tr_guide2.T}
TABLE = {k: {'en': v[0], 'nl': v[1 if len(v) > 1 else 0], 'de': v[2 if len(v) > 2 else 0]} for k, v in T.items()}

def versions(folder):
    v = {}
    for l, f in PDF.items():
        p = os.path.join(folder, f)
        v[l] = hashlib.md5(open(p, 'rb').read()).hexdigest()[:8] if os.path.exists(p) else None
    return v

def pdf_links(html, ver, prefix):
    def link(l):
        return prefix + PDF[l] + ('?v=' + ver[l] if ver[l] else '')
    for l in PDF:
        html = re.sub(r'href="%s(\?v=[0-9a-f]+)?"' % re.escape(PDF[l]), 'href="%s"' % link(l), html)
    return html

def french_typo(src):
    parts = re.split(r'(<script.*?</script>|<style.*?</style>|<[^>]+>)', src, flags=re.S)
    out = []
    for p in parts:
        if p.startswith('<'): out.append(p); continue
        p = re.sub(r' ([:;!?»])', ' \\1', p).replace('« ', '« ')
        out.append(p)
    return ''.join(out)

def build_lang(src, lang, ver):
    out, missing = i18n.apply(src, TABLE, lang)
    if missing:
        raise SystemExit('Textes du guide sans traduction (%s) : %r' % (lang, [m[:80] for m in missing[:8]]))
    def js(m):
        code = m.group(0)
        for fr, trs in tr_guide2.JS.items():
            code = code.replace(fr, trs[IDX[lang]])
        return code
    out = re.sub(r'<script\b.*?</script>', js, out, flags=re.S)
    out = out.replace('<html lang="fr">', '<html lang="%s">' % lang, 1)
    # sélecteur : langue courante
    out = re.sub(r'(<nav class="lang-bar".*?</nav>)', lambda m: m.group(1).replace(' aria-current="true"', '').replace('lang="%s">' % lang, 'lang="%s" aria-current="true">' % lang), out, count=1, flags=re.S)
    # bouton d'en-tête : PDF dans la langue de la page
    out = re.sub(r'(<a class="dl-hero" href=")[^"]+(")', lambda m: m.group(1) + PDF[lang] + m.group(2), out, count=1)
    # liens d'avis dans la langue du visiteur
    out = out.replace('https://www.airbnb.fr/rooms/1696355783970532804', AIRBNB[lang])
    out = out.replace('https://www.booking.com/hotel/fr/le-belmaris.fr.html', 'https://www.booking.com/hotel/fr/le-belmaris.%s.html' % BOOKING[lang])
    out = pdf_links(out, ver, '')
    # ressources relatives : un niveau plus haut
    out = re.sub(r'((?:src|href|data-full)=")(?!https?:|#|/|tel:|mailto:|data:|javascript:)([^"]+")', r'\1../\2', out)
    return out

def main(src_path, folder):
    src = open(src_path, encoding='utf-8').read()
    ver = versions(folder)
    fr = src.replace(' href="Guide-de-bienvenue-Le-Belmaris.pdf?v=db5978f1"', ' href="Guide-de-bienvenue-Le-Belmaris.pdf"')
    fr = french_typo(pdf_links(fr, ver, ''))
    open(os.path.join(folder, 'index.html'), 'w', encoding='utf-8').write(fr)
    for lang in IDX:
        os.makedirs(os.path.join(folder, lang), exist_ok=True)
        html = build_lang(src, lang, ver)
        open(os.path.join(folder, lang, 'index.html'), 'w', encoding='utf-8').write(html)
        vis = re.sub(r'<script.*?</script>|<style.*?</style>|<[^>]+>', ' ', html, flags=re.S)
        fr_left = sorted(set(re.findall(r"\b(?:Bienvenue|maison|Télécharger|Stationnement|Allumez|Avant de partir|chambre|Appeler|Copier|Itinéraire)\b", vis)))
        print('guide', lang, len(html), 'octets — mots français visibles :', fr_left)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
