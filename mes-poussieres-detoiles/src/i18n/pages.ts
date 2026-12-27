// Pages publiques, reprises du site de l'école. Elles sont dans l'application :
// elles restent donc lisibles sans réseau (INF-04).

export type PageId = 'projet' | 'nature' | 'equipe' | 'pratique' | 'inscription' | 'soutenir' | 'adaptation';
export type Block =
  | { type: 'text'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'facts'; items: { label: string; value: string }[] }
  | { type: 'link'; label: string; url: string };
export type Page = { title: string; intro: string; blocks: Block[] };

export const contact = {
  email: 'equipe@lespoussieresdetoiles.fr',
  address: '2738 route de Coupeau, 74310 Les Houches',
  facebook: 'https://www.facebook.com/poussieresdetoileschamonix',
  instagram: 'https://www.instagram.com/ecole_poussieresdetoiles',
  website: 'https://www.lespoussieresdetoiles.fr',
} as const;

export const mapUrl = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

const h = (text: string): Block => ({ type: 'heading', text });
const p = (text: string): Block => ({ type: 'text', text });
const facts = (...items: [string, string][]): Block => ({ type: 'facts', items: items.map(([label, value]) => ({ label, value })) });
const link = (label: string, url: string): Block => ({ type: 'link', label, url });

export const pagesFr: Record<PageId, Page> = {
  projet: {
    title: 'Projet pédagogique',
    intro: 'Deux ambiances Montessori et des temps réguliers en forêt et en montagne.',
    blocks: [
      h('Les Comètes, 3-6 ans'),
      p('L’enfant se construit en absorbant ce qui l’entoure. L’éducateur prépare l’environnement et le guide, l’enfant avance librement en suivant ses périodes sensibles : l’ordre, le langage, les sens, la vie avec les autres.'),
      p('L’ambiance compte cinq aires : vie pratique, sensoriel, langage, mathématiques et découverte du monde.'),
      h('Les Constellations, 6-12 ans'),
      p('« Aidez-moi à faire seul. » L’éducateur se place à côté de l’enfant, pas au-dessus de lui.'),
      p('L’Éducation Cosmique relie tout le socle commun de l’école primaire : langage, mathématiques, géométrie, biologie, géographie, histoire, arts et musique. Elle s’appuie sur les grands récits, les lignes de temps et le matériel pédagogique.'),
      h('Temps en pleine nature'),
      p('Les enfants vont surtout dans la forêt autour de l’école. Ils y gagnent en confiance, en autonomie et en indépendance, à leur rythme.'),
    ],
  },
  nature: {
    title: 'Permaculture',
    intro: 'Trois principes guident la vie de l’école.',
    blocks: [
      h('Prendre soin de l’humain'),
      p('Prendre soin de nous-mêmes, de nos proches et de nos voisins. L’entraide et la coopération aident chacun à prendre sa part de responsabilité.'),
      h('Prendre soin de la Terre'),
      p('Un sol en bonne santé se reconnaît à la vie qu’il abrite. Consommer moins d’objets réduit aussi notre impact.'),
      h('Partager équitablement'),
      p('Prendre ce qui correspond à son juste besoin, et partager le reste.'),
    ],
  },
  equipe: {
    title: 'Notre équipe',
    intro: 'Les adultes qui accompagnent les enfants et l’école.',
    blocks: [
      facts(
        ['Audrey Marat', 'Directrice et éducatrice 3-6 ans'],
        ['Claude Philoche', 'Éducateur 6-12 ans'],
        ['Swannie', 'Éducatrice 6-12 ans'],
        ['Yolanda Diaz', 'Assistante Montessori'],
        ['Caroline Blum', 'Soutien à l’équipe'],
        ['Sébastien Henry', 'Conseil pédagogique'],
      ),
    ],
  },
  pratique: {
    title: 'En pratique',
    intro: 'Horaires, repas et accès.',
    blocks: [
      h('Horaires'),
      facts(['École', 'Lundi, mardi, jeudi et vendredi, 8h30 à 16h15'], ['Mercredi', 'Fermé'], ['Bureau', '16h30 à 18h']),
      h('Repas'),
      p('Chaque famille prépare un panier repas. Une boîte isotherme garde le plat au chaud. Les enfants mettent la table et se servent seuls.'),
      h('Accès'),
      p('L’école est dans un chalet de la forêt de Coupeau, à 1200 mètres d’altitude. L’arrêt le plus proche est la gare des Houches, et les parents organisent un covoiturage.'),
      link('Voir l’itinéraire', mapUrl(contact.address)),
    ],
  },
  inscription: {
    title: 'Inscription et tarifs',
    intro: 'L’école accueille jusqu’à 50 enfants, de 3 à 12 ans.',
    blocks: [
      h('Les étapes'),
      p('1. Remplissez le formulaire sur le site.'),
      p('2. L’école vous propose une rencontre, sur place ou en visio.'),
      p('3. Si on fait un bout de chemin ensemble, vous réglez les frais d’inscription et remplissez le formulaire de santé.'),
      p('4. Vous recevez le contrat de scolarisation, à renvoyer signé avec le premier règlement.'),
      link('Remplir le formulaire', `${contact.website}/formulaire`),
      h('Tarifs'),
      facts(
        ['Scolarité', '600 € par mois'],
        ['Revenus au-dessus de 70 000 € par an', '800 € par mois'],
        ['À partir de deux enfants', '15 % de réduction'],
        ['Frais d’inscription', '500 € pour un cycle de 3 ans'],
      ),
      p('Le règlement se fait en une fois ou en trois fois. Les réinscriptions se font avant fin mai.'),
      h('Si le tarif dépasse votre budget'),
      p('Écrivez à l’école. Une caisse de solidarité, avec le fonds Educations Plurielles, peut prendre en charge une partie des frais.'),
    ],
  },
  soutenir: {
    title: 'Nous soutenir',
    intro: 'L’école est gérée par une association à but non lucratif.',
    blocks: [
      h('Caisse de solidarité'),
      p('Elle aide les familles en difficulté. Un don de 2 000 € finance la moitié de la scolarité annuelle d’un enfant.'),
      h('Développer l’école'),
      p('Un second fonds finance le matériel, les locaux et les travaux.'),
      p('Les dons passent par le fonds Educations Plurielles. 66 % du montant est déductible, dans la limite de 20 % du revenu imposable.'),
      link('Voir comment donner', `${contact.website}/nous-soutenir`),
    ],
  },
  adaptation: {
    title: 'La première semaine',
    intro: 'L’adaptation suit le rythme de l’enfant. Elle peut durer plus longtemps si besoin.',
    blocks: [
      facts(
        ['Dimanche', 'Découverte de l’école avec les parents, sans séparation. Petit-déjeuner le matin ou goûter l’après-midi.'],
        ['Lundi', 'Arrivée à 9h avec les parents. Fin à 10h30 pour les 3 ans, à 16h pour les 4 et 5 ans.'],
        ['Mardi', 'Arrivée à 9h. Fin à 11h30 pour les 3 ans, à 16h pour les 4 et 5 ans.'],
        ['Mercredi', 'Repos.'],
        ['Jeudi', 'Arrivée à 9h. Fin à 13h après le repas pour les 3 ans, à 16h pour les 4 et 5 ans.'],
        ['Vendredi', 'Arrivée à 9h, fin à 16h pour tous.'],
      ),
    ],
  },
};

export const pagesEn: Record<PageId, Page> = {
  projet: {
    title: 'Our approach',
    intro: 'Two Montessori classes, and regular time in the forest and mountains.',
    blocks: [
      h('Les Comètes, ages 3-6'),
      p('Children build themselves by absorbing what surrounds them. The educator prepares the environment and guides, and each child moves freely through their sensitive periods: order, language, the senses, life with others.'),
      p('The class has five areas: practical life, sensorial, language, mathematics and discovering the world.'),
      h('Les Constellations, ages 6-12'),
      p('“Help me to do it by myself.” The educator stands beside the child, not above.'),
      p('Cosmic Education connects the whole French primary curriculum: language, mathematics, geometry, biology, geography, history, arts and music. It draws on the great stories, timelines and hands-on materials.'),
      h('Time in nature'),
      p('The children mostly go to the forest around the school. They gain confidence, autonomy and independence there, at their own pace.'),
    ],
  },
  nature: {
    title: 'Permaculture',
    intro: 'Three principles guide life at the school.',
    blocks: [
      h('Care for people'),
      p('Look after ourselves, our families and our neighbours. Helping each other lets everyone take their share of responsibility.'),
      h('Care for the Earth'),
      p('You can tell healthy soil by the life it holds. Buying fewer things also lowers our impact.'),
      h('Fair share'),
      p('Take what you really need, and share the rest.'),
    ],
  },
  equipe: {
    title: 'Our team',
    intro: 'The adults who support the children and the school.',
    blocks: [
      facts(
        ['Audrey Marat', 'Head of school and educator, ages 3-6'],
        ['Claude Philoche', 'Educator, ages 6-12'],
        ['Swannie', 'Educator, ages 6-12'],
        ['Yolanda Diaz', 'Montessori assistant'],
        ['Caroline Blum', 'Team support'],
        ['Sébastien Henry', 'Educational advisor'],
      ),
    ],
  },
  pratique: {
    title: 'Practical information',
    intro: 'Hours, meals and how to get here.',
    blocks: [
      h('Hours'),
      facts(['School', 'Monday, Tuesday, Thursday and Friday, 8:30 to 16:15'], ['Wednesday', 'Closed'], ['Office', '16:30 to 18:00']),
      h('Meals'),
      p('Each family packs a lunch. An insulated box keeps it warm. The children set the table and serve themselves.'),
      h('Getting here'),
      p('The school is in a chalet in the Coupeau forest, at 1,200 metres. The nearest stop is Les Houches train station, and parents organise carpools.'),
      link('Get directions', mapUrl(contact.address)),
    ],
  },
  inscription: {
    title: 'Enrolment and fees',
    intro: 'The school takes up to 50 children, aged 3 to 12.',
    blocks: [
      h('Steps'),
      p('1. Fill in the form on the website (in French).'),
      p('2. The school invites you to meet, on site or by video call.'),
      p('3. If we decide to go ahead together, you pay the enrolment fee and fill in the health form.'),
      p('4. You receive the school contract, to return signed with the first payment.'),
      link('Fill in the form', `${contact.website}/formulaire`),
      h('Fees'),
      facts(
        ['Tuition', '€600 per month'],
        ['Income above €70,000 per year', '€800 per month'],
        ['From two children', '15% discount'],
        ['Enrolment fee', '€500 for a 3-year cycle'],
      ),
      p('You can pay in one or three instalments. Re-enrolment closes at the end of May.'),
      h('If the fees are beyond your budget'),
      p('Write to the school. A solidarity fund, run with Educations Plurielles, can cover part of the fees.'),
    ],
  },
  soutenir: {
    title: 'Support us',
    intro: 'The school is run by a non-profit association.',
    blocks: [
      h('Solidarity fund'),
      p('It helps families in difficulty. A €2,000 donation covers half of a child’s yearly tuition.'),
      h('Growing the school'),
      p('A second fund pays for materials, premises and building work.'),
      p('Donations go through the Educations Plurielles fund. In France, 66% of the amount is tax-deductible, up to 20% of taxable income.'),
      link('See how to donate', `${contact.website}/nous-soutenir`),
    ],
  },
  adaptation: {
    title: 'The first week',
    intro: 'Settling in follows the child’s pace. It can take longer if needed.',
    blocks: [
      facts(
        ['Sunday', 'Discover the school with parents, no separation. Breakfast in the morning or a snack in the afternoon.'],
        ['Monday', 'Arrive at 9:00 with parents. Ends at 10:30 for age 3, at 16:00 for ages 4 and 5.'],
        ['Tuesday', 'Arrive at 9:00. Ends at 11:30 for age 3, at 16:00 for ages 4 and 5.'],
        ['Wednesday', 'Rest day.'],
        ['Thursday', 'Arrive at 9:00. Ends at 13:00 after lunch for age 3, at 16:00 for ages 4 and 5.'],
        ['Friday', 'Arrive at 9:00, ends at 16:00 for everyone.'],
      ),
    ],
  },
};
