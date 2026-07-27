// @vitest-environment jsdom

import { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useDialogFocus } from './useDialogFocus';

function TestDialog({ onClose }: { onClose: () => void }) {
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>({ onClose, initialFocusRef });

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" tabIndex={-1}>
      <button ref={initialFocusRef} type="button">
        First action
      </button>
      <button type="button">Last action</button>
    </div>
  );
}

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      {open && <TestDialog onClose={() => setOpen(false)} />}
    </>
  );
}

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

describe('useDialogFocus', () => {
  it('focuses the requested control and traps forward and reverse Tab navigation', () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    const first = screen.getByRole('button', { name: 'First action' });
    const last = screen.getByRole('button', { name: 'Last action' });
    expect(document.activeElement).toBe(first);
    expect(document.body.style.overflow).toBe('hidden');
    expect(trigger.inert).toBe(true);

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('closes on Escape, restores body scrolling, and returns focus to the trigger', () => {
    document.body.style.overflow = 'auto';
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
    expect(trigger.inert).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});
