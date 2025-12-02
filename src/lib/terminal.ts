import { runAppleScript } from "@raycast/utils";
import type { TerminalApp } from "./types";

/**
 * Escape a string for use inside AppleScript double-quoted strings.
 *
 * ★ Insight ─────────────────────────────────────
 * - AppleScript uses backslash escaping inside double quotes
 * - Backslashes themselves must be escaped first
 * - Then double quotes are escaped as \"
 * ─────────────────────────────────────────────────
 */
function escapeForAppleScript(str: string): string {
  return str
    .replace(/\\/g, "\\\\") // Escape backslashes first
    .replace(/"/g, '\\"'); // Then escape double quotes
}

/**
 * Run a command in the specified terminal app.
 */
export async function runInTerminal(
  command: string,
  projectRoot: string,
  terminalApp: TerminalApp,
): Promise<void> {
  // Build full command with cd, then escape for AppleScript
  const fullCommand = `cd "${projectRoot}" && ${command}`;
  const escapedCommand = escapeForAppleScript(fullCommand);

  switch (terminalApp) {
    case "ghostty":
      await runGhosttyCommand(escapedCommand);
      break;
    case "iterm":
      await runITermCommand(escapedCommand);
      break;
    case "terminal":
      await runTerminalCommand(escapedCommand);
      break;
    case "warp":
      await runWarpCommand(escapedCommand);
      break;
  }
}

/**
 * Run command in Ghostty.
 * Opens a new tab and executes the command.
 *
 * ★ Insight ─────────────────────────────────────
 * - Ghostty is a modern GPU-accelerated terminal
 * - It supports AppleScript via System Events
 * - Uses Cmd+T for new tab, then types the command
 * ─────────────────────────────────────────────────
 */
async function runGhosttyCommand(command: string): Promise<void> {
  const script = `
    tell application "Ghostty"
      activate
    end tell

    delay 0.2

    tell application "System Events"
      tell process "Ghostty"
        keystroke "t" using command down
        delay 0.2
        keystroke "${command}"
        keystroke return
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Run command in iTerm2.
 * Creates a new tab if iTerm is open, otherwise opens a new window.
 */
async function runITermCommand(command: string): Promise<void> {
  const script = `
    tell application "iTerm"
      activate
      if (count of windows) = 0 then
        create window with default profile
      end if
      tell current window
        create tab with default profile
        tell current session
          write text "${command}"
        end tell
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Run command in Terminal.app.
 */
async function runTerminalCommand(command: string): Promise<void> {
  const script = `
    tell application "Terminal"
      activate
      if (count of windows) = 0 then
        do script "${command}"
      else
        tell application "System Events" to keystroke "t" using command down
        delay 0.2
        do script "${command}" in front window
      end if
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Run command in Warp.
 */
async function runWarpCommand(command: string): Promise<void> {
  const script = `
    tell application "Warp"
      activate
      delay 0.3
    end tell

    tell application "System Events"
      tell process "Warp"
        keystroke "t" using command down
        delay 0.2
        keystroke "${command}"
        keystroke return
      end tell
    end tell
  `;

  await runAppleScript(script);
}

/**
 * Copy command to clipboard with project root cd prefix.
 */
export function getFullCommand(command: string, projectRoot: string): string {
  return `cd "${projectRoot}" && ${command}`;
}
