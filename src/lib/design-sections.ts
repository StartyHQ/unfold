import { z } from 'zod';
import { boardChatSchema } from './design-board';

export const addSectionIdeas = [
  'Testimonials',
  'FAQ',
  'Pricing',
  'Contact form',
  'Gallery',
  'Logos',
  'Stats',
];
export const editSectionIdeas = ['Shorter', 'More persuasive', 'New layout'];
export const sectionChanges = z.object({
  added: z.number().int().min(0).max(1000),
  moved: z.number().int().min(0).max(1000),
  duplicated: z.number().int().min(0).max(1000),
  deleted: z.number().int().min(0).max(1000),
  revised: z.number().int().min(0).max(1000),
});
export type SectionChanges = z.infer<typeof sectionChanges>;

export const sectionRequest = z.object({
  chat: boardChatSchema,
  base: z.string().regex(/^(?:(?:edit|scheme)-)?\d{1,12}$/),
  mode: z.enum(['add', 'revise']),
  description: z.string().trim().min(2).max(1200),
  target: z.string().max(23_000),
  context: z.string().max(16_000),
});

export function editableSections(root: Pick<ParentNode, 'querySelectorAll'>) {
  return [
    ...root.querySelectorAll<HTMLElement>('header,section,footer,main > *'),
  ].filter(
    (node) =>
      node.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
      !['style', 'script', 'template', 'main'].includes(node.localName) &&
      (node.parentElement?.localName === 'main' ||
        (node.parentNode === root &&
          ['header', 'section', 'footer'].includes(node.localName)))
  );
}
