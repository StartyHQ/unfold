import { create } from 'zustand';
import { emptyBrief, type Brief } from '@/lib/audience-brief';

// A working draft, kept across workspace navigation but never stored or sent.
export const useBriefStore = create<{
  brief: Brief;
  stageIndex: number;
  setStage: (stageIndex: number) => void;
  setField: (id: keyof Brief, value: string) => void;
}>((set) => ({
  brief: emptyBrief,
  stageIndex: 0,
  setStage: (stageIndex) => set({ stageIndex }),
  setField: (id, value) =>
    set(({ brief }) => ({ brief: { ...brief, [id]: value } })),
}));
