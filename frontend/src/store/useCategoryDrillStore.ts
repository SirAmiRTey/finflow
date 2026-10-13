import { create } from "zustand";

interface CategoryDrillState {
  isOpen: boolean;
  categoryId: string | null;
  open: (id: string) => void;
  close: () => void;
}

export const useCategoryDrillStore = create<CategoryDrillState>((set) => ({
  isOpen: false,
  categoryId: null,
  open: (id: string) => set({ isOpen: true, categoryId: id }),
  close: () => set({ isOpen: false, categoryId: null }),
}));
