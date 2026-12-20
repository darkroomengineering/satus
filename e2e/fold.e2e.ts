import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

interface FoldState {
  scrollY: number
  overlayOpacity: string
  overlayComputedOpacity: number
  stickyTransform: string
  stickyComputedTransform: string
}

async function readFoldState(page: Page, id: string): Promise<FoldState> {
  return page.locator(`#${id}`).evaluate((root) => {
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
}

test('Fold top and bottom scrub overlay opacity and sticky transform with scroll', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/fold')
  await page.waitForLoadState('load')

  await expect(page.locator('#fold-top')).toBeVisible()
  await expect(page.locator('#fold-bottom')).toBeVisible()

  // Wait for useRect / useWindowSize effects to settle after mount.
  await page.waitForTimeout(300)

  const topSamples: FoldState[] = [await readFoldState(page, 'fold-top')]
  const bottomSamples: FoldState[] = [await readFoldState(page, 'fold-bottom')]

  await page.mouse.move(720, 450)
  for (let i = 0; i < 24; i++) {
    await page.mouse.wheel(0, 250)
    await page.waitForTimeout(150)
    topSamples.push(await readFoldState(page, 'fold-top'))
    bottomSamples.push(await readFoldState(page, 'fold-bottom'))
  }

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
    topSamples.some((s) => s.overlayOpacity !== ''),
    'top fold sets inline overlay opacity'
  ).toBe(true)
  expect(
    topSamples.some((s) => s.stickyTransform !== ''),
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
    topSamples.some(
      (s) => s.overlayComputedOpacity > 0 && s.overlayComputedOpacity < 1
    ),
    'top fold passes through intermediate opacity values'
  ).toBe(true)
  expect(
    topSamples[0]?.overlayComputedOpacity,
    'top fold starts veiled before scrolling into it'
  ).toBe(1)
  expect(
    topSamples.at(-1)?.overlayComputedOpacity,
    'top fold finishes unveiled after scrolling past it'
  ).toBe(0)

  // Bottom fold: starts clear + 0svh, scrubs mid-range, ends opaque + shifted up (-5svh).
  const bottomOpacities = new Set(bottomSamples.map((s) => s.overlayOpacity))
  const bottomTransforms = new Set(bottomSamples.map((s) => s.stickyTransform))
  expect(
    bottomSamples.some((s) => s.overlayOpacity !== ''),
    'bottom fold sets inline overlay opacity'
  ).toBe(true)
  expect(
    bottomSamples.some((s) => s.stickyTransform !== ''),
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
    bottomSamples.some(
      (s) => s.overlayComputedOpacity > 0 && s.overlayComputedOpacity < 1
    ),
    'bottom fold passes through intermediate opacity values'
  ).toBe(true)
  expect(
    bottomSamples[0]?.overlayComputedOpacity,
    'bottom fold starts unveiled before scrolling into it'
  ).toBe(0)
  expect(
    bottomSamples.at(-1)?.overlayComputedOpacity,
    'bottom fold finishes veiled after scrolling past it'
  ).toBe(1)
})
