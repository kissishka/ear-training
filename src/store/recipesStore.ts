/**
 * Recipes Zustand store — Phase 6 (Task #6).
 *
 * Manages the in-memory list of saved DrillRecipes and syncs with
 * IndexedDB via the recipes DAO (src/db/recipes.ts).
 */
import { create } from 'zustand';
import * as recipesDAO from '../db/recipes';
import type { DrillRecipe } from '../types/recipe';

interface RecipesState {
  /** All saved recipes, ordered by createdAt ascending (from DB index). */
  recipes: DrillRecipe[];
  /** True once the initial list() load has completed. */
  loaded: boolean;

  /** Load all recipes from IndexedDB (idempotent — skips if already loaded). */
  load: () => Promise<void>;
  /** Save (insert or overwrite) a recipe and refresh the in-memory list. */
  saveRecipe: (recipe: DrillRecipe) => Promise<void>;
  /** Delete a recipe by id and update the in-memory list. */
  deleteRecipe: (id: string) => Promise<void>;
  /** Move a recipe into a folder (or back to top level when folderId is null). */
  moveRecipeToFolder: (recipeId: string, folderId: string | null) => Promise<void>;
}

export const useRecipesStore = create<RecipesState>((set, get) => ({
  recipes: [],
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    const recipes = await recipesDAO.list();
    set({ recipes, loaded: true });
  },

  saveRecipe: async (recipe: DrillRecipe) => {
    await recipesDAO.save(recipe);
    // Re-fetch to keep ordering consistent with DB index.
    const recipes = await recipesDAO.list();
    set({ recipes });
  },

  deleteRecipe: async (id: string) => {
    await recipesDAO.del(id);
    set((state) => ({ recipes: state.recipes.filter((r) => r.id !== id) }));
  },

  moveRecipeToFolder: async (recipeId: string, folderId: string | null) => {
    const existing = get().recipes.find((r) => r.id === recipeId);
    if (!existing) return;
    const updated: DrillRecipe = { ...existing, folderId };
    await recipesDAO.save(updated);
    set((state) => ({
      recipes: state.recipes.map((r) => (r.id === recipeId ? updated : r)),
    }));
  },
}));
