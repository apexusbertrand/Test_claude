import sys, re, i18n
src = open(sys.argv[1], encoding='utf-8').read()
spans = i18n.collect(src)
s = list(src)
for a, b, k in spans:
    for i in range(a, b): s[i] = ' '
s = ''.join(s)
s = re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->|<svg.*?</svg>', ' ', s, flags=re.S | re.I)
s = re.sub(r'<[^>]+>', ' ', s)
left = [w for w in re.split(r'\s{2,}', s) if re.search(r'[A-Za-zÀ-ÿ]{2,}', w)]
print(sys.argv[1].split('/')[-1], 'texte hors unités :', left[:40])
