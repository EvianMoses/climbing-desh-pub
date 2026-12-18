import type { ReactNode } from 'react';

interface Props {
  /** What opens the header: the menu, or a way back. */
  start: ReactNode;
  title: string;
  /** A small line under the title, written left to right: an email address. */
  address?: string;
  /** Buttons at the end. */
  children?: ReactNode;
}

/** The bar at the top of a page. It stays in place while the page scrolls under it. */
export function Header({ start, title, address, children }: Props) {
  return (
    <header className="topbar">
      {start}
      <div className="title">
        <h1>{title}</h1>
        {address && (
          <p className="muted one-line address" dir="ltr">
            {address}
          </p>
        )}
      </div>
      {children}
    </header>
  );
}
