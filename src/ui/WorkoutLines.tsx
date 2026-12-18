/** A workout's full text, a line per exercise. */
export function WorkoutLines({ text }: { text: string }) {
  return (
    <ul className="lines">
      {text
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line, i) => (
          <li key={i}>{line}</li>
        ))}
    </ul>
  );
}
