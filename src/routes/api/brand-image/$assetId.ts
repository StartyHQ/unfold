import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { currentUser } from '@/lib/auth.server';
import { ownerBrandImage } from '@/lib/campaigns.server';

export const Route = createFileRoute('/api/brand-image/$assetId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const user = await currentUser();
        if (!user || !z.uuid().safeParse(params.assetId).success)
          return new Response(null, { status: 404 });
        return ownerBrandImage(user.id, params.assetId);
      },
    },
  },
});
