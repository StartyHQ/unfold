import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth.server';
import { designPageId } from '@/lib/design-studio';
import { deleteProject, renameProject } from '@/lib/project-management.server';

const project = z.object({
  kind: z.enum(['designs', 'presentations', 'website', 'legacy']),
  id: z.string().max(90),
});
const validProject = ({ id, kind }: z.infer<typeof project>) =>
  kind === 'website' || kind === 'legacy'
    ? z.uuid().safeParse(id).success
    : Boolean(designPageId(id));

export type ManagedProject = z.infer<typeof project>;

export const renameStudioProject = createServerFn({ method: 'POST' })
  .validator(
    project
      .extend({ title: z.string().trim().min(1).max(80) })
      .refine(validProject)
  )
  .handler(async ({ data }) =>
    renameProject((await requireUser()).id, data, data.title)
  );

export const deleteStudioProject = createServerFn({ method: 'POST' })
  .validator(project.refine(validProject))
  .handler(async ({ data }) => {
    await deleteProject((await requireUser()).id, data);
    return { deleted: true };
  });
