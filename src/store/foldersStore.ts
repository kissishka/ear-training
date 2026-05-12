import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import * as foldersDAO from '../db/folders';
import type { Folder } from '../types/folder';

interface FoldersState {
  folders: Folder[];
  loaded: boolean;

  load: () => Promise<void>;
  createFolder: (name: string) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
}

export const useFoldersStore = create<FoldersState>((set, get) => ({
  folders: [],
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    const folders = await foldersDAO.list();
    set({ folders, loaded: true });
  },

  createFolder: async (name: string) => {
    const folder: Folder = {
      id: uuidv4(),
      name: name.trim(),
      createdAt: Date.now(),
    };
    await foldersDAO.save(folder);
    set((s) => ({ folders: [...s.folders, folder] }));
    return folder;
  },

  renameFolder: async (id: string, name: string) => {
    const existing = get().folders.find((f) => f.id === id);
    if (!existing) return;
    const updated: Folder = { ...existing, name: name.trim() };
    await foldersDAO.save(updated);
    set((s) => ({
      folders: s.folders.map((f) => (f.id === id ? updated : f)),
    }));
  },

  deleteFolder: async (id: string) => {
    await foldersDAO.del(id);
    set((s) => ({ folders: s.folders.filter((f) => f.id !== id) }));
  },
}));
