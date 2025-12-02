import {
  List,
  ActionPanel,
  Action,
  Icon,
  getPreferenceValues,
  Clipboard,
  showToast,
  Toast,
  showHUD,
  Color,
  LaunchType,
  launchCommand,
} from "@raycast/api";
import { useState, useMemo, useCallback } from "react";
import { useWorkspaces } from "./hooks/useWorkspaces";
import { useRecentScripts } from "./hooks/useRecentScripts";
import { useProjects, Project } from "./hooks/useProjects";
import {
  buildWorkspaceCommand,
  buildRootCommand,
} from "./lib/package-managers";
import { runInTerminal, getFullCommand } from "./lib/terminal";
import type { Script, PackageManager, TerminalApp } from "./lib/types";

interface Preferences {
  terminalApp: TerminalApp;
}

/**
 * Get icon for package manager.
 */
function getPackageManagerIcon(pm: PackageManager): Icon {
  switch (pm) {
    case "pnpm":
      return Icon.Box;
    case "npm":
      return Icon.Box;
    case "yarn":
      return Icon.Box;
    case "bun":
      return Icon.Bolt;
  }
}

/**
 * Get color for category.
 */
function getCategoryColor(category: string): Color {
  switch (category) {
    case "apps":
      return Color.Blue;
    case "packages":
      return Color.Purple;
    case "workers":
      return Color.Orange;
    case "root":
      return Color.SecondaryText;
    default:
      return Color.PrimaryText;
  }
}

/**
 * Build the execution command for a script.
 */
function getScriptCommand(
  script: Script,
  packageManager: PackageManager,
): string {
  if (script.category === "root") {
    return buildRootCommand(packageManager, script.name);
  }
  return buildWorkspaceCommand(
    packageManager,
    script.workspaceName,
    script.name,
  );
}

/**
 * Extract searchable keywords from a script name.
 */
function getScriptKeywords(script: Script): string[] {
  const keywords: string[] = [];

  const scriptTokens = script.name.split(/[:\-_]+/).filter(Boolean);
  keywords.push(...scriptTokens);

  const workspaceTokens = script.workspaceName
    .split(/[@/:\-_]+/)
    .filter(Boolean);
  keywords.push(...workspaceTokens);

  const displayTokens = script.workspaceDisplayName
    .split(/[:\-_]+/)
    .filter(Boolean);
  keywords.push(...displayTokens);

  keywords.push(script.category);
  keywords.push(script.name);
  keywords.push(script.workspaceName);
  keywords.push(script.workspaceDisplayName);

  const commandTokens = script.command.split(/\s+/).filter((t) => t.length > 2);
  keywords.push(...commandTokens);

  return [...new Set(keywords)];
}

/**
 * Format a relative time string from a timestamp.
 */
function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

export default function Command() {
  const { terminalApp } = getPreferenceValues<Preferences>();
  const [forceRefresh, setForceRefresh] = useState(false);

  // Multi-project support
  const { projects, selectedProject, removeProject, selectProject } =
    useProjects();

  // Use selected project path
  const currentProjectPath = selectedProject?.path || null;

  const { workspaces, scripts, packageManager, isLoading, revalidate } =
    useWorkspaces(currentProjectPath, forceRefresh);
  const { recentScripts, addRecentScript, clearRecentScripts } =
    useRecentScripts(currentProjectPath);

  // Resolve recent scripts to full Script objects
  const resolvedRecentScripts = useMemo(() => {
    return recentScripts
      .map((recent) => {
        const found = scripts.find(
          (s) =>
            s.workspacePath === recent.workspacePath &&
            s.name === recent.scriptName,
        );
        return found ? { script: found, lastUsed: recent.lastUsed } : null;
      })
      .filter(
        (item): item is { script: Script; lastUsed: number } => item !== null,
      );
  }, [recentScripts, scripts]);

  // Group scripts by category
  const groupedScripts = useMemo(() => {
    const groups = new Map<string, Script[]>();

    for (const script of scripts) {
      const existing = groups.get(script.category) || [];
      existing.push(script);
      groups.set(script.category, existing);
    }

    const sortOrder = ["root", "apps", "packages", "workers"];
    const sortedEntries = Array.from(groups.entries()).sort(([a], [b]) => {
      const aIndex = sortOrder.indexOf(a);
      const bIndex = sortOrder.indexOf(b);
      if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });

    return sortedEntries;
  }, [scripts]);

  const handleRunInTerminal = useCallback(
    async (script: Script) => {
      if (!currentProjectPath) return;

      const command = getScriptCommand(script, packageManager);
      await runInTerminal(command, currentProjectPath, terminalApp);

      await addRecentScript({
        id: `${script.workspacePath}:${script.name}`,
        scriptName: script.name,
        workspacePath: script.workspacePath,
        workspaceDisplayName: script.workspaceDisplayName,
        category: script.category,
      });

      await showHUD(`Running ${script.workspaceDisplayName}:${script.name}`);
    },
    [packageManager, currentProjectPath, terminalApp, addRecentScript],
  );

  const handleCopyCommand = async (script: Script) => {
    if (!currentProjectPath) return;

    const command = getScriptCommand(script, packageManager);
    const fullCommand = getFullCommand(command, currentProjectPath);
    await Clipboard.copy(fullCommand);
    await showToast({
      style: Toast.Style.Success,
      title: "Command copied",
      message: fullCommand,
    });
  };

  const handleRefresh = async () => {
    setForceRefresh(true);
    revalidate();
    setTimeout(() => setForceRefresh(false), 100);
  };

  const handleProjectChange = async (projectId: string) => {
    if (projectId === "__add_project__") {
      // Launch the Add Project command
      await launchCommand({
        name: "add-project",
        type: LaunchType.UserInitiated,
      });
      return;
    }
    if (projectId === "__remove_project__") {
      // Remove currently selected project
      if (selectedProject) {
        await handleRemoveProject(selectedProject);
      }
      return;
    }
    await selectProject(projectId);
  };

  const handleRemoveProject = async (project: Project) => {
    await removeProject(project.id);
    await showToast({
      style: Toast.Style.Success,
      title: "Project removed",
      message: project.name,
    });
  };

  const handleAddProject = async () => {
    await launchCommand({
      name: "add-project",
      type: LaunchType.UserInitiated,
    });
  };

  // No project configured yet
  if (!currentProjectPath && projects.length === 0) {
    return (
      <List>
        <List.EmptyView
          icon={Icon.Folder}
          title="No Project Configured"
          description="Add a monorepo project to get started."
          actions={
            <ActionPanel>
              <Action
                title="Add Project"
                icon={Icon.Plus}
                onAction={handleAddProject}
              />
            </ActionPanel>
          }
        />
      </List>
    );
  }

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Search scripts... (e.g., web dev, build)"
      searchBarAccessory={
        <List.Dropdown
          tooltip="Select Project"
          storeValue={false}
          value={selectedProject?.id || ""}
          onChange={handleProjectChange}
        >
          <List.Dropdown.Section title="Projects">
            {projects.map((project) => (
              <List.Dropdown.Item
                key={project.id}
                title={project.name}
                value={project.id}
                icon={Icon.Folder}
              />
            ))}
          </List.Dropdown.Section>
          <List.Dropdown.Section title="Actions">
            <List.Dropdown.Item
              title="Add Project..."
              value="__add_project__"
              icon={Icon.Plus}
            />
            {selectedProject && (
              <List.Dropdown.Item
                title={`Remove "${selectedProject.name}"`}
                value="__remove_project__"
                icon={Icon.Trash}
              />
            )}
          </List.Dropdown.Section>
        </List.Dropdown>
      }
    >
      {workspaces.length === 0 && !isLoading ? (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title="No workspaces found"
          description="Make sure the project root is set correctly and contains a monorepo configuration."
          actions={
            <ActionPanel>
              <Action
                title="Refresh Workspaces"
                icon={Icon.ArrowClockwise}
                onAction={handleRefresh}
              />
              <Action
                title="Add Another Project"
                icon={Icon.Plus}
                onAction={handleAddProject}
              />
            </ActionPanel>
          }
        />
      ) : (
        <>
          {/* Recent Scripts Section */}
          {resolvedRecentScripts.length > 0 && (
            <List.Section
              title="Recent"
              subtitle={`${resolvedRecentScripts.length} scripts`}
            >
              {resolvedRecentScripts.map(({ script, lastUsed }) => {
                const command = getScriptCommand(script, packageManager);
                const scriptId = `recent:${script.workspacePath}:${script.name}`;

                return (
                  <List.Item
                    key={scriptId}
                    id={scriptId}
                    title={`${script.workspaceDisplayName}: ${script.name}`}
                    subtitle={command}
                    icon={{ source: Icon.Clock, tintColor: Color.Yellow }}
                    keywords={[...getScriptKeywords(script), "recent"]}
                    accessories={[
                      {
                        text: formatRelativeTime(lastUsed),
                        tooltip: "Last used",
                      },
                      {
                        tag: {
                          value: script.category,
                          color: getCategoryColor(script.category),
                        },
                      },
                    ]}
                    actions={
                      <ActionPanel>
                        <ActionPanel.Section>
                          <Action
                            title="Run in Terminal"
                            icon={Icon.Terminal}
                            onAction={() => handleRunInTerminal(script)}
                          />
                          <Action
                            title="Copy Command"
                            icon={Icon.Clipboard}
                            shortcut={{ modifiers: ["cmd"], key: "c" }}
                            onAction={() => handleCopyCommand(script)}
                          />
                        </ActionPanel.Section>
                        <ActionPanel.Section>
                          <Action
                            title="Clear Recent Scripts"
                            icon={Icon.Trash}
                            style={Action.Style.Destructive}
                            shortcut={{
                              modifiers: ["cmd", "shift"],
                              key: "delete",
                            }}
                            onAction={clearRecentScripts}
                          />
                          <Action
                            title="Refresh Workspaces"
                            icon={Icon.ArrowClockwise}
                            shortcut={{ modifiers: ["cmd"], key: "r" }}
                            onAction={handleRefresh}
                          />
                        </ActionPanel.Section>
                        {selectedProject && (
                          <ActionPanel.Section title="Project">
                            <Action
                              title="Add Project"
                              icon={Icon.Plus}
                              shortcut={{
                                modifiers: ["cmd", "shift"],
                                key: "n",
                              }}
                              onAction={handleAddProject}
                            />
                            <Action
                              title={`Remove "${selectedProject.name}"`}
                              icon={Icon.Trash}
                              style={Action.Style.Destructive}
                              onAction={() =>
                                handleRemoveProject(selectedProject)
                              }
                            />
                          </ActionPanel.Section>
                        )}
                      </ActionPanel>
                    }
                  />
                );
              })}
            </List.Section>
          )}

          {/* All Scripts by Category */}
          {groupedScripts.map(([category, categoryScripts]) => (
            <List.Section
              key={category}
              title={category.charAt(0).toUpperCase() + category.slice(1)}
              subtitle={`${categoryScripts.length} scripts`}
            >
              {categoryScripts.map((script) => {
                const command = getScriptCommand(script, packageManager);
                const scriptId = `${script.workspacePath}:${script.name}`;

                return (
                  <List.Item
                    key={scriptId}
                    id={scriptId}
                    title={`${script.workspaceDisplayName}: ${script.name}`}
                    subtitle={command}
                    icon={{
                      source: Icon.Terminal,
                      tintColor: getCategoryColor(script.category),
                    }}
                    keywords={getScriptKeywords(script)}
                    accessories={[
                      {
                        tag: {
                          value: script.category,
                          color: getCategoryColor(script.category),
                        },
                      },
                    ]}
                    actions={
                      <ActionPanel>
                        <ActionPanel.Section>
                          <Action
                            title="Run in Terminal"
                            icon={Icon.Terminal}
                            onAction={() => handleRunInTerminal(script)}
                          />
                          <Action
                            title="Copy Command"
                            icon={Icon.Clipboard}
                            shortcut={{ modifiers: ["cmd"], key: "c" }}
                            onAction={() => handleCopyCommand(script)}
                          />
                        </ActionPanel.Section>
                        <ActionPanel.Section>
                          <Action
                            title="Refresh Workspaces"
                            icon={Icon.ArrowClockwise}
                            shortcut={{ modifiers: ["cmd"], key: "r" }}
                            onAction={handleRefresh}
                          />
                        </ActionPanel.Section>
                        {selectedProject && (
                          <ActionPanel.Section title="Project">
                            <Action
                              title="Add Project"
                              icon={Icon.Plus}
                              shortcut={{
                                modifiers: ["cmd", "shift"],
                                key: "n",
                              }}
                              onAction={handleAddProject}
                            />
                            <Action
                              title={`Remove "${selectedProject.name}"`}
                              icon={Icon.Trash}
                              style={Action.Style.Destructive}
                              onAction={() =>
                                handleRemoveProject(selectedProject)
                              }
                            />
                          </ActionPanel.Section>
                        )}
                      </ActionPanel>
                    }
                  />
                );
              })}
            </List.Section>
          ))}
        </>
      )}
    </List>
  );
}
