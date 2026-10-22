import { create } from "zustand";

interface HeatmapInspectState {
  isOpen: boolean;
  selectedDay: number | null;
  selectedDateStr: string | null;
  openInspect: (day: number, dateStr?: string | null) => void;
  closeInspect: () => void;
}

export const useHeatmapInspectStore = create<HeatmapInspectState>((set) => ({
  isOpen: false,
  selectedDay: null,
  selectedDateStr: null,
  openInspect: (day: number, dateStr?: string | null) =>
    set({ isOpen: true, selectedDay: day, selectedDateStr: dateStr || null }),
  closeInspect: () =>
    set({ isOpen: false, selectedDay: null, selectedDateStr: null }),
}));
