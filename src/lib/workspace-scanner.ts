import { readFileSync, existsSync, statSync } from "fs";
import { join, basename, dirname, relative } from "path";
import fg from "fast-glob";
import { parse as parseYaml } from "yaml";
import type { PackageManager, Workspace, Script, CachedData } from "./types";
import { PACKAGE_MANAGER_CONFIGS } from "./package-managers";

interface PackageJson {
  name?: string;
  scripts?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
}

interface PnpmWorkspaceYaml {
  packages?: string[];
}

/**
 * Get workspace glob patterns based on package manager.
 *
 * ★ Insight ─────────────────────────────────────
 * - pnpm: reads from pnpm-workspace.yaml
 * - npm/yarn/bun: reads from package.json "workspaces" field
 * - The "workspaces" field can be an array or object with "packages" key
 * ─────────────────────────────────────────────────
 */
function getWorkspacePatterns(
  projectRoot: string,
  manager: PackageManager,
): string[] {
  const config = PACKAGE_MANAGER_CONFIGS[manager];

  if (config.workspaceConfigSource === "pnpm-workspace.yaml") {
    const yamlPath = join(projectRoot, "pnpm-workspace.yaml");
    if (!existsSync(yamlPath)) {
      return [];
    }
    const content = readFileSync(yamlPath, "utf-8");
    const parsed = parseYaml(content) as PnpmWorkspaceYaml;
    return parsed.packages || [];
  }

  // npm, yarn, bun: read from package.json
  const pkgJsonPath = join(projectRoot, "package.json");
  if (!existsSync(pkgJsonPath)) {
    return [];
  }

  const content = readFileSync(pkgJsonPath, "utf-8");
  const pkgJson = JSON.parse(content) as PackageJson;

  if (!pkgJson.workspaces) {
    return [];
  }

  // Handle both array and object formats
  if (Array.isArray(pkgJson.workspaces)) {
    return pkgJson.workspaces;
  }

  return pkgJson.workspaces.packages || [];
}

/**
 * Parse a package.json and extract workspace info.
 */
function parsePackageJson(
  packageJsonPath: string,
  projectRoot: string,
): {
  name: string;
  scripts: Record<string, string>;
  relativePath: string;
} | null {
  if (!existsSync(packageJsonPath)) {
    return null;
  }

  try {
    const content = readFileSync(packageJsonPath, "utf-8");
    const pkgJson = JSON.parse(content) as PackageJson;

    const workspaceDir = dirname(packageJsonPath);
    const relativePath = relative(projectRoot, workspaceDir) || ".";

    return {
      name: pkgJson.name || basename(workspaceDir),
      scripts: pkgJson.scripts || {},
      relativePath,
    };
  } catch {
    return null;
  }
}

/**
 * Infer category from workspace path.
 * e.g., "apps/web" -> "apps", "packages/ui" -> "packages"
 */
function inferCategory(relativePath: string): string {
  if (relativePath === ".") {
    return "root";
  }

  const firstSegment = relativePath.split("/")[0];
  return firstSegment;
}

/**
 * Create a display-friendly name from package name.
 * e.g., "@apps/web" -> "web", "@timeblock/drizzle" -> "drizzle"
 */
function getDisplayName(packageName: string, relativePath: string): string {
  // If scoped package, get the part after /
  if (packageName.startsWith("@") && packageName.includes("/")) {
    return packageName.split("/")[1];
  }

  // Fallback to directory name
  return basename(relativePath) || packageName;
}

/**
 * Scan the monorepo and return all workspaces with their scripts.
 */
export async function scanWorkspaces(
  projectRoot: string,
  manager: PackageManager,
  includeRoot: boolean,
): Promise<Workspace[]> {
  const workspaces: Workspace[] = [];
  const patterns = getWorkspacePatterns(projectRoot, manager);

  // Determine if this is a monorepo
  const isMonorepo = patterns.length > 0;

  if (isMonorepo) {
    // Convert workspace patterns to glob patterns for package.json files
    // e.g., "apps/*" -> "apps/*/package.json", "packages/**" -> "packages/**/package.json"
    const packageJsonPatterns = patterns
      .filter((p) => !p.startsWith("!")) // Handle negation separately
      .map((p) => {
        // If pattern ends with /* or /**, append /package.json
        // If pattern doesn't end with glob, add /package.json directly
        if (p.endsWith("/*") || p.endsWith("/**")) {
          return `${p}/package.json`;
        }
        // For exact paths like "apps/web/functions", add /package.json
        return `${p}/package.json`;
      });

    const ignorePatterns = patterns
      .filter((p) => p.startsWith("!"))
      .map((p) => p.slice(1)); // Remove the !

    // Find all package.json files matching the patterns
    const packageJsonPaths = await fg(packageJsonPatterns, {
      cwd: projectRoot,
      absolute: true,
      ignore: [...ignorePatterns, "**/node_modules/**"],
    });

    for (const pkgJsonPath of packageJsonPaths) {
      const parsed = parsePackageJson(pkgJsonPath, projectRoot);
      if (!parsed) continue;

      const category = inferCategory(parsed.relativePath);
      const displayName = getDisplayName(parsed.name, parsed.relativePath);

      const scripts: Script[] = Object.entries(parsed.scripts).map(
        ([name, command]) => ({
          name,
          command,
          workspaceName: parsed.name,
          workspacePath: parsed.relativePath,
          workspaceDisplayName: displayName,
          category,
        }),
      );

      if (scripts.length > 0) {
        workspaces.push({
          name: parsed.name,
          displayName,
          path: parsed.relativePath,
          absolutePath: dirname(pkgJsonPath),
          scripts,
          category,
        });
      }
    }
  }

  // Include root package.json scripts if requested
  if (includeRoot) {
    const rootParsed = parsePackageJson(
      join(projectRoot, "package.json"),
      projectRoot,
    );
    if (rootParsed && Object.keys(rootParsed.scripts).length > 0) {
      const scripts: Script[] = Object.entries(rootParsed.scripts).map(
        ([name, command]) => ({
          name,
          command,
          workspaceName: rootParsed.name,
          workspacePath: ".",
          workspaceDisplayName: "(root)",
          category: "root",
        }),
      );

      workspaces.push({
        name: rootParsed.name,
        displayName: "(root)",
        path: ".",
        absolutePath: projectRoot,
        scripts,
        category: "root",
      });
    }
  }

  // Sort workspaces: root last, then by category and name
  return workspaces.sort((a, b) => {
    if (a.category === "root") return 1;
    if (b.category === "root") return -1;
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Get checksums (mtimes) for all package.json files for cache invalidation.
 */
export async function getPackageJsonChecksums(
  projectRoot: string,
  workspaces: Workspace[],
): Promise<Record<string, number>> {
  const checksums: Record<string, number> = {};

  for (const workspace of workspaces) {
    const pkgJsonPath = join(workspace.absolutePath, "package.json");
    if (existsSync(pkgJsonPath)) {
      const stat = statSync(pkgJsonPath);
      checksums[workspace.path] = stat.mtimeMs;
    }
  }

  // Also include workspace config files
  const pnpmWorkspacePath = join(projectRoot, "pnpm-workspace.yaml");
  if (existsSync(pnpmWorkspacePath)) {
    checksums["pnpm-workspace.yaml"] = statSync(pnpmWorkspacePath).mtimeMs;
  }

  const rootPkgJsonPath = join(projectRoot, "package.json");
  if (existsSync(rootPkgJsonPath)) {
    checksums["package.json"] = statSync(rootPkgJsonPath).mtimeMs;
  }

  return checksums;
}

/**
 * Check if cache is still valid by comparing checksums.
 */
export function isCacheValid(
  cache: CachedData,
  projectRoot: string,
  manager: PackageManager,
): boolean {
  // Check if project root or manager changed
  if (cache.projectRoot !== projectRoot || cache.packageManager !== manager) {
    return false;
  }

  // Check a few key files for changes (quick check)
  const rootPkgJsonPath = join(projectRoot, "package.json");
  if (existsSync(rootPkgJsonPath)) {
    const currentMtime = statSync(rootPkgJsonPath).mtimeMs;
    if (cache.checksums["package.json"] !== currentMtime) {
      return false;
    }
  }

  const pnpmWorkspacePath = join(projectRoot, "pnpm-workspace.yaml");
  if (existsSync(pnpmWorkspacePath)) {
    const currentMtime = statSync(pnpmWorkspacePath).mtimeMs;
    if (cache.checksums["pnpm-workspace.yaml"] !== currentMtime) {
      return false;
    }
  }

  // Cache is valid (full validation would be too slow)
  return true;
}
