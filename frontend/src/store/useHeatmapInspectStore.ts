import { create } from "zustand";

interface HeatmapInspectState {
  isOpen: boolean;
  selectedDay: number | null;
  openInspect: (day: number) => void;
  closeInspect: () => void;
}

export const useHeatmapInspectStore = create<HeatmapInspectState>((set) => ({
  isOpen: false,
  selectedDay: null,
  openInspect: (day: number) => set({ isOpen: true, selectedDay: day }),
  closeInspect: () => set({ isOpen: false, selectedDay: null }),
}));
