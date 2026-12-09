"""Extraction / réinjection des textes traduisibles d'une page HTML (sans dépendance)."""
import re, hashlib, json, sys

VOID = {'area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'}
RAW = {'script','style'}
INLINE = {'a','abbr','b','bdi','bdo','br','cite','code','data','dfn','em','i','kbd','mark','q','s','samp','small','span','strong','sub','sup','time','u','var','wbr','svg','img','input','label','button','select','option','textarea'}
TRANS_ATTRS = ('alt', 'title', 'aria-label', 'placeholder')
LETTER = re.compile(r'[A-Za-zÀ-ÿ]')
TOKEN = re.compile(r'<!--.*?-->|<!DOCTYPE[^>]*>|<(/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>', re.S | re.I)

class Node:
    def __init__(self, tag, start, inner_start, parent, attrs):
        self.tag, self.start, self.inner_start, self.parent, self.attrs = tag, start, inner_start, parent, attrs
        self.children, self.end, self.inner_end = [], None, None
        self.has_text = False  # texte direct
        self.svg = tag == 'svg'

def parse(src):
    root = Node('#root', 0, 0, None, '')
    cur = root; pos = 0; texts = []
    for m in TOKEN.finditer(src):
        if m.start() > pos and LETTER.search(src[pos:m.start()]):
            cur.has_text = True; texts.append((cur, pos, m.start()))
        pos = m.end()
        if m.group(0).startswith('<!'):
            continue
        closing, tag, attrs = m.group(1), m.group(2).lower(), m.group(3)
        if closing:
            n = cur
            while n is not root and n.tag != tag: n = n.parent
            if n is root: continue
            while cur is not n:  # fermetures implicites
                cur.end = cur.inner_end = m.start(); cur = cur.parent
            n.inner_end = m.start(); n.end = m.end(); cur = n.parent
            continue
        node = Node(tag, m.start(), m.end(), cur, attrs)
        cur.children.append(node)
        if tag in VOID or attrs.rstrip().endswith('/'):
            node.end = node.inner_end = m.end(); continue
        if tag in RAW:
            close = re.compile(r'</%s\s*>' % tag, re.I).search(src, m.end())
            node.inner_end = close.start(); node.end = close.end(); pos = node.end
            # on avance le curseur du tokenizer après le contenu brut
            for _ in []: pass
            node._skip_to = node.end
            continue
        cur = node
    return root, texts

def walk(n):
    yield n
    for c in n.children: yield from walk(c)

def inline_only(n, memo):
    if id(n) in memo: return memo[id(n)]
    ok = n.tag in INLINE or n.tag in ('#root',) and False
    if n.tag in RAW: ok = False
    for c in n.children:
        if c.tag == 'svg': continue
        if c.tag not in INLINE or not inline_only(c, memo): ok = False
    memo[id(n)] = ok
    return ok

def units(src):
    """Renvoie la liste des (début, fin) des contenus à traduire, sans chevauchement."""
    root, _ = parse_fixed(src)
    out = []; memo = {}
    BLOCKLIKE_UNIT = {'p','li','h1','h2','h3','h4','h5','h6','summary','dt','dd','figcaption','label','button','title','th','td','option','a','span','strong','b','small','div','em','blockquote','legend','caption'}
    def has_letters(n): return LETTER.search(re.sub(r'<svg.*?</svg>|<[^>]+>', ' ', src[n.inner_start:n.inner_end] if n.inner_end else '', flags=re.S)) is not None
    def visit(n):
        for c in n.children:
            if c.tag in RAW or c.tag == 'svg' or c.inner_end is None: continue
            leaf = all((g.tag in INLINE and g.tag not in ('label','button','select','textarea')) or g.tag == 'svg' for g in walk(c) if g is not c) and c.tag not in ('svg',)
            if leaf and c.tag in BLOCKLIKE_UNIT and has_letters(c):
                out.append((c.inner_start, c.inner_end))
            else:
                # texte direct mêlé à des blocs : chaque morceau de texte devient une unité
                visit(c)
    visit(root)
    return out

def parse_fixed(src):
    # variante de parse() qui saute correctement le contenu des <script>/<style>
    root = Node('#root', 0, 0, None, ''); cur = root; i = 0; texts = []
    while True:
        m = TOKEN.search(src, i)
        if not m: break
        if m.start() > i and LETTER.search(src[i:m.start()]):
            cur.has_text = True; texts.append((cur, i, m.start()))
        i = m.end()
        if m.group(0).startswith('<!'): continue
        closing, tag, attrs = m.group(1), m.group(2).lower(), m.group(3)
        if closing:
            n = cur
            while n is not root and n.tag != tag: n = n.parent
            if n is root: continue
            while cur is not n:
                cur.end = cur.inner_end = m.start(); cur = cur.parent
            n.inner_end = m.start(); n.end = m.end(); cur = n.parent; continue
        node = Node(tag, m.start(), m.end(), cur, attrs); cur.children.append(node)
        if tag in VOID or attrs.rstrip().endswith('/'):
            node.end = node.inner_end = m.end(); continue
        if tag in RAW:
            close = re.compile(r'</%s\s*>' % tag, re.I).search(src, m.end())
            node.inner_end = close.start(); node.end = close.end(); i = node.end; continue
        cur = node
    return root, texts

def bare_texts(src, spans):
    """Textes 'nus' (hors unités) : morceaux de texte directement dans un bloc mixte."""
    root, texts = parse_fixed(src)
    res = []
    for owner, a, b in texts:
        if any(s <= a and b <= e for s, e in spans): continue
        if owner.tag in RAW: continue
        res.append((a, b))
    return res

def attr_spans(src):
    res = []
    raw = [(m.start(), m.end()) for m in re.finditer(r'<(script|style)\b.*?</\1\s*>', src, re.S | re.I)]
    for m in TOKEN.finditer(src):
        if m.group(1) or m.group(0).startswith('<!'): continue
        if any(a <= m.start() < b for a, b in raw) and not m.group(0).lower().startswith(('<script', '<style')): continue
        tag, attrs = m.group(2).lower(), m.group(3)
        base = m.start(3)
        for am in re.finditer(r'\s(%s)\s*=\s*"([^"]*)"' % '|'.join(TRANS_ATTRS), attrs):
            if LETTER.search(am.group(2)): res.append((base + am.start(2), base + am.end(2)))
        if tag == 'meta':
            nm = re.search(r'(?:name|property)\s*=\s*"([^"]+)"', attrs)
            if nm and nm.group(1) in ('description', 'og:title', 'og:description', 'twitter:title', 'twitter:description', 'og:image:alt', 'keywords'):
                cm = re.search(r'\scontent\s*=\s*"([^"]*)"', attrs)
                if cm: res.append((base + cm.start(1), base + cm.end(1)))
    return res

def notrans_ranges(src):
    root, _ = parse_fixed(src)
    return [(n.start, n.end) for n in walk(root) if n.end and re.search(r'\btranslate\s*=\s*"no"', n.attrs or '')]

def collect(src):
    sp = units(src)
    nt = notrans_ranges(src)
    sp = [(a, b) for a, b in sp if not any(x <= a and b <= y for x, y in nt)]
    allsp = [(a, b, 'html') for a, b in sp] + [(a, b, 'text') for a, b in bare_texts(src, sp)] + [(a, b, 'attr') for a, b in attr_spans(src)]
    # supprime les spans d'attributs inclus dans une unité html (ils seront traduits avec l'unité)
    keep = []
    for a, b, k in allsp:
        if k == 'attr' and any(s <= a and b <= e for s, e, kk in allsp if kk == 'html'): continue
        keep.append((a, b, k))
    keep = [(a, b, k) for a, b, k in keep if not any(x <= a and b <= y for x, y in nt)]
    keep.sort()
    return keep

def key(s): return hashlib.sha1(s.strip().encode('utf-8')).hexdigest()[:10]

SVG = re.compile(r'<svg.*?</svg>', re.S)
def mask(s):
    svgs = SVG.findall(s)
    for i, v in enumerate(svgs): s = s.replace(v, '⟦%d⟧' % i, 1)
    return s, svgs
def unmask(s, svgs):
    for i, v in enumerate(svgs): s = s.replace('⟦%d⟧' % i, v)
    return s

def extract(path):
    src = open(path, encoding='utf-8').read()
    out = {}
    for a, b, k in collect(src):
        raw = src[a:b]
        m, _ = mask(raw)
        t = m.strip()
        if not t or not LETTER.search(re.sub(r'⟦\d+⟧|<[^>]+>', '', t)): continue
        out.setdefault(key(t), {'fr': t, 'kind': k})
    return out

def apply(src, table, lang, strict=True):
    spans = collect(src)
    missing = []
    res = []; last = 0
    for a, b, k in spans:
        raw = src[a:b]
        m, svgs = mask(raw)
        t = m.strip()
        if not t or not LETTER.search(re.sub(r'⟦\d+⟧|<[^>]+>', '', t)): continue
        e = table.get(key(t))
        if not e or not e.get(lang):
            missing.append(t); continue
        lead = m[:len(m) - len(m.lstrip())]; trail = m[len(m.rstrip()):]
        res.append(src[last:a]); res.append(unmask(lead + e[lang] + trail, svgs)); last = b
    res.append(src[last:])
    return ''.join(res), missing

if __name__ == '__main__':
    cmd, path = sys.argv[1], sys.argv[2]
    if cmd == 'extract':
        d = extract(path)
        print(json.dumps(d, ensure_ascii=False, indent=1))
