# SaveSkew

**Which release started losing data?** SaveSkew runs one intended edit across versions of your software, checks what survived, and gives you a test to keep in CI.

[Try the live scan](https://abhishekmishragithub.github.io/saveskew/#scan) · [Compare two JSON files locally](https://abhishekmishragithub.github.io/saveskew/#files) · [Test your own releases](https://github.com/abhishekmishragithub/saveskew#test-your-own-releases) · [CI runs](https://github.com/abhishekmishragithub/saveskew/actions/workflows/check.yml)

## Run the investigation

**In your browser** open the [four-line example](https://abhishekmishragithub.github.io/saveskew/?margin=4#scan). The red rows mark the blank lines the reader skipped. Click **Verify fix with 3.4.0**. Watch SHIP TO move from line 1 back to line 5 while the saved YAML stays identical. Click **Reproduce loss** to replay the failure. Set **Top margin** to zero to see a case that passes on every release. The default scan starts with two blank lines.

**In a terminal** use Node.js 24 and npm. The [small example](examples/yaml-releases.ts) runs four real versions of [js-yaml](https://github.com/nodeca/js-yaml) on two generated labels. No model, API key or account is needed at runtime.

```sh
git clone https://github.com/abhishekmishragithub/saveskew.git
cd saveskew
npm ci --ignore-scripts
node cli/versions.ts examples/yaml-releases.ts
```

Look for `margin-2` in the JSON output. Only `/title` should change. Versions 3.3.0 and 3.3.1 also change `/template`, stripping two leading line breaks. The report shows a regression at 3.3.0 and a recovery at 3.4.0. The control, `margin-0`, passes throughout. The command exits 0 because the last version passes.

To expand to five releases and 20 cases, verify the one-line repair and start the local site, run the following from the same checkout.

```sh
npm run scan
npm run verify-repair
npm run dev
```

Open the local URL. A shipping label should move **zero** lines when renamed. Select a margin, switch releases, then click **Verify fix**. Compare the exact same saved YAML through two readers. Use a zero-line margin as a negative control. The release scan runs the actual five published js-yaml browser distributions in a local worker. The illustrated shipping label is a generated example of [a documented historical regression](https://github.com/nodeca/js-yaml/issues/203).

![The same label before and after reopening it with the affected reader](docs/scan.png)

| Published version | Preserved | Lost initial line breaks |
| --- | ---: | ---: |
| 3.2.7 | 20/20 | 0 |
| 3.3.0 | 4/20 | 16 |
| 3.3.1 | 4/20 | 16 |
| 3.4.0 | 20/20 | 0 |
| 3.4.1 | 20/20 | 0 |

The [generator](lab/yaml.ts) crosses two bodies with zero through four leading lines and zero or one trailing newline. The scanner replays each case twice, checks that the title changed and compares all other fields. The 25-cell matrix then holds each writer's output constant while varying the reader. All readers preserve the escaped output from 3.2.7. The four later writers use literal blocks for the default label. Two readers drop leading lines from those blocks, giving eight failing combinations. These are targeted cases, not a population failure rate.

Set **Top margin** back to **2 lines** and select **Download test**. Save `label-check.cjs` in the repository root. The download uses the chosen margin with each package’s own writer and reader, independent of the selected matrix cell. With zero lines both versions pass. For the default two lines the included [test](examples/label-check.cjs) is identical to the download. Run the commands separately. The first intentionally fails and the second passes with the identical file.

```sh
node label-check.cjs 3.3.1
node label-check.cjs 3.4.0
```

Without downloading, you can also run `node examples/label-check.cjs 3.3.1` and `node examples/label-check.cjs 3.4.0`. The type-and-title baseline in `npm run verify` accepts all 20 saved templates for each release, even when 16 lose their initial lines. These counts do not measure how often real users encounter this issue.

### Verify the source change

We tested [12 historical source snapshots](evidence/history.json) including commits touching the loader and their parents. [12532e6](https://github.com/nodeca/js-yaml/commit/12532e6bddaabb4c09084c3c139912370e8e9f5a) removed the operation that adds blank lines before the first content line. Its parent passed all 20 cases. That commit passed four. [3514bf0](https://github.com/nodeca/js-yaml/commit/3514bf06bb150b262a89ce3624d4a719d1dc5314) restored the operation. This is a reproduction of the maintainers' published fix.

`npm run verify-repair` takes the single restored line from 3.4.0 and inserts it in a temporary copy of 3.3.1. The same 20 YAML byte sequences produce 4 passes before, 20 after and 20 in the actual 3.4.0 release. The script asserts this and verifies that the original installed file is unchanged. The UI displays recorded source results alongside its live package checks.

Optional source replay uses Git and tar. Run it on the trusted upstream history only. It executes historical library code. The script requires the pinned Git objects and extracts only the library and its package manifest into disposable directories.

```sh
git clone --bare --single-branch --branch 3.4.0 https://github.com/nodeca/js-yaml.git ../saveskew-js-yaml.git
npm run verify-history -- ../saveskew-js-yaml.git
node cli/verify-history.ts ../saveskew-js-yaml.git --json | cmp - evidence/history.json
node cli/scan.ts --json | cmp - evidence/release-scan.json
```

The [complete release report](evidence/release-scan.json) includes actual saved text and reopened values. Version boundaries come from adjacent conclusive results. The historical version window and input family were selected from the upstream report. SaveSkew does not crawl repositories for defects. Use the old js-yaml packages only for this bounded demonstration with generated input. The file comparison tool does not send user files to them. [js-yaml license](public/js-yaml-LICENSE.txt).

## Test your own releases

1. Start with the [js-yaml example](examples/yaml-releases.ts) for a serializer or the [video example](examples/versions.ts) for an editor. Copy the example into the same folder under a new name.
2. Replace the imports with trusted local versions of your code. List them oldest first, ending with the candidate you want to ship. Each adapter validates the document, reads it, then saves and reopens the edited result. Use your own code for user data. The old YAML packages are for the generated labels only.
3. Give each case a unique ID, a representative document and one intended edit. Include a control. For example, rename a video with captions and one without. Only the title should change.
4. Run the command below with your file in place of `examples/versions.ts`. With the included example, `overwrite` drops `/tracks/0/captions` and `candidate` preserves both documents.

```sh
node cli/versions.ts examples/versions.ts
```

Add the command to CI after installing dependencies. The [release scanner](src/releases.ts) checks each version and fixture, up to 10,000 pairs. It can catch one case breaking as another recovers. It skips comparisons across inconclusive runs. In CI the final candidate determines the exit status. A clean candidate exits 0, any mismatch exits 1, and an inconclusive candidate without mismatches exits 2. To try both outcomes with js-yaml, run these separately. The first intentionally exits 1 and the second exits 0.

```sh
npm run scan -- --check 3.3.1
npm run scan -- --check 3.4.0
```

## Try the replay lab

In the video example, version 1 reads only the track fields it understands. When it replaces the whole document, it drops version 2's optional captions. Both schemas accept the save. The preservation check catches the missing `/tracks/0/captions`. The second example reproduces a dashboard losing a regional filter.

![SaveSkew compares two previews and locates the three missing captions.](docs/replay.png)

Choose **Replay lab**. **Edit JSON** lets you change the first caption. Rename the project, choose **Full overwrite** and run the replay. Expand the red row, then inspect the original file, the v1 reader's view, the expected result and the saved file under **JSON snapshots**. Switch to **Patch only** and run again. The title changes and the three captions survive. Choose **Sales dashboard** to try a second schema.

The illustration is an original SVG with timed text. The app operates on the project document. It does not encode media. The browser runs only the bundled adapters and keeps input in memory. Exported tests contain the data you select.

## Compare your own files

Choose **Compare my files** or open `/#files`. Export a JSON document before and after one operation. Choose both files. If you also have an intermediate snapshot, supply it as the checkpoint. For a title change, enter `/title` and `"Final"` including the quotation marks. Leave both fields blank for a plain comparison. Expand a result to inspect values. Save the path report to share locations without their contents. Paths and filenames can still reveal sensitive information.

![A three-file check distinguishes changes already visible at an intermediate checkpoint from later changes.](docs/files.png)

Each file must be a UTF-8 JSON object up to 1 MiB. A comparison describes the observed snapshots only. It cannot infer intent, prove causation, check screen recordings, or execute a third-party writer. The same field may change multiple times between captures. Only the adapter workflow below replays a save and generates a regression test. Clear the lab or return to replay mode to release the selected files.

## Reproduce the evidence

Run `npm run evidence` after installing dependencies. The [evaluation code](tests/evidence.test.ts) checks exact locations and controls, with no model calls. These counts describe designed cases, with no extrapolation to production users.

| Experiment | Expected behavior | Observed result |
| --- | --- | --- |
| All 62 caption placements on 1–5 tracks | Legacy overwrite loses every supplied caption array | Current schema accepted all saves. Replay identified 57 affected files and all 129 paths. Five files had no captions. |
| Same inputs with title-only update | No other fields change | 62 passes |
| Python Protobuf, v2 → v1 → v2, binary | Preserve unknown fields | 8 of 8 preserved |
| Same messages through v1 JSON | Lose unknown fields | 7 affected, 12 missing fields in total. One control contained only a title. |

For the second experiment the old client knows only the episode title. The newer client adds transcript, language and rights. The [Python generator](evidence/roundtrip.py) actually encodes and decodes all eight presence combinations through both paths. It imports no SaveSkew code. The browser shows the checked-in [captures](evidence/observations.json) with all fields present. This reproduces [documented Protobuf behavior](https://protobuf.dev/programming-guides/proto3/#retaining-unknown-fields) with synthetic messages. No defect in the library is alleged.

To regenerate the captures with the optional Python dependency in an isolated environment, use Python 3.9+ and run these commands from the repository root on macOS or Linux.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install protobuf==6.33.5
.venv/bin/python evidence/roundtrip.py
npm run evidence
git diff -- evidence/observations.json
```

The expected save is the original JSON with one scalar replaced. A recursive comparison against the actual saved data reports unexpected changes. The CLI runs the supplied writer twice to check repeatability and prunes unrelated fields only while the failure persists. A plain JSON diff can show changed fields. This workflow also checks whether the requested value arrived and produces a test that runs the writer again. Existing tools such as [jsondiffpatch](https://github.com/benjamine/jsondiffpatch) and [fast-check](https://fast-check.dev/docs/introduction/what-is-property-based-testing/) already provide general diffing and counterexample shrinking.

## CLI

Run these independently. A mismatch intentionally returns exit code 1.

```sh
npm run replay -- examples/video.ts --reduce
npm run replay -- examples/video.ts --fixed
npm run replay -- examples/dashboard.ts --reduce
node cli/main.ts --help
```

| Example | Legacy writer | Patched writer | Reduced failure input |
| --- | --- | --- | --- |
| Video | Drops three captions at one path | Pass | 356 → 278 bytes |
| Dashboard | Drops a filter object | Pass | 154 → 123 bytes |

Bytes refer to compact UTF-8 JSON from the supplied synthetic examples. They measure reproduction size. No time savings or production incidence is inferred.

### Check a directory before merging

Replay the same rename on three generations of synthetic video projects. Run each line separately.

```sh
node cli/batch.ts examples/video.ts examples/projects /title '"Final cut"'
node cli/batch.ts examples/video.ts examples/projects /title '"Final cut"' --fixed
```

The first command exits 1. The legacy document survives, but the other two lose captions on tracks 0 and 1 respectively. The second command exits 0 with three passes. The included GitHub Actions workflow runs this second check. Replace the adapter, directory and edit with your own to protect a real release.

Batch mode reads 1–100 regular `.json` files directly inside a trusted, stable directory. It skips links and subdirectories. Malformed, unreadable or oversized files (over 1 MiB) count as inconclusive. A mismatch takes precedence over an inconclusive result. The JSON summary includes filenames and field paths, which can be sensitive. It omits document values and error messages. To investigate a single failure, run the detailed replay locally.

```sh
node cli/main.ts examples/video.ts --input examples/projects/03-multitrack.json --reduce
```

### Keep a regression test

**Use a disposable checkout for this exercise.** The following steps intentionally introduce a failing test and then change the example implementation. The main suite expects the unmodified historical example. Run verification on a clean checkout.

```sh
node cli/main.ts examples/video.ts --reduce --out video.test.ts
npm test -- video.test.ts
```

The first command writes a new file and exits 1 because it found loss. The test executes the actual writer. In a scratch checkout, change the legacy adapter's save implementation to return `{ ...original, title: edit.value }` from the full current document. Use `(original, _view, edit)` as the parameters. Rerun the **same** test. The bundled lab keeps both implementations for comparison. The browser download also goes at the repository root.

### Test your own code

Copy `examples/video.ts`, replace the schema and writer, and export a synchronous `adapter` conforming to `src/engine.ts`. Supply a representative synthetic `document` export or use `--input`. For example, adapt the following to a real local module.

```ts
import type { Adapter } from './src/engine.ts'
import { current, legacy, persistRename } from './your-editor.ts'

export const adapter: Adapter = {
  valid: data => current.safeParse(data).success,
  read: source => legacy.parse(source),
  save: (original, view, edit) => persistRename(original, view, edit.value)
}
```

```sh
node cli/main.ts ./writer.ts --input sample.json --path /title --value '"Final cut"' --json
```

- Run trusted, side-effect-free local code only. A module executes as your user. Stub external I/O. Supply the JSON that would actually be persisted. Each check invokes the writer twice, with additional calls during reduction.
- Support is limited to replacing one existing scalar by JSON Pointer. The expected file is computed independently. Declare generated fields explicitly with repeatable `--ignore /path`. Exclusions cannot overlap the edit and test export requires exact comparison.
- Object key order is irrelevant. Arrays compare by position. Detected reordering of identifiable string IDs returns inconclusive. Ambiguous identities, intentional normalization and concurrency require explicit modelling in your adapter.
- Exit 0 means the supplied case passed. Exit 1 means the intended edit failed, the result failed validation or unexpected changes occurred. Exit 2 covers invalid inputs, exceptions, unstable results and inconclusive runs. Machine-readable reports and downloaded tests may contain input data.
- An edit that already matches the source is inconclusive. File readers reject duplicate keys, malformed UTF-8, unsafe integers, numeric literals over 128 characters and decimals that change on conversion to JavaScript numbers. Store large IDs as strings. In-memory documents must be JSON trees without cycles or shared object references.
- Reduction tries pruning unrelated properties and array entries while preserving validity and failure evidence. It is greedy, capped at 100 attempts by default and does not claim global minimality. The runner accepts JSON up to 64 levels deep. A passing example cannot certify every client version.

## Verify

```sh
npm run verify
npm run preview -- --port 4287 --strictPort
```

The verifier runs Vitest, type checking and the production build. It checks the release report against fresh output, compares the exported test to the included copy, checks CLI exit codes, performs the isolated repair experiment, verifies the two reduction sizes, checks the batch results and validates local README links. It checks stored history structure. To execute historical source or regenerate Protobuf observations, follow the separate instructions above.

In another terminal, run `npx playwright install chromium` then `npm run e2e`, or use `SYSTEM_CHROME=1 npm run e2e` with Chrome already installed. Only target a preview you trust. The browser suite compares both downloaded programs with locally generated content before executing them. It checks 390, 768 and 1350 pixel widths. It edits a caption, downloads a test, runs it against the broken implementation, fixes only the example writer in a temporary copy, and reruns the identical test. Artifacts stay in ignored `private-e2e-*` folders.

## Build notes

During the December 2026 Fireworks Ultra-fast Buildathon, Codex CLI connected through Fireworks Nexus Auto (open and closed models) implemented the [release scanner](src/releases.ts) with [six tests](tests/releases.test.ts), plus the [directory checker](cli/batch.ts) and [its tests](tests/batch.test.ts). The scanner powers the version transitions shown in the YAML investigation. I checked it on the three example projects above, including one where the vulnerable field is on the second track. The original replay engine, reducer, browser lab and subsequent review work used Codex separately. The real js-yaml code, upstream issue, fix and libraries predate this entry. SaveSkew’s scanner, experiments and demo were built during the event.

[Third-party notices](public/THIRD-PARTY-NOTICES.txt) cover the bundled libraries. No reuse license for SaveSkew itself is included.

Built during December 2026 with TypeScript, Zod, React, Vite, Lucide, Vitest and Playwright. Codex assisted with planning, implementation, test design and verification. Inputs are synthetic. The historical regression and repair belong to the js-yaml maintainers. For background on the failure pattern see [versioned API data loss](https://github.com/kubernetes/kubernetes/issues/111703) and [Zod object parsing](https://zod.dev/api#objects).
