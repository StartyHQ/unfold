import { openChat, streamAgentTurn as stream } from '@/lib/capabilities.server';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import { completeDesignReply, htmlDesignOf } from '@/lib/design-studio';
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
    return await stream(agent, turn, options);
  } catch (error) {
    await release().catch(console.error);
    throw error;
  }
};
