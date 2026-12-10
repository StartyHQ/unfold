import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireUser } from '@/lib/auth.server';
import {
  lastStudioProduct,
  saveStudioProduct,
  studioProject,
} from '@/lib/design-projects.server';
import { deckLibrary } from '@/lib/decks.server';
import { designChatId } from '@/lib/design-studio';
import { liveProducts } from '@/lib/products';

export const getLastStudioProduct = createServerFn({ method: 'GET' }).handler(
  async () => lastStudioProduct((await requireUser()).id)
);

export const rememberStudioProduct = createServerFn({ method: 'POST' })
  .validator(z.enum(liveProducts.map(({ id }) => id)))
  .handler(async ({ data }) =>
    saveStudioProduct((await requireUser()).id, data)
  );

export const readStudioProject = createServerFn({ method: 'GET' })
  .validator(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const chat = designChatId(data);
    return chat ? studioProject(user.id, chat) : null;
  });

export const listPresentationProjects = createServerFn({
  method: 'GET',
}).handler(async () => deckLibrary((await requireUser()).id));

export const lastStudioProductQuery = (userId: string) =>
  queryOptions({
    queryKey: ['studio-product', userId],
    queryFn: () => getLastStudioProduct(),
    staleTime: Infinity,
  });

export const presentationProjectsQuery = (userId: string) =>
  queryOptions({
    queryKey: ['studio-projects', 'deck', userId],
    queryFn: () => listPresentationProjects(),
  });
