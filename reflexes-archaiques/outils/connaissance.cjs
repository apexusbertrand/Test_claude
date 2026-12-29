// Fabrique www/connaissance.md, tout ce que l'assistant du chat a le droit de savoir :
//   node reflexes-archaiques/outils/connaissance.cjs
// Source 1 : le texte de www/index.html, pris tel quel. Sources 2 et 3 : les notes de chat/.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const RACINE = join(__dirname, '..');
const SORTIE = join(RACINE, 'www/connaissance.md');
const lire = (chemin) => readFileSync(join(RACINE, chemin), 'utf8');

const ENTITES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"' };
const AVANT = { h1: '\n## ', h2: '\n## ', h3: '\n### ', h4: '\n#### ', li: '- ', dt: '- ', dd: ' : ' };

function texteDuSite() {
  const contenu = lire('www/index.html').match(/<main[^>]*>([\s\S]*)<\/main>/)[1];
  return contenu
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(svg|form|noscript)[\s\S]*?<\/\1>/g, '')
    .replace(/<p class="actions">[\s\S]*?<\/p>/g, '') // des boutons, pas du contenu
    .replace(/\s+/g, ' ')
    .replace(/<\/dt> ?<dd>/g, ' : ')
    .replace(/<br>/g, '\n')
    .replace(/<(h[1-4]|li|dt|dd)\b[^>]*>/g, (_, balise) => AVANT[balise])
    .replace(/<\/(h[1-4]|li|p|dd)>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(\w+);/g, (_, nom) => ENTITES[nom])
    .split('\n').map((ligne) => ligne.replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim())
    .filter((ligne) => ligne !== '-')
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const connaissance = () => [
  '# SOURCE 1 : le site d\'Audrey Marat (https://www.reflexesarchaiques.org/)\n\nTexte de la page, mot pour mot. « Je » désigne Audrey Marat.',
  texteDuSite(),
  lire('chat/reflexes-org.md').trim(),
  lire('chat/wikipedia.md').trim(),
].join('\n\n') + '\n';

if (require.main === module) {
  writeFileSync(SORTIE, connaissance());
  console.log(`${SORTIE} : ${connaissance().length} caractères`);
}

module.exports = { connaissance, SORTIE };
