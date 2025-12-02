import { existsSync } from "fs";
import { join } from "path";
import type {
  PackageManager,
  PackageManagerConfig,
  DetectedEnvironment,
} from "./types";

/**
 * Configuration for each supported package manager.
 *
 * ★ Insight ─────────────────────────────────────
 * - pnpm uses a separate pnpm-workspace.yaml file for workspace config
 * - npm, yarn, and bun all use the "workspaces" field in package.json
 * - The filter/workspace syntax differs: pnpm uses --filter, npm uses --workspace, yarn uses `workspace` subcommand
 * ─────────────────────────────────────────────────
 */
export const PACKAGE_MANAGER_CONFIGS: Record<
  PackageManager,
  PackageManagerConfig
> = {
  pnpm: {
    name: "pnpm",
    lockfiles: ["pnpm-lock.yaml"],
    workspaceConfigSource: "pnpm-workspace.yaml",
    runCommand: "pnpm",
    filterFlag: "--filter",
  },
  yarn: {
    name: "yarn",
    lockfiles: ["yarn.lock"],
    workspaceConfigSource: "package.json",
    runCommand: "yarn",
    filterFlag: null, // yarn uses "yarn workspace <name> <script>" syntax
    workspaceCommand: (workspaceName, scriptName) =>
      `yarn workspace ${workspaceName} ${scriptName}`,
  },
  npm: {
    name: "npm",
    lockfiles: ["package-lock.json"],
    workspaceConfigSource: "package.json",
    runCommand: "npm",
    filterFlag: "--workspace", // npm uses --workspace=<name>
  },
  bun: {
    name: "bun",
    lockfiles: ["bun.lockb", "bun.lock"],
    workspaceConfigSource: "package.json",
    runCommand: "bun",
    filterFlag: "--filter",
  },
};

/**
 * Detection priority: bun > pnpm > yarn > npm
 * Rationale: bun is fastest, pnpm is most common for serious monorepos
 */
const DETECTION_ORDER: PackageManager[] = ["bun", "pnpm", "yarn", "npm"];

/**
 * Detect the package manager from lockfiles in the project root.
 */
export function detectPackageManager(
  projectRoot: string,
  preferredManager: PackageManager | "auto",
): DetectedEnvironment {
  // If user explicitly set a package manager, use it
  if (preferredManager !== "auto") {
    return {
      packageManager: preferredManager,
      detectedFrom: "preference",
      workspaceType: "single-package", // Will be determined later by scanner
    };
  }

  // Auto-detect from lockfiles
  for (const manager of DETECTION_ORDER) {
    const config = PACKAGE_MANAGER_CONFIGS[manager];
    for (const lockfile of config.lockfiles) {
      if (existsSync(join(projectRoot, lockfile))) {
        return {
          packageManager: manager,
          detectedFrom: "lockfile",
          workspaceType: "single-package", // Will be determined later
        };
      }
    }
  }

  // Fallback to pnpm if nothing detected
  return {
    packageManager: "pnpm",
    detectedFrom: "fallback",
    workspaceType: "single-package",
  };
}

/**
 * Build the command to run a script in a specific workspace.
 */
export function buildWorkspaceCommand(
  manager: PackageManager,
  workspaceName: string,
  scriptName: string,
): string {
  const config = PACKAGE_MANAGER_CONFIGS[manager];

  // Yarn has special syntax
  if (config.workspaceCommand) {
    return config.workspaceCommand(workspaceName, scriptName);
  }

  // npm uses --workspace=<name> after the script name
  if (manager === "npm") {
    return `npm run ${scriptName} --workspace=${workspaceName}`;
  }

  // pnpm and bun use --filter before the command
  return `${config.runCommand} --filter "${workspaceName}" run ${scriptName}`;
}

/**
 * Build the command to run a script at the root level.
 */
export function buildRootCommand(
  manager: PackageManager,
  scriptName: string,
): string {
  const config = PACKAGE_MANAGER_CONFIGS[manager];

  // yarn doesn't need "run" keyword
  if (manager === "yarn") {
    return `yarn ${scriptName}`;
  }

  return `${config.runCommand} run ${scriptName}`;
}
