import { cn } from 'cn';
import { platforms, type Platform } from '@/lib/campaign-ideas';

export function CampaignPlatformLogo({
  platform,
  decorative,
  className,
}: {
  platform: Platform;
  decorative?: boolean;
  className?: string;
}) {
  const size = platform === 'instagram' ? 180 : 256;
  return (
    <img
      src={`/platforms/${platform}.png`}
      width={size}
      height={size}
      alt={decorative ? '' : platforms[platform]}
      className={cn('size-6 shrink-0 object-contain', className)}
    />
  );
}
