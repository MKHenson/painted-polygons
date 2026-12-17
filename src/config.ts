export const SITE = {
  name: 'Painted Polygons',
  tagline: 'Hand-painted worlds, one polygon at a time.',
  description: 'Painted Polygons is an indie studio making RE-WILD, a game about time travel and natural history that you can play in your browser.',
  email: 'hello@paintedpolygons.com',
};

/** Origin of the RE-WILD client build. The Play page embeds it in an iframe. */
export const GAME_URL: string =
  import.meta.env.PUBLIC_GAME_URL || 'https://rewild-client.s3-website.fr-par.scw.cloud';

/** Endpoint of the contact function (functions/contact). */
export const CONTACT_URL: string = import.meta.env.PUBLIC_CONTACT_URL || '';

/** Buttondown username. The newsletter form posts to this list. */
export const NEWSLETTER_USER = 'painted-polygons';

export const SOCIALS = [
  { label: 'YouTube', url: 'https://www.youtube.com/@mathewkhenson' },
  { label: 'Bluesky', url: 'https://bsky.app/profile/mathenson.bsky.social' },
  { label: 'GitHub', url: 'https://github.com/MKHenson' },
];

export const NAV = [
  { label: 'Field notes', href: '/blog/' },
  { label: 'About', href: '/about/' },
  { label: 'Contact', href: '/contact/' },
];

/** The game's own page. The header shows it as a button. */
export const PLAY = { label: 'Play', href: '/play/' };
