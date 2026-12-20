import { Wrapper } from '@/components/layout/wrapper'
import { Fold } from '@/components/ui/fold'
import { generatePageMetadata } from '@/utils/metadata'

// Not site content: noindex here, and `/fold` sits in `RESERVED_PATHS`
// (lib/seo/routes.ts) so it never reaches the sitemap or `/ai`. Same contract
// as `/sanity` and `/webgl`.
export const metadata = generatePageMetadata({
  title: 'Fold',
  description:
    'A worked example of Fold top and bottom sticky reveal sections driven by scroll progress.',
  url: '/fold',
  noIndex: true,
})

/**
 * Worked example of `<Fold type="top">` and `<Fold type="bottom">` placed
 * between taller opaque sections. As adjacent sections slide past, each fold
 * stays sticky while its overlay opacity and vertical parallax offset scrub
 * with scroll progress.
 */
export default function FoldExamplePage() {
  return (
    <Wrapper>
      <section className="relative z-1 flex min-h-[150svh] flex-col justify-center bg-primary dr-px-120 font-mono text-secondary">
        <h1 className="dr-mb-16 font-display dr-text-49 leading-[1.15]">
          Fold
        </h1>
        <p className="dr-max-w-560 dr-text-16 leading-[1.5]">
          Each fold pins its content with CSS sticky while an adjacent section
          slides past. Scroll progress scrubs the overlay opacity and a subtle
          vertical parallax transform.
        </p>
      </section>

      <Fold id="fold-top" type="top">
        <section className="flex min-h-svh flex-col justify-center bg-secondary dr-px-120 font-mono text-primary">
          <h2 className="dr-mb-16 font-display dr-text-28 leading-[1.15]">
            Top fold
          </h2>
          <p className="dr-max-w-560 dr-text-16 leading-[1.5]">
            Reveals from behind the intro section as you scroll down, fading its
            overlay from 1 to 0 and easing its sticky offset from 5svh to 0.
          </p>
        </section>
      </Fold>

      <section className="relative z-1 flex min-h-[150svh] flex-col justify-center bg-primary dr-px-120 font-mono text-secondary">
        <h2 className="dr-mb-16 font-display dr-text-28 leading-[1.15]">
          Between folds
        </h2>
        <p className="dr-max-w-560 dr-text-16 leading-[1.5]">
          Full-height spacer separating the top fold from the bottom fold so
          each scroll range completes independently.
        </p>
      </section>

      <Fold id="fold-bottom" type="bottom">
        <section className="flex min-h-svh flex-col justify-center bg-secondary dr-px-120 font-mono text-primary">
          <h2 className="dr-mb-16 font-display dr-text-28 leading-[1.15]">
            Bottom fold
          </h2>
          <p className="dr-max-w-560 dr-text-16 leading-[1.5]">
            Sticks at the bottom as the closing section slides over it, fading
            its overlay from 0 to 1 and easing its sticky offset from 0 to
            -5svh.
          </p>
        </section>
      </Fold>

      <section className="relative z-1 flex min-h-[150svh] flex-col justify-center bg-primary dr-px-120 font-mono text-secondary">
        <h2 className="dr-mb-16 font-display dr-text-28 leading-[1.15]">
          After folds
        </h2>
        <p className="dr-max-w-560 dr-text-16 leading-[1.5]">
          Closing section that covers the bottom fold through the end of its
          scroll range.
        </p>
      </section>
    </Wrapper>
  )
}
