import { useState } from 'react';

interface Props {
  label: string;
  question: string;
  /** The button that does it, for example "מחיקה". */
  action: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
}

/** A button for something that cannot be undone: the first tap asks, the second does it. */
export function ConfirmButton({ label, question, action, onConfirm, disabled, className = 'button quiet' }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="ask" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div className="row">
        <button
          type="button"
          className="button small danger"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {action}
        </button>
        <button type="button" className="button small quiet" autoFocus onClick={() => setAsking(false)}>
          ביטול
        </button>
      </div>
    </div>
  );
}
