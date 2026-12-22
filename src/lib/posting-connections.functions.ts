import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireUser } from '@/lib/auth.server';
import { connectPromptOf, runConnector } from '@/lib/capabilities.server';

// Verify the provider accepted a read with this person's connection.
// Never send provider responses (which can contain account details) to the client.
export const myPostingConnection = createServerFn({ method: 'GET' })
  .validator(z.object({ platform: z.enum(['facebook', 'linkedin']) }))
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    try {
      if (data.platform === 'facebook') {
        await runConnector(
          'facebook',
          'FACEBOOK_LIST_MANAGED_PAGES',
          { fields: 'id,name,tasks', limit: 1 },
          { userId }
        );
      } else {
        await runConnector('linkedin', 'LINKEDIN_GET_MY_INFO', {}, { userId });
      }
      return { access: 'verified' as const };
    } catch (error) {
      if (connectPromptOf(error)) return { access: 'connect' as const };
      throw error;
    }
  });
