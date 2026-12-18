// The timeline's movement (docs/SCREENS.md, T1). As the page scrolls, a bead slides along the rope and the
// rope behind it fills with color; cards glide in from the side and their rings fill as they enter
// the screen. Only transforms and opacity change, so it stays smooth on a phone.
// Without this hook, or with "reduce motion" on the phone, the timeline is complete and still.

import { useEffect, type RefObject } from 'react';

const EDGE = 180; // px from the edge of the screen over which a card finishes arriving
const TOPBAR = 70; // px at the top that the header covers

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export function useRope(timeline: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = timeline.current;
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rope = root.querySelector<HTMLElement>('.rope')!;
    const fill = root.querySelector<HTMLElement>('.rope-fill')!;
    const bead = root.querySelector<HTMLElement>('.rope-bead')!;
    root.dataset.moving = '';

    let frame = 0;
    let position: number | null = null;

    const draw = () => {
      frame = 0;
      const height = window.innerHeight;
      const room = document.documentElement.scrollHeight - height;
      const progress = room > 1 ? clamp(window.scrollY / room) : 1;

      // Measure everything first, then change styles: one layout per frame.
      const line = rope.getBoundingClientRect();
      const events = [...root.querySelectorAll<HTMLElement>('.event')].map((event) => ({
        event,
        box: event.getBoundingClientRect(),
        node: event.querySelector<HTMLElement>('.event-node')!.getBoundingClientRect(),
      }));

      // At the top of the page the bead is at the oldest workout; at the bottom, at the next one.
      const target = clamp(progress * height - line.top, 0, line.height);
      position ??= Math.max(0, target - 320);
      position += (target - position) * 0.16;
      if (Math.abs(target - position) < 0.5) position = target;
      fill.style.transform = `scaleY(${line.height > 0 ? position / line.height : 1})`;
      bead.style.transform = `translateY(${position}px)`;

      let current: HTMLElement | null = null;
      for (const { event, box, node } of events) {
        const reached = node.top + node.height / 2 - line.top <= position + 1;
        event.toggleAttribute('data-reached', reached);
        if (reached) current = event;

        const seen = clamp(Math.min(height - box.top, box.bottom - TOPBAR) / EDGE);
        const arrived = 1 - (1 - seen) ** 2;
        const card = event.querySelector<HTMLElement>('.event-card')!;
        card.style.opacity = String(0.2 + 0.8 * arrived);
        card.style.transform = arrived === 1 ? '' : `translateX(${-64 * (1 - arrived)}px) scale(${0.9 + 0.1 * arrived})`;
        const value = event.querySelector<SVGCircleElement>('.ring .value');
        if (value) value.style.strokeDashoffset = String(Number(value.getAttribute('stroke-dasharray')!.split(' ')[0]) * (1 - arrived));
      }
      for (const { event } of events) event.toggleAttribute('data-current', event === current);

      if (position !== target) request();
    };
    const request = () => {
      frame ||= requestAnimationFrame(draw);
    };

    // Covers "show more", older workouts being added, and the page growing below.
    const resized = new ResizeObserver(request);
    resized.observe(root);
    resized.observe(document.body);
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    request();
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', request);
    };
  }, [timeline]);
}
