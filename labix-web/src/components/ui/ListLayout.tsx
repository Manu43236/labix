import { ReactNode } from 'react';

interface Props {
  // Fixed region: page header + toolbar (with pagination). Stays put.
  head: ReactNode;
  // Scrolling region: the list/table body.
  children: ReactNode;
}

// List-page layout: header + toolbar + pagination stay fixed, only the list body
// scrolls internally (the page itself does not scroll). Non-list pages don't use
// this and keep normal document-style scrolling.
export function ListLayout({ head, children }: Props) {
  return (
    <div className="lx-list-layout">
      <div className="lx-list-head">{head}</div>
      <div className="lx-list-body">{children}</div>
    </div>
  );
}
