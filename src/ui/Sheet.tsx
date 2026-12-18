import { useEffect, useRef, useState, type ReactNode } from 'react';

const DRAWER_MS = 240; // the closing time in styles.css

interface PanelProps {
  className: string;
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel over the page. Escape, the phone's back button, or a tap outside it, closes it. */
function Panel({ className, label, onClose, children }: PanelProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden'; // the page behind stays put
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      // React also reports these two for a panel opened from inside this one: only our own count.
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose(); // some phones close it without asking first
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        const outside =
          e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right;
        if (outside) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

interface SheetProps {
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** A glass panel at the bottom of the screen, for one task. */
export function Sheet({ label, onClose, children }: SheetProps) {
  return (
    <Panel className="sheet glass clear" label={label} onClose={onClose}>
      <div className="sheet-content">{children}</div>
    </Panel>
  );
}

interface DrawerProps {
  label: string;
  onClose: () => void;
  /** Gets `close`, which slides the drawer out before it is gone. */
  children: (close: () => void) => ReactNode;
}

/** The app's side menu: slides in from the right, where its button is. */
export function Drawer({ label, onClose, children }: DrawerProps) {
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, DRAWER_MS);
    return () => clearTimeout(timer);
    // `onClose` may be a new function on every render: the slide must not start over.
  }, [closing]);

  const close = () => setClosing(true);
  return (
    <Panel className={closing ? 'drawer closing' : 'drawer'} label={label} onClose={close}>
      <div className="drawer-content">{children(close)}</div>
    </Panel>
  );
}
