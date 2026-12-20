import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const VIEWPORT = { width: 1440, height: 900 }
// Fold applies `±5svh * amount`; in headless Chromium 100svh === viewport height.
const EXPECTED_PARALLAX_PX = VIEWPORT.height * 0.05
const WHEEL_STEP = 250
const SCROLL_SETTLE_MARGIN = 60
const POLL_OPTIONS = { intervals: [50, 100, 200], timeout: 10_000 }

interface FoldState {
  scrollY: number
  overlayOpacity: string
  overlayComputedOpacity: number
  stickyTransform: string
  stickyComputedTransform: string
  stickyTranslateY: number
}

function parseTranslateY(transform: string): number {
  if (transform === 'none') return 0

  if (transform.startsWith('matrix3d(') && transform.endsWith(')')) {
    const values = transform
      .slice('matrix3d('.length, -1)
      .split(',')
      .map((value) => Number(value.trim()))
    const ty = values[13]
    if (values.length === 16 && ty !== undefined && Number.isFinite(ty)) {
      return ty
    }
  }

  if (transform.startsWith('matrix(') && transform.endsWith(')')) {
    const values = transform
      .slice('matrix('.length, -1)
      .split(',')
      .map((value) => Number(value.trim()))
    const ty = values[5]
    if (values.length === 6 && ty !== undefined && Number.isFinite(ty)) {
      return ty
    }
  }

  throw new Error(`Unexpected computed transform: ${transform}`)
}

async function readFoldState(page: Page, id: string): Promise<FoldState> {
  const raw = await page.locator(`#${id}`).evaluate((root) => {
    const sticky = root.querySelector<HTMLElement>('[class*="sticky"]')
    const overlay = root.querySelector<HTMLElement>('[class*="overlay"]')
    if (!(sticky && overlay)) {
      throw new Error(`Missing sticky or overlay child inside #${root.id}`)
    }
    return {
      scrollY: window.scrollY,
      overlayOpacity: overlay.style.opacity,
      overlayComputedOpacity: Number(getComputedStyle(overlay).opacity),
      stickyTransform: sticky.style.transform,
      stickyComputedTransform: getComputedStyle(sticky).transform,
    }
  })

  return {
    ...raw,
    stickyTranslateY: parseTranslateY(raw.stickyComputedTransform),
  }
}

test('Fold top and bottom scrub overlay opacity and sticky transform with scroll', async ({
  page,
}, testInfo) => {
  await page.setViewportSize(VIEWPORT)
  await page.goto('/fold')
  await page.waitForLoadState('load')

  await expect(page.locator('#fold-top')).toBeVisible()
  await expect(page.locator('#fold-bottom')).toBeVisible()

  // Wait until useRect / useWindowSize / useScrollTrigger initialize inline styles.
  await expect
    .poll(
      async () => {
        const [top, bottom] = await Promise.all([
          readFoldState(page, 'fold-top'),
          readFoldState(page, 'fold-bottom'),
        ])
        return (
          top.overlayOpacity !== '' &&
          top.stickyTransform !== '' &&
          bottom.overlayOpacity !== '' &&
          bottom.stickyTransform !== ''
        )
      },
      {
        ...POLL_OPTIONS,
        message:
          'both folds initialize inline overlay opacity and sticky transform',
      }
    )
    .toBe(true)

  const topStart = await readFoldState(page, 'fold-top')
  const bottomStart = await readFoldState(page, 'fold-bottom')
  const topSamples: FoldState[] = [topStart]
  const bottomSamples: FoldState[] = [bottomStart]

  const maxScroll = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight
  )

  await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2)

  // Wheel all the way to maxScroll: a fold can end at the document bottom.
  let targetY = 0
  while (targetY < maxScroll) {
    targetY = Math.min(targetY + WHEEL_STEP, maxScroll)
    await page.mouse.wheel(0, WHEEL_STEP)
    const expectedMinY = Math.max(0, targetY - SCROLL_SETTLE_MARGIN)
    await expect
      .poll(() => page.evaluate(() => window.scrollY), {
        ...POLL_OPTIONS,
        message: `scrollY advances to at least ${expectedMinY}`,
      })
      .toBeGreaterThanOrEqual(expectedMinY)

    const [top, bottom] = await Promise.all([
      readFoldState(page, 'fold-top'),
      readFoldState(page, 'fold-bottom'),
    ])
    topSamples.push(top)
    bottomSamples.push(bottom)
  }

  // Wait for smooth scroll to settle and both folds to reach their end states.
  let topEnd = topStart
  let bottomEnd = bottomStart
  await expect(async () => {
    const [top, bottom] = await Promise.all([
      readFoldState(page, 'fold-top'),
      readFoldState(page, 'fold-bottom'),
    ])
    topEnd = top
    bottomEnd = bottom
    expect(
      top.overlayComputedOpacity,
      'top fold finishes unveiled after scrolling past it'
    ).toBe(0)
    expect(
      top.stickyTranslateY,
      'top fold finishes with 0px vertical translation'
    ).toBeCloseTo(0, 1)
    expect(
      bottom.overlayComputedOpacity,
      'bottom fold finishes veiled after scrolling past it'
    ).toBe(1)
    expect(
      bottom.stickyTranslateY,
      'bottom fold finishes shifted up by -5svh'
    ).toBeCloseTo(-EXPECTED_PARALLAX_PX, 1)
  }).toPass(POLL_OPTIONS)

  topSamples.push(topEnd)
  bottomSamples.push(bottomEnd)

  await testInfo.attach('fold-scroll-samples', {
    body: JSON.stringify({ topSamples, bottomSamples }, null, 2),
    contentType: 'application/json',
  })
  await testInfo.attach('fold-scrolled', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })

  // Confirm the page actually scrolled through both folds.
  const maxScrollY = Math.max(...topSamples.map((s) => s.scrollY))
  expect(maxScrollY, 'page scrolled across the folds').toBeGreaterThan(3000)

  // Top fold: starts opaque + shifted down (+5svh), scrubs mid-range, ends clear + 0svh.
  const topOpacities = new Set(topSamples.map((s) => s.overlayOpacity))
  const topTransforms = new Set(topSamples.map((s) => s.stickyTransform))
  expect(
    topSamples.every((s) => s.overlayOpacity !== ''),
    'top fold sets inline overlay opacity'
  ).toBe(true)
  expect(
    topSamples.every((s) => s.stickyTransform !== ''),
    'top fold sets inline sticky transform'
  ).toBe(true)
  expect(
    topOpacities.size,
    'top fold overlay opacity changes across scroll'
  ).toBeGreaterThan(2)
  expect(
    topTransforms.size,
    'top fold sticky transform changes across scroll'
  ).toBeGreaterThan(2)
  expect(
    topStart.overlayComputedOpacity,
    'top fold starts veiled before scrolling into it'
  ).toBe(1)
  expect(
    topStart.stickyTranslateY,
    'top fold starts shifted down by +5svh'
  ).toBeCloseTo(EXPECTED_PARALLAX_PX, 1)

  const topMids = topSamples.filter(
    (s) => s.overlayComputedOpacity > 0 && s.overlayComputedOpacity < 1
  )
  expect(
    topMids.length,
    'top fold passes through intermediate opacity values'
  ).toBeGreaterThan(0)
  for (const topMid of topMids) {
    expect(
      topMid.stickyTranslateY,
      'top fold intermediate vertical translation stays positive (shifted down)'
    ).toBeGreaterThan(0)
    expect(
      topMid.stickyTranslateY,
      'top fold intermediate vertical translation stays below +5svh'
    ).toBeLessThan(EXPECTED_PARALLAX_PX)
    expect(
      topMid.stickyTranslateY,
      'top fold intermediate vertical translation matches +5svh * opacity'
    ).toBeCloseTo(EXPECTED_PARALLAX_PX * topMid.overlayComputedOpacity, 1)
  }

  expect(
    topEnd.overlayComputedOpacity,
    'top fold finishes unveiled after scrolling past it'
  ).toBe(0)
  expect(
    topEnd.stickyTranslateY,
    'top fold finishes with 0px vertical translation'
  ).toBeCloseTo(0, 1)

  // Bottom fold: starts clear + 0svh, scrubs mid-range, ends opaque + shifted up (-5svh).
  const bottomOpacities = new Set(bottomSamples.map((s) => s.overlayOpacity))
  const bottomTransforms = new Set(bottomSamples.map((s) => s.stickyTransform))
  expect(
    bottomSamples.every((s) => s.overlayOpacity !== ''),
    'bottom fold sets inline overlay opacity'
  ).toBe(true)
  expect(
    bottomSamples.every((s) => s.stickyTransform !== ''),
    'bottom fold sets inline sticky transform'
  ).toBe(true)
  expect(
    bottomOpacities.size,
    'bottom fold overlay opacity changes across scroll'
  ).toBeGreaterThan(2)
  expect(
    bottomTransforms.size,
    'bottom fold sticky transform changes across scroll'
  ).toBeGreaterThan(2)
  expect(
    bottomStart.overlayComputedOpacity,
    'bottom fold starts unveiled before scrolling into it'
  ).toBe(0)
  expect(
    bottomStart.stickyTranslateY,
    'bottom fold starts with 0px vertical translation'
  ).toBeCloseTo(0, 1)

  const bottomMids = bottomSamples.filter(
    (s) => s.overlayComputedOpacity > 0 && s.overlayComputedOpacity < 1
  )
  expect(
    bottomMids.length,
    'bottom fold passes through intermediate opacity values'
  ).toBeGreaterThan(0)
  for (const bottomMid of bottomMids) {
    expect(
      bottomMid.stickyTranslateY,
      'bottom fold intermediate vertical translation stays negative (shifted up)'
    ).toBeLessThan(0)
    expect(
      bottomMid.stickyTranslateY,
      'bottom fold intermediate vertical translation stays above -5svh'
    ).toBeGreaterThan(-EXPECTED_PARALLAX_PX)
    expect(
      bottomMid.stickyTranslateY,
      'bottom fold intermediate vertical translation matches -5svh * opacity'
    ).toBeCloseTo(-EXPECTED_PARALLAX_PX * bottomMid.overlayComputedOpacity, 1)
  }

  expect(
    bottomEnd.overlayComputedOpacity,
    'bottom fold finishes veiled after scrolling past it'
  ).toBe(1)
  expect(
    bottomEnd.stickyTranslateY,
    'bottom fold finishes shifted up by -5svh'
  ).toBeCloseTo(-EXPECTED_PARALLAX_PX, 1)
})
