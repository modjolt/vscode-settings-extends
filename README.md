# VS Code, with settings files that extend other settings files

<!-- modjolt:generated start -->
<img src="images/modjolt-mark.png" alt="ModJolt" width="160">

**Official [ModJolt](https://github.com/modjolt/modjolt) mod.** ModJolt: you describe the feature you want in an app, Claude Code builds it, and ModJolt keeps it working when the app updates. Not endorsed by Microsoft or the VS Code project.

![VS Code with the settings-extends mod: a project's .vscode/settings.json extends ../../company-settings/settings.json, and the editor shows that file's settings: a ruler at column 80, whitespace drawn, indentation of 2 spaces](images/settings-extends.png)

`"extends"` in a settings file of [VS Code](https://github.com/microsoft/vscode) **1.151.0**, the way `tsconfig.json` and ESLint configs work: point your user settings or a project's `.vscode/settings.json` at one or more shared settings files, and keep only what is different.

```json
{
  "extends": "../../company-settings/settings.json",
  "editor.formatOnSave": true
}
```

[1,378 people asked for this](https://github.com/microsoft/vscode/issues/15909), and the request has been open since November 2016 (counted on 2026-12-19).

**Get it.** Code - OSS 1.151.0 with this mod, next to your VS Code (your settings and extensions are not touched). On Linux x64:

```bash
curl -fsSL https://github.com/modjolt/vscode-settings-extends/releases/download/v1/code-oss-settings-extends-linux-x64.tar.gz | tar xz && ./VSCode-linux-x64/code-oss
```

[All downloads](https://github.com/modjolt/vscode-settings-extends/releases/latest): Linux x64, macOS (Intel; on Apple silicon it runs through Rosetta 2) and Windows x64. It is Code - OSS, not Microsoft's build: no Microsoft branding, telemetry or extension marketplace.

**Asked for in** [vscode #15909](https://github.com/microsoft/vscode/issues/15909).

## Install

**Runs on macOS.** Its checks need a browser, so they do not run on a Mac: ModJolt adds the mod and marks it NOT CHECKED ON THIS MAC. Not tried on Linux yet.

**1.** Once, in Claude Code:

```text
/plugin install modjolt --marketplace modjolt/modjolt
```

**2.** Paste:

```text
Give me microsoft/vscode with this exact mod: https://github.com/modjolt/vscode-settings-extends/tree/a936e6905bd6761443fe55a5c2f848d8023bef79/settings-extends and nothing else. Use ModJolt from its Claude Code plugin; if ModJolt is not installed, stop and ask me to run /plugin install modjolt --marketplace modjolt/modjolt first. Use a fresh copy of the VS Code version the mod names. VS Code needs Node.js 24.22.3 and pnpm (corepack enable) on PATH before the install. After the install and before the import, run pnpm run build-fast once in that copy: it builds plain VS Code with VS Code's own command, outside ModJolt's isolation, and without it the import fails, because a first build writes files the isolation refuses. Then set the build command with modjolt config build 'mkdir -p .build/bin && corepack enable --install-directory .build/bin pnpm && PATH="$PWD/.build/bin:$PATH" node build/next/build-fast.ts'. Ask me to approve in a terminal where node -v prints v24.22.3. If the approval says the build folder could not be brought up to date, run pnpm run build-fast once more, with that Node.js, before the import. Show me what the mod changes and stop for my own approval before any third-party code runs. Then open the working app.
```

Nothing from the mod runs until you approve it in your own terminal. The link is pinned to commit `a936e6905bd6761443fe55a5c2f848d8023bef79`.

## What it does and does not do

**Where.** `"extends"` works in your user settings and in a folder's `.vscode/settings.json` (including each folder of a multi-root workspace), locally and over Remote.

**Paths.** Relative to the settings file that names them (`"../shared/settings.json"`) or absolute. One file or a list: `"extends": ["./team.json", "./mine.json"]`.

**Order.** The extended files apply first, in the order listed, and the file's own settings override them. An extended file may extend others: a chain works, and a loop (two files that extend each other) is cut where it closes instead of hanging. A `[language]` block merges setting by setting, so the shared file can set `[python]` `editor.tabSize` while the project adds `[python]` `editor.formatOnSave`. Any other setting is replaced as a whole, as in VS Code today.

**Live.** Edit an extended file and the change applies at once, like an edit to `settings.json` itself.

**Where settings are written.** The Settings editor and every "change this setting" action still write to the file you opened, never to an extended one. A missing or unreadable extended file is skipped with a warning in the log.

**Limits.** Not in the `settings` block of a `.code-workspace` file, and not for `tasks.json`, `launch.json` or keybindings. `~` is not expanded. In a workspace you have not trusted, restricted settings from an extended file are restricted as if they were in `.vscode/settings.json`. It is a change to the source, so it works in a VS Code you build yourself (Code - OSS), not in the one downloaded from Microsoft. Code - OSS does not come set up for Microsoft's extension marketplace.

**Without ModJolt.** It is an ordinary patch. With Node.js 24.22.3 and pnpm:

```bash
git clone --depth 1 -b 1.151.0 https://github.com/microsoft/vscode.git vscode-settings-extends-app
cd vscode-settings-extends-app
curl -fsSL https://raw.githubusercontent.com/modjolt/vscode-settings-extends/main/settings-extends/patch.diff | git apply
pnpm install --frozen-lockfile
pnpm run build-fast
./scripts/code.sh
```

**Until now** there were extensions that copy settings into your `settings.json`, such as [Layered Settings](https://marketplace.visualstudio.com/items?itemName=KerrickStaley.layered-settings) by kerrickstaley, and multi-root workspaces, which share settings only inside one `.code-workspace`.

**Tests.** The checks start VS Code's own server with real settings files on disk, open it in Chrome and read what the window shows. User settings: with `"extends": "./base.json"`, the window title comes from base.json, the user's own setting (status bar on) overrides base.json's (status bar off), and editing base.json changes the title while the window is open. Folder settings: `.vscode/settings.json` extends `../../shared/team.json`, outside the folder; its `files.exclude` hides a file in the Explorer; team.json extends company.json, which extends team.json back, without hanging; and `[plaintext]` blocks merge (tab size 7 from team.json over company.json's 3, tabs from the folder's own block: the status bar says `Tab Size: 7`). A guard checks that settings without `"extends"` work as before and folder settings still override user settings. VS Code's type check, its linter (oxlint) and its 167 configuration unit tests pass.

**Create.** Ask Claude to extend this mod and keep these checks. That stays on your machine until you share it.

**Share.** A mod you publish is a community mod under your name. It is not an official ModJolt mod.

## Checks and the tested code

| | Application runtime | Check record |
|---|---|---|
| macOS | Native. Installed, built and the feature tried on a Mac, 2026-12-19, with ModJolt 0.4.0-rc.6. | Its checks need a browser and do not run on a Mac when you add the mod. They passed on the maintainers' Mac when the mod was saved, 2026-12-19. Code: VS Code 1.151.0, mod tree `a936e6905bd6761443fe55a5c2f848d8023bef79`. Evidence: `settings-extends/images/settings-extends.png` in that tree. Checks: `user`, `folder` and `stock-unchanged`. |
| Linux | The app can run on Linux. | Not recorded. |

Checked with Node.js 24. Node.js 24.22.3 and pnpm. VS Code is large: about 5 GB on disk, and about 5 minutes to install and build on the Mac it was tested on. The download at the top needs neither Node.js nor ModJolt.

## Licence

Independent mod, not endorsed by Microsoft or the VS Code project; the code change follows VS Code's MIT licence ([UPSTREAM-LICENSE](settings-extends/UPSTREAM-LICENSE)); this repository's own files (checks, docs) are MIT ([LICENSE](LICENSE)).

Made with [ModJolt](https://github.com/modjolt/modjolt). Make the feature. Keep the change. Share the feature, not the fork.
<!-- modjolt:generated end -->
