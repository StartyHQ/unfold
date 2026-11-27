export type DesignIdea = {
  id: string;
  title: string;
  genre: string;
  format: 'desktop' | 'mobile';
  description: string;
  imageAlt: string;
  keywords: string;
  prompt: string;
};

export const designIdeas: DesignIdea[] = [
  {
    id: 'saas',
    title: 'Product analytics dashboard',
    genre: 'SaaS',
    format: 'desktop',
    description: 'Activation metrics at a glance',
    imageAlt:
      'Blue analytics dashboard with metric tiles and an activation chart',
    keywords: 'software b2b web app reporting data metrics product team',
    prompt:
      'Design a desktop SaaS analytics dashboard for product teams tracking new-user activation. Make it easy to compare activation over time and open a detailed report. Include a slim left navigation, a date range, three key metrics, and one large trend chart. Use white surfaces, deep navy text, pale blue chart fills, and a single pink highlight.',
  },
  {
    id: 'nutrition',
    title: 'Daily food diary',
    genre: 'Nutrition',
    format: 'mobile',
    description: 'A friendly daily meal log',
    imageAlt:
      'Peach and cream food diary with a daily summary ring and meal entries',
    keywords: 'health wellness tracker meals food diet nutrition app habit',
    prompt:
      'Design a mobile nutrition app for people who want a simple daily food diary. Make logging a meal the main action. Include a Today heading, a compact nutrition summary, and a chronological meal list with small food illustrations. Use warm ivory, soft peach, readable dark typography, and terracotta accents.',
  },
  {
    id: 'commerce',
    title: 'Design shop product page',
    genre: 'E-commerce',
    format: 'desktop',
    description: 'A gallery-led page for a desk lamp',
    imageAlt:
      'Lilac product page with a sculptural steel lamp and finish swatches',
    keywords:
      'ecommerce commerce retail store shopping storefront interiors product detail',
    prompt:
      'Design a desktop product page for a design shop selling a sculptural desk lamp. Help shoppers choose a finish and add the lamp to their bag. Pair one large editorial product image with a concise product description, finish swatches, a price, and one clear Add to bag button. Use a cool lilac image backdrop, white space, dark plum text, and restrained type.',
  },
  {
    id: 'learning',
    title: 'Language learning onboarding',
    genre: 'Education',
    format: 'mobile',
    description: 'Pick a daily practice goal',
    imageAlt:
      'Language-learning screen with colorful speech shapes and practice time choices',
    keywords: 'edtech learning onboarding lessons language course study habit',
    prompt:
      'Design a mobile onboarding screen for adults starting a language course. The main action is choosing a daily practice goal and continuing. Include a short headline, a geometric conversation illustration, a few clearly labeled time options, and a prominent Continue button. Use butter yellow, cobalt blue, and warm ivory with friendly typography.',
  },
  {
    id: 'travel',
    title: 'Fjord discovery landing page',
    genre: 'Travel',
    format: 'desktop',
    description: 'Destination search in an editorial layout',
    imageAlt:
      'Travel landing page with a layered fjord landscape and destination search',
    keywords:
      'tourism booking trip guide destinations outdoors adventure landing website',
    prompt:
      'Design a desktop travel discovery landing page for independent travelers exploring Norwegian fjords. Make finding a destination the primary action. Use a wide fjord image, a short editorial headline, a prominent destination search, and two curated destination cards below. Pair deep fjord teal and snowy blue with generous spacing and elegant display type.',
  },
  {
    id: 'finance',
    title: 'Monthly spending tracker',
    genre: 'Personal finance',
    format: 'mobile',
    description: 'See where your money goes',
    imageAlt:
      'Dark budgeting screen with a lilac and mint chart and spending categories',
    keywords:
      'fintech budgeting budget expenses money banking tracker spending app',
    prompt:
      'Design a mobile budgeting overview for people tracking everyday expenses. Make it easy to see the monthly total and identify the biggest spending categories. Include a month selector, a stacked spending chart, a short category breakdown, and quiet bottom navigation. Use midnight indigo, lilac and mint chart accents, and high-contrast text with tabular figures.',
  },
];

export function filterDesignIdeas(query: string, format?: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return designIdeas.filter((idea) => {
    if (format && idea.format !== format) return false;
    const searchable = [
      idea.title,
      idea.genre,
      idea.format,
      idea.description,
      idea.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
}
