import { createServerFn } from '@tanstack/react-start';

import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import { startCapability } from '@/lib/capabilities.server';
import { designRequest, formats } from '@/lib/design';

export const generateDesign = createServerFn({ method: 'POST' })
  .validator(designRequest)
  .handler(async ({ data }) => {
    const user = await requireUser();
    const format =
      formats.find(({ value }) => value === data.format) ?? formats[0];
    const prompt = [
      `Render one polished, flat, front-on digital interface concept as ${format.frame}. Fill the entire canvas with a single screen. No device shell, screenshot border, presentation board, perspective, or surrounding scenery.`,
      'Use an intentional grid, clear hierarchy, accessible contrast, and restrained, coherent typography. Use short visual labels and minimal copy; do not rely on long legible text. Follow the audience, purpose, components and visual direction described below. Where no style is given, use clean contemporary editorial typography, calm neutral surfaces and one accent.',
      `Design brief:\n${data.prompt}`,
    ].join('\n\n');
    const job = await startCapability(
      'text_to_image@2',
      { prompt, image_size: format.size, output_format: 'png' },
      { userId: user.id }
    );
    await trackServer(user.id, 'design_generation_started', {
      prompt_length: data.prompt.length,
      format: data.format,
    });
    return { jobId: job.job_id };
  });
