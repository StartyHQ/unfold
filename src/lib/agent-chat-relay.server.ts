import { openChat, streamAgentTurn as stream } from '@/lib/capabilities.server';
import { schemeFromId, withThemeHint } from '@/lib/color-schemes';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import { completeDesignReply, htmlDesignOf } from '@/lib/design-studio';
import {
  inheritDesignTheme,
  readDesignThemes,
} from '@/lib/design-themes.server';
import { creditCosts } from '@/lib/pricing-plans';

export { resumeAgentTurn } from '@/lib/capabilities.server';

export const streamAgentTurn: typeof stream = async (agent, turn, options) => {
  if (
    !options.session.startsWith('conversational_agent:') ||
    !('message' in turn)
  )
    return stream(agent, turn, options);
  const chat = await openChat(options.session, { userId: options.userId });
  const existingDesign = chat.messages.some(
    (message) => completeDesignReply(message) && htmlDesignOf(message.content)
  );
  const release = await reserveDesignCredits(
    options.userId,
    existingDesign ? creditCosts.revision : creditCosts.design
  );
  try {
    const { userId, session } = options;
    const themes = await readDesignThemes(userId, session);
    const inherited =
      !chat.messages.length && !chat.running && !themes.project
        ? themes.default
        : null;
    if (inherited) await inheritDesignTheme(userId, session, inherited);
    const theme = themes.project ?? inherited;
    const scheme = theme && schemeFromId(theme.scheme);
    return await stream(
      agent,
      scheme
        ? { ...turn, message: withThemeHint(turn.message, scheme, theme) }
        : turn,
      options
    );
  } catch (error) {
    await release().catch(console.error);
    throw error;
  }
};
