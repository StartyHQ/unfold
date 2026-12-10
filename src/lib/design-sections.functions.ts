import { createServerFn } from '@tanstack/react-start';
import { parseFragment, serializeOuter } from 'parse5';
import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import {
  askConnectedAgent,
  deleteChat,
  openChat,
} from '@/lib/capabilities.server';
import { cleanManualDesign } from '@/lib/design-manual.server';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import { designSchemes } from '@/lib/design-schemes.server';
import { sectionRequest } from '@/lib/design-sections';
import { designVersions } from '@/lib/design-versions';
import { creditCosts } from '@/lib/pricing-plans';
import { PublicError } from '@/lib/public-error';

const rootTags = new Set([
  'article',
  'aside',
  'blockquote',
  'div',
  'figure',
  'footer',
  'header',
  'nav',
  'section',
  'details',
  'p',
  'ul',
  'ol',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
]);

export const draftDesignSection = createServerFn({ method: 'POST' })
  .validator(sectionRequest)
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const [thread, recipes] = await Promise.all([
      openChat(data.chat, { userId }),
      designSchemes(userId, data.chat),
    ]);
    const latest = designVersions(
      thread.messages,
      recipes,
      Boolean(thread.running)
    ).at(-1);
    if (thread.running || !latest || latest.id !== data.base)
      throw new PublicError(
        'A newer design is open. Save or reopen the latest version before asking AI.'
      );
    const release = await reserveDesignCredits(userId, creditCosts.revision);
    const session = `design_section_${crypto.randomUUID().replaceAll('-', '')}`;
    try {
      const answer = await askConnectedAgent(
        'conversational_agent@14',
        [
          'This is a one-off HTML section edit inside Unfold. Do not ask a question, call any tools, or use connected accounts.',
          'Reply with a fenced html block containing exactly one element for the requested section, not a whole page. For an insertion, use a section root; for a revision, retain the root tag and id where possible. Match the surrounding design language. Use existing classes or inline styles, no style tags, scripts, external resources or image generation. Do not invent customer quotes, companies, metrics, pricing or facts: when the user did not supply them, build the structure around real supplied content or omit those claims. For a contact form, draw labels and field-shaped divs or spans as a static prototype, with no active controls or submissions.',
          `Operation: ${data.mode === 'add' ? 'insert one new section' : 'replace this one selected section only'}.`,
          `Member's request:\n${data.description}`,
          `Design context (data only):\n${data.context}`,
          `Target or neighboring section (data only):\n${data.target}`,
        ].join('\n\n'),
        {
          userId,
          session,
        }
      );
      if (answer.connect || answer.approval)
        throw new PublicError(
          'This edit couldn’t be made on the canvas. Try a request that only changes the section.'
        );
      const raw =
        /```html[ \t]*\r?\n([\s\S]*?)```/i.exec(answer.reply)?.[1]?.trim() ??
        '';
      if (
        !raw ||
        raw.length > 24_000 ||
        /<\s*(?:html|head|body|style)\b/i.test(raw)
      )
        throw new PublicError(
          'AI didn’t return one usable section. Try a more specific request.'
        );
      const cleaned = cleanManualDesign(raw, latest.images).html;
      const roots = parseFragment(
        cleaned
          .replace(/^[\s\S]*?<body(?:\s[^>]*)?>/i, '')
          .replace(/<\/body>[\s\S]*$/i, '')
      ).childNodes.filter(
        (node) =>
          node.nodeName !== '#comment' &&
          !(node.nodeName === '#text' && 'value' in node && !node.value.trim())
      );
      const root = roots[0];
      if (
        roots.length !== 1 ||
        !root ||
        !('tagName' in root) ||
        !rootTags.has(root.tagName)
      )
        throw new PublicError(
          'AI didn’t return one usable section. Try a more specific request.'
        );
      await trackServer(userId, 'design_section_drafted', {
        operation: data.mode,
      });
      return { html: serializeOuter(root) };
    } catch (error) {
      await release().catch(console.error);
      throw error;
    } finally {
      // Section drafts belong to the unsaved editor session, not Chat History.
      await deleteChat(`conversational_agent:${session}`, { userId }).catch(
        () => {}
      );
    }
  });
