import { LocalStorage } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useCallback } from "react";
import { basename } from "path";

const PROJECTS_KEY = "monorepo-projects";
const SELECTED_PROJECT_KEY = "selected-project";

/**
 * A project configuration stored in LocalStorage.
 */
export interface Project {
  /** Unique identifier (the absolute path) */
  id: string;
  /** Display name (defaults to directory name) */
  name: string;
  /** Absolute path to project root */
  path: string;
  /** When the project was added */
  addedAt: number;
}

/**
 * Hook to manage multiple projects.
 *
 * ★ Insight ─────────────────────────────────────
 * - Projects are stored in LocalStorage for persistence
 * - Each project is identified by its absolute path
 * - The selected project is stored separately for quick access
 * - Projects can be added, removed, and renamed
 * ─────────────────────────────────────────────────
 */
export function useProjects() {
  // Load projects list
  const {
    data: projects,
    isLoading: isLoadingProjects,
    revalidate: revalidateProjects,
  } = useCachedPromise(async () => {
    const stored = await LocalStorage.getItem<string>(PROJECTS_KEY);
    if (!stored) {
      return [];
    }
    try {
      return JSON.parse(stored) as Project[];
    } catch {
      return [];
    }
  }, []);

  // Load selected project ID
  const {
    data: selectedProjectId,
    isLoading: isLoadingSelected,
    revalidate: revalidateSelected,
  } = useCachedPromise(async () => {
    return await LocalStorage.getItem<string>(SELECTED_PROJECT_KEY);
  }, []);

  // Get the currently selected project
  const selectedProject =
    projects?.find((p) => p.id === selectedProjectId) || projects?.[0] || null;

  const addProject = useCallback(
    async (path: string, name?: string) => {
      const current = projects || [];

      // Check if already exists
      if (current.some((p) => p.path === path)) {
        return; // Already exists
      }

      const newProject: Project = {
        id: path,
        name: name || basename(path),
        path,
        addedAt: Date.now(),
      };

      const updated = [...current, newProject];
      await LocalStorage.setItem(PROJECTS_KEY, JSON.stringify(updated));

      // If this is the first project, select it
      if (current.length === 0) {
        await LocalStorage.setItem(SELECTED_PROJECT_KEY, newProject.id);
        revalidateSelected();
      }

      revalidateProjects();
    },
    [projects, revalidateProjects, revalidateSelected],
  );

  const removeProject = useCallback(
    async (projectId: string) => {
      const current = projects || [];
      const updated = current.filter((p) => p.id !== projectId);
      await LocalStorage.setItem(PROJECTS_KEY, JSON.stringify(updated));

      // If removing the selected project, select the first remaining one
      if (selectedProjectId === projectId && updated.length > 0) {
        await LocalStorage.setItem(SELECTED_PROJECT_KEY, updated[0].id);
        revalidateSelected();
      } else if (updated.length === 0) {
        await LocalStorage.removeItem(SELECTED_PROJECT_KEY);
        revalidateSelected();
      }

      revalidateProjects();
    },
    [projects, selectedProjectId, revalidateProjects, revalidateSelected],
  );

  const selectProject = useCallback(
    async (projectId: string) => {
      await LocalStorage.setItem(SELECTED_PROJECT_KEY, projectId);
      revalidateSelected();
    },
    [revalidateSelected],
  );

  const renameProject = useCallback(
    async (projectId: string, newName: string) => {
      const current = projects || [];
      const updated = current.map((p) =>
        p.id === projectId ? { ...p, name: newName } : p,
      );
      await LocalStorage.setItem(PROJECTS_KEY, JSON.stringify(updated));
      revalidateProjects();
    },
    [projects, revalidateProjects],
  );

  return {
    projects: projects || [],
    selectedProject,
    isLoading: isLoadingProjects || isLoadingSelected,
    addProject,
    removeProject,
    selectProject,
    renameProject,
  };
}
