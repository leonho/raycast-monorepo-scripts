/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Package Manager - Auto-detect from lockfile or specify manually */
  "packageManager": "auto" | "pnpm" | "npm" | "yarn" | "bun",
  /** Terminal App - Which terminal app to use for running scripts */
  "terminalApp": "ghostty" | "iterm" | "terminal" | "warp",
  /** Show Root Scripts - Include scripts from root package.json */
  "showRootScripts": boolean
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `run-script` command */
  export type RunScript = ExtensionPreferences & {}
  /** Preferences accessible in the `add-project` command */
  export type AddProject = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `run-script` command */
  export type RunScript = {}
  /** Arguments passed to the `add-project` command */
  export type AddProject = {}
}

