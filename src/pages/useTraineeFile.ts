import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TraineeRecord, WorkoutRecord } from '../data/records.ts';
import { watchTimeline, watchTrainee, watchWorkout, type LiveTimeline } from '../data/watch.ts';
import { TIMELINE_PAGE_SIZE } from '../data/workouts.ts';
import { db } from '../firebase.ts';

const positions = () =>
  new Map(
    [...document.querySelectorAll('.event')].map((e) => [e, e.getBoundingClientRect().top + window.scrollY]),
  );

/**
 * Everything a trainee's page shows, live, for the trainee (T1) and for a coach (C2).
 * The page opens on the next workout, with the history above it: put `next` on that part.
 */
export function useTraineeFile(email: string) {
  // undefined: not loaded yet. null: does not exist.
  const [trainee, setTrainee] = useState<TraineeRecord | null>();
  const [open, setOpen] = useState<WorkoutRecord | null>();
  const [timeline, setTimeline] = useState<LiveTimeline>();
  const [count, setCount] = useState(TIMELINE_PAGE_SIZE);
  const [broken, setBroken] = useState(false);

  const fail = (error: Error) => {
    console.error(error);
    setBroken(true);
  };

  useEffect(() => watchTrainee(db, email, setTrainee, fail), [email]);
  // Where each workout stood before the timeline changed, from the top of the page.
  const before = useRef(new Map<Element, number>());
  useEffect(() => {
    const show = (latest: LiveTimeline) => {
      before.current = positions();
      setTimeline(latest);
    };
    return watchTimeline(db, email, count, show, fail);
  }, [email, count]);

  const openId = trainee === undefined ? undefined : (trainee?.openWorkoutId ?? null);
  useEffect(() => {
    if (openId === undefined) return;
    if (openId === null) {
      setOpen(null);
      return;
    }
    return watchWorkout(db, email, openId, setOpen, fail);
  }, [email, openId]);

  const ready = trainee !== undefined && timeline !== undefined && open !== undefined;

  // Place the page on the next workout, again if more of the history arrives a moment later (the
  // device may have had only part of it), but never once the person has started moving around.
  const oldest = timeline?.done[0]?.id;
  const touched = useRef(false);
  useEffect(() => {
    const touch = () => {
      touched.current = true;
    };
    const signs = ['pointerdown', 'wheel', 'keydown'] as const;
    signs.forEach((sign) => window.addEventListener(sign, touch, { passive: true }));
    return () => signs.forEach((sign) => window.removeEventListener(sign, touch));
  }, []);
  const next = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ready || touched.current || !next.current) return;
    const tall = next.current.offsetHeight > window.innerHeight - 100;
    next.current.scrollIntoView({ block: tall ? 'start' : 'end' });
  }, [ready, oldest]);

  // Older workouts are added at the top, sometimes in two parts: first what the device has, then
  // the rest. Each time, keep what the person is looking at in place. (styles.css turns off the
  // browser's own correction, which not every phone has.)
  useLayoutEffect(() => {
    if (!touched.current) return;
    for (const [event, top] of positions()) {
      const was = before.current.get(event);
      if (was === undefined) continue;
      window.scrollBy(0, top - was);
      return;
    }
  }, [oldest]);

  return {
    trainee,
    timeline,
    // Right after confirming, the open workout may still be on its way out: it is already done.
    open: open?.status === 'open' ? open : null,
    ready,
    broken: broken || trainee === null,
    next,
    showOlder: () => setCount(count + TIMELINE_PAGE_SIZE),
  };
}
