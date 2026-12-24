import { workoutLines } from '../domain/feedback.ts';

/** A workout's full text, a line per exercise. */
export function WorkoutLines({ text }: { text: string }) {
  return (
    <ul className="lines">
      {workoutLines(text).map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}
