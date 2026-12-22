// This app's own events; AGENTS.md ("Analytics") shows how to add one.
export const appEvents = {
  campaign_post_published: {
    from: 'server',
    about: 'Instagram confirmed publication of a campaign post',
    props: {} as { platform: string },
  },
  campaign_platform_draft_written: {
    from: 'server',
    about: 'A platform-specific campaign draft was written and saved',
    props: {} as { platform: string },
  },
  campaign_site_read: {
    from: 'server',
    about: 'A campaign scanned public business pages',
    props: {} as { pages: number; verified: boolean },
  },
  campaign_ideas_written: {
    from: 'server',
    about: 'A campaign saved new or revised social post ideas',
    props: {} as { count: number; revision: boolean },
  },
  campaign_media_generated: {
    from: 'server',
    about:
      'An image or video was generated after a person submitted a campaign prompt',
    props: {} as { kind: 'image' | 'video' },
  },
  brand_scanned: {
    from: 'server',
    about: 'A website brand scan completed and saved a brand kit',
    props: {} as { page_count: number; photo_count: number },
  },
  brand_sources_read: {
    from: 'server',
    about: 'AI interpreted the public sources gathered during a brand scan',
  },
  brand_edit_interpreted: {
    from: 'server',
    about: 'AI interpreted a requested brand kit edit',
  },
  campaign_posts_drafted: {
    from: 'server',
    about:
      'Social post drafts were saved after the campaign prompt was approved',
    props: {} as { post_count: number },
  },
  deck_outline_written: {
    from: 'server',
    about: 'A presentation outline was written or revised',
    props: {} as { slide_count: number },
  },
  deck_generated: {
    from: 'server',
    about: 'A presentation was generated',
    props: {} as { slide_count: number; credits: number; image_count: number },
  },
  deck_revised: {
    from: 'server',
    about: 'A presentation or its notes were revised',
    props: {} as { scope: string },
  },
  deck_image_generated: {
    from: 'server',
    about: 'A replacement presentation image was generated',
    props: {} as { image_count: number },
  },
  design_scheme_applied: {
    from: 'server',
    about: 'A theme was saved as a design version',
    props: {} as { scheme: string; fonts: boolean; surfaces: boolean },
  },
  design_version_restored: {
    from: 'server',
    about: 'A member made an older design version current again',
  },
  design_scheme_undone: {
    from: 'server',
    about:
      'A member removed their newest manually saved theme version with Undo',
  },
  design_project_theme_changed: {
    from: 'server',
    about: 'A member changed whether new versions use a project theme',
    props: {} as { enabled: boolean },
  },
  design_default_theme_changed: {
    from: 'server',
    about: 'A member changed whether new projects start with a theme',
    props: {} as { enabled: boolean },
  },
  design_share_enabled: {
    from: 'server',
    about: 'A member created a view-only link for a design',
  },
  plan_checkout_started: {
    from: 'server',
    about: 'A member opened checkout for an Unfold subscription',
    props: {} as { plan: string; period: string; seats: number },
  },
  design_prompt_replied: {
    from: 'server',
    about:
      'Unfold finished answering a prompt with a design or a design-related reply',
    props: {} as { message_length: number },
  },
  design_image_generated: {
    from: 'server',
    about: 'Unfold generated raster imagery in a design conversation',
    props: {} as { image_count: number },
  },
  design_section_drafted: {
    from: 'server',
    about: 'A member drafted one section with AI in the direct editor',
    props: {} as { operation: 'add' | 'revise' },
  },
} satisfies Record<string, AppEvent>;

export type PropValue = string | number | boolean | null;
export type Props = Record<string, PropValue>;
// One line of a server event's `items` list (a cart's or an order's products).
export type Item = Record<string, PropValue>;
export type ServerProps = Record<string, PropValue | Item[]>;

export interface AppEvent {
  from: 'browser' | 'server';
  about: string;
  props?: ServerProps;
  /** A paid or placed order: trackServer also records the purchase on the person's contact. */
  purchase?: true;
}

type Catalog = typeof appEvents;

export type EventFrom<Source extends AppEvent['from']> = {
  [Name in keyof Catalog]: Catalog[Name] extends { from: Source }
    ? Name
    : never;
}[keyof Catalog];

export type PropsOf<Name extends keyof Catalog> = Catalog[Name] extends {
  props: infer P extends ServerProps;
}
  ? P
  : Record<string, never>;

// Counted by the template itself: a sign-up by the server (trackSignUp), these by the browser.
export const BROWSER_SIGN_IN_EVENTS = ['signed_in', 'signed_out'] as const;
export type BrowserSignInEvent = (typeof BROWSER_SIGN_IN_EVENTS)[number];
export type SignInEvent = 'signed_up' | BrowserSignInEvent;
