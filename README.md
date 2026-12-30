# TokenGrid CLI

Create a calendar of Claude Code, Codex and Gemini CLI usage. Preview, customize and save a PNG without an account. Use Node.js 24+ with npm or Bun.

```sh
npx tokengrid
bunx tokengrid@0.2.0
```

Choose one command. Package installation may require the internet. Use `--help` to see the options without reading logs.

If a local installation is older, run `npx tokengrid@latest` to request the latest release explicitly. The Bun command pins the tested version because Bun can reuse an older cached executable.

## Preview modes

The default opens [TokenGrid](https://tokengrid.social) in a browser. Allow local access to load daily totals by tool from this computer. The website code can read those totals. The local server accepts a single authorized transfer within two minutes. Keep the link private. Reloading clears the preview. Only confirming Publish or Update uploads your selected year's counts by tool to your profile. Opening an X draft separately sends its caption to X.

```sh
npx tokengrid --offline
```

This uses the bundled viewer on 127.0.0.1, with no hosted page or publishing. The viewer runs for 30 minutes or until Ctrl+C. Close the tab to discard the preview. Combine either mode with `--no-open` to print the private link instead of launching a browser.

## Data handling

[Collection](cli/collect.js) runs the pinned native [ccusage](https://github.com/ccusage/ccusage) executable with offline pricing disabled via `--offline --no-cost`, telemetry disabled, an empty working directory and a limited environment. It reads Claude Code projects under `~/.claude`, Codex sessions under `~/.codex` and Gemini CLI chats under `~/.gemini/tmp`. CLAUDE_CONFIG_DIR and CODEX_HOME set tool directories. GEMINI_CLI_HOME sets the parent of `.gemini`. Missing logs can leave gaps.

[Validation](public/usage.js) reduces the output to dates, totals and cached read counts by tool. [The local server](cli/viewer.js) shares those aggregates with the viewer. This package runs with your user permissions. Review the dependency and code before running. See [security reporting](SECURITY.md) and [hosted privacy](https://tokengrid.social/privacy).

## Verify from source

Run `npm ci --ignore-scripts` with optional dependencies enabled, then `npm test`. Tests use synthetic inputs. `npm run test:pack` uses the npm cache, npx and bunx to test the tarball against a local registry on macOS or Linux. On macOS the interactive prompt test also requires Python 3.

The MIT license covers this CLI and bundled viewer. The hosted backend is separate. Third-party dependencies retain their respective licenses.
