// Charte reprise du site de l'école. Contrastes vérifiés (WCAG AA) :
// blanc sur forest 4,9 ; deep sur yellow 6,1 ; deep sur cream 8,1 ; night sur cream 15,9.
export const colors = {
  forest: '#69745D',
  deep: '#434F37',
  yellow: '#E7DA78',
  peach: '#FFBC87',
  cream: '#FFF5ED',
  white: '#FFFFFF',
  night: '#111A39',
  soft: '#5B6350',
  line: '#DDD6C8',
  alert: '#9A2F12',
  alertSoft: '#FFE3D1',
} as const;

export const fonts = {
  title: 'SpecialElite_400Regular',
  regular: 'Jost_400Regular',
  medium: 'Jost_500Medium',
  semibold: 'Jost_600SemiBold',
} as const;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 40 } as const;
export const radius = 10;
/** Largeur maximale du contenu, pour tablette et ordinateur. */
export const maxWidth = 680;
