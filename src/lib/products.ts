export const products = [
  {
    id: 'designs',
    name: 'Designs',
    sub: 'App and web screens',
    to: '/studio',
    kind: 'design',
    status: 'live',
  },
  {
    id: 'presentations',
    name: 'Presentations',
    sub: 'Slide decks',
    to: '/studio/presentations',
    kind: 'deck',
    status: 'live',
  },
  { id: 'posters', name: 'Posters', sub: 'Social and print', status: 'soon' },
  { id: 'videos', name: 'Videos', sub: 'Short promos', status: 'soon' },
  {
    id: 'campaigns',
    name: 'Campaigns',
    sub: 'Everything at once',
    status: 'soon',
  },
] as const;

export type ProductId = (typeof products)[number]['id'];
export const liveProducts = products.filter(
  (product) => product.status === 'live'
);
export type StudioProduct = (typeof liveProducts)[number];
export type ProjectKind = StudioProduct['kind'];
export const [designs, presentations] = products;
