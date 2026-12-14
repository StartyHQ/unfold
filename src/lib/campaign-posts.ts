export type CampaignPost = { title: string; caption: string };

export type CampaignPostProposal = {
  id: string;
  prompt: string;
  grounded: boolean;
};

export type ApprovedPostBrief = CampaignPostProposal & {
  website: string;
  angles: { title: string; direction: string; excerpt: string }[];
  tone: string;
  audience: string;
  platforms: string[];
};

export type CampaignPostDraft =
  | { status: 'unapproved'; website: string }
  | ({
      brief: ApprovedPostBrief;
      approvedAt: number;
      attempt: string;
      startedAt: number;
      tries: number;
    } & (
      | { status: 'writing' }
      | { status: 'done'; posts: CampaignPost[] }
      | { status: 'failed'; error: string }
    ));

export type CampaignPostBoard =
  | { status: 'preparing' }
  | { status: 'unapproved'; proposal: CampaignPostProposal }
  | { status: 'writing'; proposal: CampaignPostProposal }
  | { status: 'done'; proposal: CampaignPostProposal; posts: CampaignPost[] }
  | {
      status: 'failed';
      proposal: CampaignPostProposal;
      error: string;
      retry: boolean;
    };
