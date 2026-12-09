"""Génère /en/, /nl/, /de/ à partir de la page française du site principal."""
import re, sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import i18n, tr_site

LANGS = {
    'en': dict(idx=0, html='en', og='en_GB', loc='en-GB', name='English', label='Language: English', shom='en', lavilla='en',
               airbnb='https://www.airbnb.com/rooms/1696355783970532804', booking_lang='en-gb'),
    'nl': dict(idx=1, html='nl', og='nl_NL', loc='nl-NL', name='Nederlands', label='Taal: Nederlands', shom='en', lavilla='en',
               airbnb='https://www.airbnb.nl/rooms/1696355783970532804', booking_lang='nl'),
    'de': dict(idx=2, html='de', og='de_DE', loc='de-DE', name='Deutsch', label='Sprache: Deutsch', shom='en', lavilla='en',
               airbnb='https://www.airbnb.de/rooms/1696355783970532804', booking_lang='de'),
}
SITE = 'https://lebelmaris.fr/'
LD = {  # JSON-LD
    'en': {"Maison semi-mitoyenne entièrement rénovée à Wimereux, Côte d'Opale — 3 chambres, 6 couchages, jardin clos.": "Fully renovated semi-detached house in Wimereux, Opal Coast — 3 bedrooms, sleeps 6, enclosed garden.",
           "Jardin clos": "Enclosed garden", "Terrasse et barbecue": "Terrace and barbecue", "Wi-Fi": "Wi-Fi", "Cuisine équipée": "Fully equipped kitchen"},
    'nl': {"Maison semi-mitoyenne entièrement rénovée à Wimereux, Côte d'Opale — 3 chambres, 6 couchages, jardin clos.": "Volledig gerenoveerde halfvrijstaande woning in Wimereux, Opaalkust — 3 slaapkamers, 6 slaapplaatsen, omheinde tuin.",
           "Jardin clos": "Omheinde tuin", "Terrasse et barbecue": "Terras en barbecue", "Wi-Fi": "Wifi", "Cuisine équipée": "Volledig uitgeruste keuken"},
    'de': {"Maison semi-mitoyenne entièrement rénovée à Wimereux, Côte d'Opale — 3 chambres, 6 couchages, jardin clos.": "Komplett renovierte Doppelhaushälfte in Wimereux, Opalküste — 3 Schlafzimmer, 6 Schlafplätze, eingezäunter Garten.",
           "Jardin clos": "Eingezäunter Garten", "Terrasse et barbecue": "Terrasse und Grill", "Wi-Fi": "WLAN", "Cuisine équipée": "Voll ausgestattete Küche"},
}

def switcher(lang):
    cur = {'fr': ('FR', 'Langue : français')} | {k: (k.upper(), v['label']) for k, v in LANGS.items()}
    code, label = cur[lang]
    items = [('/', 'fr', 'Français'), ('/en/', 'en', 'English'), ('/nl/', 'nl', 'Nederlands'), ('/de/', 'de', 'Deutsch')]
    links = '\n'.join('          <a href="%s" hreflang="%s" lang="%s"%s>%s</a>' % (h, l, l, ' aria-current="true"' if l == lang else '', n) for h, l, n in items)
    return ('<details class="lang-switch" translate="no">\n        <summary aria-label="%s">%s</summary>\n        <div class="lang-menu">\n%s\n        </div>\n      </details>' % (label, code, links))

def build(src, lang):
    L = LANGS[lang]
    table = {k: {'en': v[0], 'nl': v[1 if len(v) > 1 else 0], 'de': v[2 if len(v) > 2 else 0]} for k, v in tr_site.T.items()}
    out, missing = i18n.apply(src, table, lang)
    if missing:
        raise SystemExit('Textes sans traduction (%s) : %r' % (lang, missing[:10]))
    # scripts : remplacements exacts
    def js(m):
        code = m.group(0)
        if 'ld+json' in code[:60]:
            for fr, tr in LD[lang].items():
                code = code.replace(json.dumps(fr, ensure_ascii=False), json.dumps(tr, ensure_ascii=False))
            return code.replace('"url": "https://lebelmaris.fr/"', '"url": "https://lebelmaris.fr/%s/"' % lang) \
                       .replace('https://www.airbnb.fr/rooms/1696355783970532804', L['airbnb']) \
                       .replace('https://lavillabooking.com/fr/le-belmaris', 'https://lavillabooking.com/%s/le-belmaris' % L['lavilla'])
        for fr, trs in tr_site.JS.items():
            code = code.replace(fr, trs[L['idx']] if len(trs) > 1 else trs[0])
        code = code.replace("toLocaleTimeString('fr-FR'", "toLocaleTimeString('%s'" % L['loc'])
        # message du serveur (rédigé en français) remplacé par le message local
        code = code.replace('r.data.message || ', '').replace('(r.data && r.data.message) || ', '')
        return code
    out = re.sub(r'<script\b.*?</script>', js, out, flags=re.S)
    # en-tête
    out = out.replace('<html lang="fr">', '<html lang="%s">' % L['html'], 1)
    out = out.replace('<link rel="canonical" href="https://lebelmaris.fr/">', '<link rel="canonical" href="https://lebelmaris.fr/%s/">' % lang, 1)
    out = out.replace('<meta property="og:url" content="https://lebelmaris.fr/">', '<meta property="og:url" content="https://lebelmaris.fr/%s/">' % lang, 1)
    out = out.replace('<meta property="og:locale" content="fr_FR">\n<meta property="og:locale:alternate" content="%s">' % L['og'],
                      '<meta property="og:locale" content="%s">\n<meta property="og:locale:alternate" content="fr_FR">' % L['og'], 1)
    out = re.sub(r'<details class="lang-switch" translate="no">.*?</details>', lambda m: switcher(lang), out, count=1, flags=re.S)
    # liens externes dans la langue du visiteur
    out = re.sub(r'https://www\.airbnb\.fr/rooms/1696355783970532804\?[^"]*', L['airbnb'], out)
    out = out.replace('https://lavillabooking.com/fr/le-belmaris', 'https://lavillabooking.com/%s/le-belmaris' % L['lavilla'])
    out = re.sub(r'(https://www\.booking\.com/hotel/fr/le-belmaris)\.fr\.html\?', lambda m: m.group(1) + '.%s.html?lang=%s&' % (L['booking_lang'], L['booking_lang']), out)
    out = out.replace('BOULOGNE-SUR-MER?locale=fr', 'BOULOGNE-SUR-MER?locale=%s' % L['shom'])
    # ressources locales : un niveau plus haut
    out = re.sub(r'((?:src|href)=")((?:photo|favicon)-[^"]+")', r'\1../\2', out)
    out = re.sub(r"url\('(photo-[^']+)'\)", r"url('../\1')", out)
    out = re.sub(r'(src:")(photo-)', r'\1../\2', out)
    return out

if __name__ == '__main__':
    root = sys.argv[1]
    src = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
    for lang in LANGS:
        os.makedirs(os.path.join(root, lang), exist_ok=True)
        html = build(src, lang)
        open(os.path.join(root, lang, 'index.html'), 'w', encoding='utf-8').write(html)
        # contrôle : texte français résiduel visible
        vis = re.sub(r'<script.*?</script>|<style.*?</style>|<[^>]+>', ' ', html, flags=re.S)
        fr_words = re.findall(r"\b(?:Réserver|maison|chambres|jardin|Galerie photos|Météo|Écrivez|Envoyer|Prénom|Téléphone)\b", vis)
        print(lang, len(html), 'octets — mots français visibles :', sorted(set(fr_words)))
