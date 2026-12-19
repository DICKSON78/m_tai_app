import { create } from 'zustand';
import type { MaterialIcons } from '@expo/vector-icons';

export type DialogTone = 'info' | 'success' | 'error' | 'warning' | 'confirm' | 'danger';

export interface DialogDetail {
  icon?: keyof typeof MaterialIcons.glyphMap;
  label?: string;
  value: string;
}

export interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  tone: DialogTone;
  icon?: keyof typeof MaterialIcons.glyphMap;
  details?: DialogDetail[];
  confirmText: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface DialogState {
  queue: DialogRequest[];
  push: (d: Omit<DialogRequest, 'id'>) => void;
  resolve: (confirmed: boolean) => void;
}

let nextId = 1;

export const useDialogStore = create<DialogState>((set, get) => ({
  queue: [],
  push: (d) => set((s) => ({ queue: [...s.queue, { ...d, id: nextId++ }] })),
  resolve: (confirmed) => {
    const [current, ...rest] = get().queue;
    set({ queue: rest });
    if (!current) return;
    // Run callbacks after the modal is dismissed so a follow-up dialog can queue.
    setTimeout(() => (confirmed ? current.onConfirm?.() : current.onCancel?.()), 0);
  },
}));
