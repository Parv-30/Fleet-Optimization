import { useEffect, useRef } from 'react';

/**
 * useScrollReveal -- subtle scroll-triggered reveal, per
 * design-system/q-fleet-ai/MASTER.md > Motion (Scroll Reveal, subtle,
 * 300-400ms, small 8-16px y offset). Implemented with IntersectionObserver
 * + CSS transitions rather than gsap/ScrollTrigger since neither is an
 * installed dependency of this frontend -- same visual contract (fade + small
 * rise, play-once) without adding a new package for one effect.
 *
 * Respects prefers-reduced-motion: when reduced motion is requested, the
 * element is shown immediately in its final state, no animation class is
 * ever applied.
 */
export function useScrollReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Already revealed (e.g. React 18 StrictMode's mount->cleanup->mount
    // double-invoke in dev re-running this effect on the same node) --
    // nothing to do, and re-adding reveal-init would flicker it back out.
    if (el.classList.contains('reveal-visible')) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      el.classList.add('reveal-visible');
      return;
    }

    el.classList.add('reveal-init');

    const reveal = () => el.classList.add('reveal-visible');

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            reveal();
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -10% 0px' },
    );

    observer.observe(el);

    // Safety net: if a section is already in (or above) the viewport at
    // mount time and the observer's first callback is ever missed, don't
    // leave content permanently invisible.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      reveal();
    }

    // Ultimate fallback: browsers throttle/suspend IntersectionObserver
    // callbacks on a backgrounded/hidden tab, which would otherwise leave
    // this content invisible indefinitely. Never let motion polish break
    // content visibility -- force it in after a few seconds regardless.
    const fallbackTimer = window.setTimeout(reveal, 4000);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  return ref;
}
