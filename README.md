# SaveSkew

**Catch silent data loss before you ship an upgrade.** SaveSkew helps maintainers of editors, serializers and import tools answer a simple question. If I change just the title, what else changes when I reopen the file?

[Try the shipping label](https://abhishekmishragithub.github.io/saveskew/?margin=4#scan) · [Compare your JSON files](https://abhishekmishragithub.github.io/saveskew/#files) · [Test your own releases](https://github.com/abhishekmishragithub/saveskew#test-your-own-releases) · [CI runs](https://github.com/abhishekmishragithub/saveskew/actions/workflows/check.yml)

## Run the investigation

1. Open the [four-line demo](https://abhishekmishragithub.github.io/saveskew/?margin=4#scan) and click **Run scan**. SaveSkew renames a generated shipping label from Draft to Dispatch using five published versions of [js-yaml](https://github.com/nodeca/js-yaml). Only the title should change.
2. Look at **SHIP TO**. It belongs on line 5. Two versions put it on line 1.
3. Click **Verify fix with 3.4.0**. The address moves back to line 5. The writer and saved YAML stay the same. Switching readers shows that the blank lines were still in the file.

![The expected label starts on line 5. The 3.3.0 reader skips four blank lines and starts on line 1.](docs/scan.png)

**Each card follows the selected label.** With [zero top margin](https://abhishekmishragithub.github.io/saveskew/?margin=0#scan), all five versions preserve it. Expand **All margins** for a separate set of 20 cases per release. Those results stay the same when you change the margin.

## What a basic check missed

Every generated label reopened with the correct title and a string template. Comparing the entire document against the intended rename caught **16 unexpected changes out of 20 cases** in each of two releases.

| js-yaml | Labels preserved | Labels that lost leading lines |
| --- | ---: | ---: |
| 3.2.7 | 20/20 | 0 |
| 3.3.0 | 4/20 | 16 |
| 3.3.1 | 4/20 | 16 |
| 3.4.0 | 20/20 | 0 |
| 3.4.1 | 20/20 | 0 |

This reproduces [a known upstream issue](https://github.com/nodeca/js-yaml/issues/203). The issue guided the choice of releases and inputs. These targeted cases measure what the checks catch. They cannot predict how often customers lose data.

The browser runs the packages locally. The source history comes from a [separate replay of 12 snapshots](evidence/history.json). Restoring [the maintainers’ missing line](https://github.com/nodeca/js-yaml/commit/3514bf06bb150b262a89ce3624d4a719d1dc5314) in an isolated copy of 3.3.1 raised preservation from 4/20 to 20/20 on the same YAML. [Reproduce the source investigation](docs/guide.md#verify-the-source-change).

## Run locally

Use **Node.js 24**, npm and Git. No account, model or API key is required at runtime. The pinned historical js-yaml packages are for the generated labels only. The browser’s file comparison uses a separate JSON reader.

```sh
git clone https://github.com/abhishekmishragithub/saveskew.git
cd saveskew
npm ci --ignore-scripts
npm run scan
npm run verify-repair
npm run verify
```

The scan prints the table above and a 5 × 5 writer/reader matrix. The CLI defaults to a two-line margin. Run `npm run dev` for the local UI. To keep the current example as a regression test, select **Download test** and save `label-check.cjs` in this checkout. The script needs the installed package aliases. [Download instructions and adaptation guide](docs/guide.md#run-the-downloaded-test).

**Local timing.** The four-line scan took a median **2.84 ms** across 21 measured runs after one warm-up on macOS arm64 with Node 24.24.0. Each run includes 100 release/case checks, the selected label, 25 writer/reader pairs and input reduction. The timing excludes installation, process startup, module loading, browser rendering and network access. It measures this small fixture only. Run `node cli/benchmark.ts` to compare with the [recorded samples](evidence/benchmark.json).

## Test your own releases

Run these two examples from the checkout. The [four-release serializer example](examples/yaml-releases.ts) tests a two-line label and a zero-line control. The [editor example](examples/versions.ts) shows an older writer dropping captions in a synthetic video project.

```sh
node cli/versions.ts examples/yaml-releases.ts
node cli/versions.ts examples/versions.ts
```

1. Copy the closer example into the same folder. Supply trusted local versions in order, with the release candidate last. Each synchronous adapter validates, reads, saves and reopens a JSON document.
2. Provide a unique case ID, a representative document and one intended scalar edit such as changing `/title`. Include a control case. SaveSkew compares the reopened document with an independently constructed expected result.
3. Run `node cli/versions.ts` with your suite path in CI. A clean candidate exits **0**, a mismatch exits **1**, and an inconclusive candidate without a mismatch exits **2**. Earlier failures remain in the report.

The scanner compares adjacent releases per case, so a new failure stays visible even when another case recovers. It cannot locate a boundary across an inconclusive run. If two releases both fail, inspect their reported paths for differences. The limit is 10,000 version/case pairs. You supply the versions and cases.

To try a release check with the bundled packages, run these separately. The first intentionally exits 1. The second exits 0.

```sh
npm run scan -- --check 3.3.1
npm run scan -- --check 3.4.0
```

| If you have… | Start here |
| --- | --- |
| Before and after JSON exports | [Compare locally](https://abhishekmishragithub.github.io/saveskew/#files). Add an optional checkpoint to see when a difference first appeared in your snapshots. |
| An editor that saves older files | [Replay lab](https://abhishekmishragithub.github.io/saveskew/#replay). Compare full overwrite with a title-only update. |
| A writer and a folder of fixtures | [Wire up an adapter](docs/guide.md#test-your-own-code) and [check a directory in CI](docs/guide.md#check-a-directory-before-merging). |
| A result to independently verify | [Release data](evidence/release-scan.json) · [Caption and Protobuf experiments](docs/guide.md#reproduce-the-evidence) · [Verification commands](docs/guide.md#verify) |

## Build notes

I built SaveSkew during the December 2026 Fireworks Ultra-fast Buildathon. On December 20 UTC I worked on the replay engine, reducer, browser lab, version scanner and CLI. The [js-yaml issue](https://github.com/nodeca/js-yaml/issues/203), library releases and upstream repair predate the event.

**Codex CLI with Fireworks Nexus Auto (open and closed models)** helped implement two parts of the working tool.

- The [release scanner](src/releases.ts) drives the five cards and identifies when individual cases break or recover. Its [six tests](tests/releases.test.ts) include a case where the number of passes stays constant while the failing case changes.
- The [batch checker](cli/batch.ts) and [its tests](tests/batch.test.ts) exercise folders of saved documents. On three bundled video projects the older writer preserves one. The title-only patch preserves all three. The [workflow](.github/workflows/check.yml) checks the patched writer.

I used Codex separately for the engine, reduction, UI, documentation and verification. Claude Code independently reviewed the public implementation and demo. The browser and CLI make no model calls.

Built with TypeScript, Zod, React, Vite, Lucide, Vitest and Playwright. [Third-party notices](public/THIRD-PARTY-NOTICES.txt) cover bundled libraries. No reuse license for SaveSkew itself is included.
