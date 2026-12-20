import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import {
  mkdtemp,
  readFile,
  copyFile,
  mkdir,
  writeFile,
  rename,
} from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { scanYaml } from '../lab/yaml.ts'
import { regressionFile } from '../lab/export.ts'
import {
  adapter as videoAdapter,
  document as sample,
} from '../examples/video.ts'
import { replay } from '../src/engine.ts'
import { reduce } from '../src/reduce.ts'
import { testSource } from '../src/export.ts'

const target = process.env.SAVESKEW_URL ?? 'http://127.0.0.1:4287'
const dir = await mkdtemp('private-e2e-')
const browser = await chromium.launch(
  process.env.SYSTEM_CHROME ? { channel: 'chrome' } : {},
)
try {
  for (const width of [1350, 390, 768]) {
    const page = await browser.newPage({
      viewport: { width, height: 970 },
      acceptDownloads: true,
    })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.setDefaultTimeout(12000)
    const button = (name) => page.getByRole('button', { name, exact: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(target)
    await page.getByText('2 blank lines lost').waitFor()
    for (const [name, section] of [
      ['GitHub guide', 'run-the-investigation'],
      ['guide to testing your own releases', 'test-your-own-releases'],
    ]) {
      assert.equal(
        await page.getByRole('link', { name }).getAttribute('href'),
        'https://github.com/abhishekmishragithub/saveskew#' + section,
      )
    }
    await page.screenshot({
      path: join(dir, 'scan-' + width + '.png'),
      fullPage: true,
    })
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    const yamlBefore = await page.locator('.wire pre').first().innerText()
    await button('Verify fix with 3.4.0').click()
    await page.getByText('Layout preserved').waitFor()
    assert.equal(
      await page.locator('.wire pre').first().innerText(),
      yamlBefore,
    )
    await button('Reproduce loss').click()
    await page.getByText('2 blank lines lost').waitFor()
    if (width === 1350) {
      const downloading = page.waitForEvent('download')
      await button('Download test').click()
      const test = join(dir, 'label-check.cjs')
      await (await downloading).saveAs(test)
      // Compare with a trusted, locally generated test before executing a download.
      assert.equal(await readFile(test, 'utf8'), regressionFile(scanYaml()))
      const run = (version) =>
        spawnSync(process.execPath, [test, version], { encoding: 'utf8' })
      const before = run('3.3.1')
      assert.equal(before.status, 1)
      assert.match(before.stderr, /AssertionError/)
      assert.equal(run('3.4.0').status, 0)
      console.log('Downloaded YAML test failed on 3.3.1 and passed on 3.4.0.')
    }
    await page.getByLabel('Top margin').selectOption('0')
    await page.getByText('Layout preserved').waitFor()
    const releases = page.getByRole('group', {
      name: 'Selected label by release',
    })
    const suite = page.locator('.full-suite')
    const scores = ['20', '4', '4', '20', '20']
    const versions = ['3.2.7', '3.3.0', '3.3.1', '3.4.0', '3.4.1']
    async function verifySuite() {
      await suite.locator('summary').click()
      const rows = page
        .getByRole('table', { name: 'All margins' })
        .locator('tbody tr')
      assert.deepEqual(
        await rows.evaluateAll((list) =>
          list.map((row) => Array.from(row.cells, (cell) => cell.textContent)),
        ),
        versions.map((v, i) => [
          v,
          scores[i],
          String(20 - Number(scores[i])),
          '0',
        ]),
      )
      await suite.locator('summary').click()
    }
    await page
      .getByText('With no top margin, all five releases preserve this label.')
      .waitFor()
    assert.equal(await releases.locator('.release-pass').count(), 5)
    assert.equal(await releases.locator('.release-fail').count(), 0)
    assert.equal(await page.locator('.grid-matrix .fail').count(), 0)
    for (const version of versions) {
      await releases.getByRole('button', { name: version + ' Intact' }).click()
      await page.getByText('Reopened by ' + version).waitFor()
      assert.equal(
        await page.getByRole('status').innerText(),
        'Layout preserved',
      )
    }
    await verifySuite()
    assert.equal(await page.locator('.missing-line, .shift-arrow').count(), 0)
    await page.getByLabel('Top margin').selectOption('4')
    await page.getByText('4 blank lines lost').waitFor()
    assert.deepEqual(
      await releases.locator('.release-fail strong').allTextContents(),
      ['3.3.0', '3.3.1'],
    )
    assert.equal(await page.locator('.grid-matrix .fail').count(), 8)
    await verifySuite()
    console.log(
      width,
      'Zero margin passes on all five releases. Full suite unchanged.',
    )
    await page.getByText('SHIP TO moved from line 5 to line 1').waitFor()
    assert.equal(await page.locator('.missing-line').count(), 4)
    assert.equal(await page.locator('.shift-arrow').count(), 1)
    const address = page.locator('.label-address')
    const positions = () =>
      address.evaluateAll((labels) =>
        labels.map((label) => label.getBoundingClientRect().top + scrollY),
      )
    const [expected, shifted] = await positions()
    const step = await page.locator('.print-line').first().boundingBox()
    assert.equal(expected - shifted, 4 * step.height)
    await button('Verify fix with 3.4.0').click()
    await page.getByText('SHIP TO matches on line 5').waitFor()
    assert.deepEqual(await positions(), [expected, expected])
    assert.equal(await page.locator('.kept-line').count(), 8)
    assert.equal(await page.locator('.missing-line, .shift-arrow').count(), 0)
    if (width === 1350) {
      const link = new URL(target)
      link.searchParams.set('margin', '4')
      link.hash = 'scan'
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.goto(link.href)
      await page.getByText('4 blank lines lost').waitFor()
      const previous = await page.locator('.compare').elementHandle()
      await button('Run scan').click()
      await previous.waitForElementState('hidden')
      await page.getByText('4 blank lines lost').waitFor()
      const saved = await page.locator('.wire pre').first().innerText()
      for (const [action, start, end] of [
        ['Verify fix with 3.4.0', shifted, expected],
        ['Reproduce loss', expected, shifted],
      ]) {
        const moving = address.last()
        assert.deepEqual(await positions(), [expected, start])
        await button(action).click()
        const middle = await moving.evaluate(async (label) => {
          const motion = label
            .getAnimations()
            .find((animation) => animation.transitionProperty === 'transform')
          if (!motion) throw Error('Missing address movement')
          motion.pause()
          motion.currentTime = motion.effect.getTiming().duration / 2
          const y = label.getBoundingClientRect().top + scrollY
          motion.play()
          await motion.finished
          return y
        })
        assert(shifted < middle && middle < expected)
        assert.deepEqual(await positions(), [expected, end])
        assert.equal(await page.locator('.wire pre').first().innerText(), saved)
      }
      console.log(
        'Verified four-line motion in both directions with identical YAML.',
      )
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    await button('Writer 3.4.1, reader 3.2.7, pass').click()
    await page.getByText('Layout preserved').waitFor()
    await page.getByRole('link', { name: 'Replay lab' }).click()
    await page.getByText('Data loss detected').waitFor()
    await page.screenshot({ path: join(dir, width + '.png'), fullPage: true })
    console.log(dir, width)
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    )
    await page.locator('.lost').click()
    await page.getByText(/lighthouse went dark/).waitFor()
    await button('JSON snapshots').click()
    await page.getByLabel('JSON stage').selectOption('view')
    assert(!(await page.locator('pre').innerText()).includes('captions'))
    await button('Changes').click()
    await button('Edit JSON').click()
    const input = page.getByLabel('Source JSON', { exact: true })
    const original = JSON.parse(await input.inputValue())
    assert.deepEqual(original, sample)
    original.tracks[0].captions[0].text = 'A test from the browser'
    await input.fill('{bad')
    await button('Apply & replay').click()
    await page.getByRole('alert').waitFor()
    await input.fill(JSON.stringify(original))
    await button('Apply & replay').click()
    await page.getByText('A test from the browser').waitFor()
    await page.locator('#title').fill('Renamed by reviewer')
    await button('Run replay').click()
    await button('Export test').click()
    if (width === 1350) {
      const downloading = page.waitForEvent('download')
      await button('Download test').click()
      const file = await downloading
      const test = join(dir, 'video.test.ts')
      const output = await readFile(await file.path(), 'utf8')
      const local = replay(videoAdapter, original, {
        path: '/title',
        value: 'Renamed by reviewer',
      })
      assert.equal(local.status, 'fail')
      assert.equal(
        output,
        testSource(reduce(videoAdapter, local).report, './examples/video.ts'),
      )
      assert(
        output.includes('A test from the browser') &&
          output.includes('Renamed by reviewer'),
      )
      await writeFile(test, output, { flag: 'wx' })
      try {
        await mkdir(join(dir, 'examples'))
        const adapter = join(dir, 'examples/video.ts')
        await copyFile('examples/video.ts', adapter)
        const run = () =>
          spawnSync('node_modules/.bin/vitest', ['run', test], {
            encoding: 'utf8',
          })
        let response = run()
        assert(
          response.status === 1 &&
            (response.stdout + response.stderr).includes('captions'),
          response.stdout + response.stderr,
        )
        const text = await readFile(adapter, 'utf8')
        await writeFile(
          adapter,
          text
            .replace('export const adapter:', 'const original:')
            .replace('...adapter,', '...original,') +
            '\nexport const adapter = fixed\n',
        )
        response = run()
        assert.equal(response.status, 0, response.stdout + response.stderr)
        assert.equal(await readFile(test, 'utf8'), output)
      } finally {
        await rename(test, test + '.checked')
      }
      console.log(
        'Downloaded test reproduced the loss, then passed with only the writer fixed.',
      )
    }
    await button('Close').click()
    await button('Patch only').click()
    await button('Run replay').click()
    await page.getByText('All fields preserved').waitFor()
    assert.equal(await page.locator('.caption').count(), 2)
    await page.getByLabel('Example', { exact: true }).selectOption('dashboard')
    await page.getByText('/widgets/0/filter').waitFor()
    await button('Use CLI').click()
    await page.getByText(/Use SaveSkew locally/).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'Compare my files' }).click()
    await button('Via JSON').click()
    await page.getByText('3 unexpected differences').waitFor()
    await button('Via binary').click()
    await page.getByText('No unexpected differences').waitFor()
    await button('Clear all').click()
    const requests = []
    page.on('request', (request) => requests.push(request.url()))
    const upload = async (slot, doc) => {
      await page.getByLabel(slot + ' file', { exact: true }).setInputFiles({
        name: slot + '.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(doc)),
      })
      await page.getByText(slot + '.json', { exact: true }).waitFor()
    }
    await upload('Before', {
      name: 'North',
      records: [{ id: 'X', privateNote: 'inspect privately' }],
      quality: 80,
    })
    await upload('Checkpoint', {
      name: 'South',
      records: [{ id: 'X' }],
      quality: 80,
    })
    await upload('After', {
      name: 'South',
      records: [{ id: 'X' }],
      quality: 12,
    })
    await page.getByLabel('Intended path').fill('/name')
    await page.getByLabel('Expected value').fill('South')
    await button('Compare files').click()
    await page.getByText(/Put text in double quotes/).waitFor()
    await page.getByLabel('Expected value').fill('"South"')
    await button('Compare files').click()
    await page.getByText('2 unexpected differences').waitFor()
    await page.getByText('Appeared after checkpoint').waitFor()
    await page.getByText('Already visible at checkpoint').waitFor()
    await page.screenshot({
      path: join(dir, 'audit-' + width + '.png'),
      fullPage: true,
    })
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    const nextDownload = page.waitForEvent('download')
    await button('Save path report').click()
    const contents = await readFile(await (await nextDownload).path(), 'utf8')
    assert(!contents.includes('inspect privately'))
    assert.deepEqual(
      JSON.parse(contents).unexpected.map((x) => x.path),
      ['/quality', '/records/0/privateNote'],
    )
    assert.deepEqual(requests, [])
    await button('Clear all').click()
    await page.getByLabel('Before file').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"n":9007199254740993}'),
    })
    await page
      .getByRole('alert')
      .getByText(/precision/)
      .or(page.getByText(/would lose precision/))
      .first()
      .waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
