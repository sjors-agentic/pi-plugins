// Dead-code and unused-dependency gate: `npx knip@6.57.0` (the version ci-workflows pins).
// The entry points are the ones the repository's own tooling runs: the pi bundles that scripts/build.ts
// builds from each plugin's `agent-plugins.piEntries` and `piScripts`, the scripts, and the tests.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

const pluginsRoot = "plugins"

function bundleEntries(plugin: string): string[] {
  const manifest = JSON.parse(readFileSync(path.join(pluginsRoot, plugin, "package.json"), "utf8")) as {
    "agent-plugins"?: { piEntries?: Record<string, string>; piScripts?: Record<string, string> }
  }
  const own = manifest["agent-plugins"] ?? {}
  const names = [...Object.values(own.piEntries ?? {}), ...Object.values(own.piScripts ?? {})]
  return names.flatMap((name) => [".ts", ".tsx"].map((ext) => path.join("pi-src", `${name}${ext}`)).filter((file) => existsSync(path.join(pluginsRoot, plugin, file))))
}

const sourceDirs = (plugin: string) => ["pi-src", "shared"].filter((dir) => existsSync(path.join(pluginsRoot, plugin, dir)))

// Plugins that are only skills and agents (no TypeScript) have nothing for knip to analyse.
const allPlugins = readdirSync(pluginsRoot, { withFileTypes: true })
  .filter((dirent) => dirent.isDirectory() && existsSync(path.join(pluginsRoot, dirent.name, "package.json")))
  .map((dirent) => dirent.name)
const plugins = allPlugins.filter((plugin) => sourceDirs(plugin).length > 0)

export default {
  ignoreWorkspaces: allPlugins.filter((plugin) => !plugins.includes(plugin)).map((plugin) => `plugins/${plugin}`),
  // External programs the code shells out to; they are not packages.
  ignoreBinaries: ["bd", "wt", "setsid"],
  workspaces: {
    ".": {
      // The commands (package.json scripts, Taskfile, ci.yml, the re-vendor step), the tests; knip finds the test preload in bunfig.toml. Helpers
      // under scripts/ are not entries, so an export that only a command's own file uses shows up.
      entry: ["scripts/{build,check-*,select-tests,vendor-impeccable}.ts", "scripts/**/*.test.ts", "tests/*.ts"],
      project: ["scripts/**/*.ts", "tests/**/*.ts"],
      // The commands' own exports count too: a command's helper that no other file imports is dead.
      includeEntryExports: true,
    },
    lib: { entry: ["src/**/*.test.ts"], project: ["src/**/*.ts"] },
    // The generated bundles (pi/) and the skill assets (common/) lie outside `project`, so knip does not analyse them.
    ...Object.fromEntries(
      plugins.map((plugin) => [
        `plugins/${plugin}`,
        {
          entry: ["{pi-src,shared}/**/*.test.ts", ...bundleEntries(plugin)],
          project: sourceDirs(plugin).map((dir) => `${dir}/**/*.ts`),
        },
      ]),
    ),
  },
}
