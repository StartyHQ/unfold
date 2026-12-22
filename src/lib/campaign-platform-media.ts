import type { Platform } from './campaign-ideas';
import type { IdeaCampaign } from './campaign-ideas.functions';

export type CampaignIdeaRow = IdeaCampaign['ideas'][number];
export type CampaignRun = IdeaCampaign['media'][number];

export function readyPlatformMedia(history: CampaignRun[], platform: Platform) {
  return history.filter(
    (run) =>
      run.status === 'done' &&
      run.url &&
      (platform !== 'tiktok' || run.kind === 'video')
  );
}
