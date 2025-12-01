/**
 * Supported package managers
 */
export type PackageManager = "pnpm" | "npm" | "yarn" | "bun";

/**
 * Configuration for each package manager
 */
export interface PackageManagerConfig {
  name: PackageManager;
  /** Possible lockfile names to detect this manager */
  lockfiles: string[];
  /** Where workspace config is stored */
  workspaceConfigSource: "pnpm-workspace.yaml" | "package.json";
  /** Command to run scripts (e.g., "pnpm run", "yarn") */
  runCommand: string;
  /** Flag for filtering to specific workspace */
  filterFlag: string | null;
  /** Alternative workspace syntax (for yarn/npm) */
  workspaceCommand?: (workspaceName: string, scriptName: string) => string;
}

/**
 * Detected environment info
 */
export interface DetectedEnvironment {
  packageManager: PackageManager;
  detectedFrom: "lockfile" | "preference" | "fallback";
  workspaceType: "monorepo" | "single-package";
}

/**
 * A workspace/package in the monorepo
 */
export interface Workspace {
  /** Package name from package.json (e.g., "@apps/web") */
  name: string;
  /** Display name for UI (e.g., "web") */
  displayName: string;
  /** Relative path from project root (e.g., "apps/web") */
  path: string;
  /** Full absolute path */
  absolutePath: string;
  /** Available scripts */
  scripts: Script[];
  /** Category inferred from path (e.g., "apps", "packages", "root") */
  category: string;
}

/**
 * A script from package.json
 */
export interface Script {
  /** Script name (e.g., "dev", "build") */
  name: string;
  /** Raw command from package.json */
  command: string;
  /** Parent workspace name */
  workspaceName: string;
  /** Parent workspace relative path */
  workspacePath: string;
  /** Parent workspace display name */
  workspaceDisplayName: string;
  /** Category of the workspace */
  category: string;
}

/**
 * Cached workspace data
 */
export interface CachedData {
  projectRoot: string;
  packageManager: PackageManager;
  workspaces: Workspace[];
  lastUpdated: number;
  /** Map of relative path -> package.json mtime for cache invalidation */
  checksums: Record<string, number>;
}

/**
 * Terminal app options
 */
export type TerminalApp = "ghostty" | "iterm" | "terminal" | "warp";
