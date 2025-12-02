import { LocalStorage } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useCallback } from "react";

const MAX_RECENT_SCRIPTS = 10;

/**
 * Generate a recent scripts key scoped to a specific project.
 */
function getRecentScriptsKey(projectPath: string): string {
  const sanitized = projectPath.replace(/[^a-zA-Z0-9]/g, "_");
  return `recent-scripts-${sanitized}`;
}

/**
 * A recent script entry stored in LocalStorage.
 */
export interface RecentScript {
  /** Unique identifier: workspacePath:scriptName */
  id: string;
  /** Script name */
  scriptName: string;
  /** Workspace path */
  workspacePath: string;
  /** Workspace display name */
  workspaceDisplayName: string;
  /** Category */
  category: string;
  /** Timestamp of last use */
  lastUsed: number;
}

/**
 * Hook to manage recent scripts history, scoped per project.
 *
 * ★ Insight ─────────────────────────────────────
 * - Uses LocalStorage for persistence across sessions
 * - Each project has its own recent scripts list
 * - Keeps only the last 10 scripts to avoid clutter
 * - Most recently used scripts appear first
 * - Automatically deduplicates (running same script updates timestamp)
 * ─────────────────────────────────────────────────
 */
export function useRecentScripts(projectPath: string | null) {
  const {
    data: recentScripts,
    isLoading,
    revalidate,
  } = useCachedPromise(
    async (path: string | null) => {
      if (!path) return [];
      const key = getRecentScriptsKey(path);
      const stored = await LocalStorage.getItem<string>(key);
      if (!stored) {
        return [];
      }
      try {
        return JSON.parse(stored) as RecentScript[];
      } catch {
        return [];
      }
    },
    [projectPath],
  );

  const addRecentScript = useCallback(
    async (script: Omit<RecentScript, "lastUsed">) => {
      if (!projectPath) return;

      const current = recentScripts || [];

      // Remove existing entry if present (to move it to top)
      const filtered = current.filter((s) => s.id !== script.id);

      // Add new entry at the beginning
      const updated: RecentScript[] = [
        { ...script, lastUsed: Date.now() },
        ...filtered,
      ].slice(0, MAX_RECENT_SCRIPTS);

      const key = getRecentScriptsKey(projectPath);
      await LocalStorage.setItem(key, JSON.stringify(updated));
      revalidate();
    },
    [projectPath, recentScripts, revalidate],
  );

  const clearRecentScripts = useCallback(async () => {
    if (!projectPath) return;
    const key = getRecentScriptsKey(projectPath);
    await LocalStorage.removeItem(key);
    revalidate();
  }, [projectPath, revalidate]);

  return {
    recentScripts: recentScripts || [],
    isLoading,
    addRecentScript,
    clearRecentScripts,
  };
}
