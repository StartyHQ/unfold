import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type StudioLook = {
  accent: 'signature' | 'soft';
  font: 'google' | 'system';
  corners: 'soft' | 'compact' | 'round';
};

export const useStudioLook = create<{
  look: StudioLook;
  save: (look: StudioLook) => void;
}>()(
  persist(
    (set) => ({
      look: { accent: 'signature', font: 'google', corners: 'soft' },
      save: (look) => set({ look }),
    }),
    { name: 'sightline-studio-look', skipHydration: true }
  )
);
