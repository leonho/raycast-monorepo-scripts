import { LocalStorage } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useCallback } from "react";

const RECENT_SCRIPTS_KEY = "recent-scripts";
const MAX_RECENT_SCRIPTS = 10;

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
 * Hook to manage recent scripts history.
 *
 * ★ Insight ─────────────────────────────────────
 * - Uses LocalStorage for persistence across sessions
 * - Keeps only the last 10 scripts to avoid clutter
 * - Most recently used scripts appear first
 * - Automatically deduplicates (running same script updates timestamp)
 * ─────────────────────────────────────────────────
 */
export function useRecentScripts() {
  const {
    data: recentScripts,
    isLoading,
    revalidate,
  } = useCachedPromise(async () => {
    const stored = await LocalStorage.getItem<string>(RECENT_SCRIPTS_KEY);
    if (!stored) {
      return [];
    }
    try {
      return JSON.parse(stored) as RecentScript[];
    } catch {
      return [];
    }
  }, []);

  const addRecentScript = useCallback(
    async (script: Omit<RecentScript, "lastUsed">) => {
      const current = recentScripts || [];

      // Remove existing entry if present (to move it to top)
      const filtered = current.filter((s) => s.id !== script.id);

      // Add new entry at the beginning
      const updated: RecentScript[] = [
        { ...script, lastUsed: Date.now() },
        ...filtered,
      ].slice(0, MAX_RECENT_SCRIPTS);

      await LocalStorage.setItem(RECENT_SCRIPTS_KEY, JSON.stringify(updated));
      revalidate();
    },
    [recentScripts, revalidate]
  );

  const clearRecentScripts = useCallback(async () => {
    await LocalStorage.removeItem(RECENT_SCRIPTS_KEY);
    revalidate();
  }, [revalidate]);

  return {
    recentScripts: recentScripts || [],
    isLoading,
    addRecentScript,
    clearRecentScripts,
  };
}
