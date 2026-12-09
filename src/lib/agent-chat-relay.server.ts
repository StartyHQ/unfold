import { openChat, streamAgentTurn as stream } from '@/lib/capabilities.server';
import { schemeFromId, withThemeHint } from '@/lib/color-schemes';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import { designSchemes } from '@/lib/design-schemes.server';
import { withSavedDesign } from '@/lib/design-studio';
import {
  inheritDesignTheme,
  readDesignThemes,
} from '@/lib/design-themes.server';
import { designVersions } from '@/lib/design-versions';
import { creditCosts } from '@/lib/pricing-plans';

export { resumeAgentTurn } from '@/lib/capabilities.server';

export const streamAgentTurn: typeof stream = async (agent, turn, options) => {
  if (
    !options.session.startsWith('conversational_agent:') ||
    !('message' in turn)
  )
    return stream(agent, turn, options);
  const { userId, session } = options;
  const [chat, recipes] = await Promise.all([
    openChat(session, { userId }),
    designSchemes(userId, session),
  ]);
  const latest = designVersions(
    chat.messages,
    recipes,
    Boolean(chat.running)
  ).at(-1);
  const release = await reserveDesignCredits(
    options.userId,
    latest ? creditCosts.revision : creditCosts.design
  );
  try {
    const themes = await readDesignThemes(userId, session);
    const inherited =
      !chat.messages.length && !chat.running && !themes.project
        ? themes.default
        : null;
    if (inherited) await inheritDesignTheme(userId, session, inherited);
    const theme = themes.project ?? inherited;
    const scheme = theme && schemeFromId(theme.scheme);
    const prompt = scheme
      ? withThemeHint(turn.message, scheme, theme)
      : turn.message;
    const message = latest
      ? withSavedDesign(prompt, {
          html: latest.html,
          imageEdits: latest.edits.flatMap(({ placements, newImages }) =>
            placements.filter(({ url }) => url && newImages.has(url))
          ),
        })
      : prompt;
    return await stream(agent, { ...turn, message }, options);
  } catch (error) {
    await release().catch(console.error);
    throw error;
  }
};
