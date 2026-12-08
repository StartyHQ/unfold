// Browser-only on purpose: the unsent prompt is a temporary tab draft for sign-in handoff, not a saved result or account record.
import { create } from 'zustand';
import { designRequest } from '@/lib/design';

const handoff = 'sightline-sign-in-draft';

export const useDesignDraft = create<{
  prompt: string;
  format: 'desktop' | 'mobile';
  setPrompt: (prompt: string) => void;
  setFormat: (format: 'desktop' | 'mobile') => void;
}>((set) => ({
  prompt: '',
  format: 'desktop',
  setPrompt: (prompt) => set({ prompt }),
  setFormat: (format) => set({ format }),
}));

/** Carry a public landing prompt through sign-in without putting it in the URL. */
export function stageLandingDraft(draft: {
  prompt: string;
  format: 'desktop' | 'mobile';
}) {
  useDesignDraft.setState(draft);
  try {
    sessionStorage.setItem(handoff, JSON.stringify(draft));
  } catch {
    // In-app navigation still has the draft in memory.
  }
}

export function restoreSignInDraft() {
  try {
    const saved = sessionStorage.getItem(handoff);
    sessionStorage.removeItem(handoff);
    if (!saved || useDesignDraft.getState().prompt) return;
    const draft = designRequest.safeParse(JSON.parse(saved));
    if (draft.success) useDesignDraft.setState(draft.data);
  } catch {
    // Some browsers block storage inside embedded previews.
  }
}
