// Whole-page messages: loading, and something that went wrong.

export function Loading() {
  return (
    <main className="page center">
      <p role="status" className="loading">
        טוען…
      </p>
    </main>
  );
}

interface ProblemProps {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}

export function Problem({ title, text, action, onAction }: ProblemProps) {
  return (
    <main className="page center">
      <section className="card glass clear" role="alert">
        <h1>{title}</h1>
        <p>{text}</p>
        <button type="button" className="button" onClick={onAction}>
          {action}
        </button>
      </section>
    </main>
  );
}
