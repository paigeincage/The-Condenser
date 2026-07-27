import { useLayoutEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

let bodyLockCount = 0;
let previousBodyOverflow = '';
const inertState = new Map<HTMLElement, { count: number; wasInert: boolean }>();

function lockBodyScroll() {
  if (bodyLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  bodyLockCount += 1;
}

function unlockBodyScroll(): number {
  bodyLockCount = Math.max(0, bodyLockCount - 1);
  if (bodyLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    previousBodyOverflow = '';
  }
  return bodyLockCount;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.tabIndex >= 0 &&
      element.getAttribute('aria-hidden') !== 'true' &&
      !element.hasAttribute('inert'),
  );
}

function makeOutsideContentInert(dialog: HTMLElement): () => void {
  const affected: HTMLElement[] = [];
  let activeBranch: HTMLElement = dialog;

  while (activeBranch.parentElement) {
    const parent = activeBranch.parentElement;
    for (const sibling of Array.from(parent.children)) {
      if (!(sibling instanceof HTMLElement) || sibling === activeBranch) continue;
      const current = inertState.get(sibling);
      if (current) {
        current.count += 1;
      } else {
        inertState.set(sibling, { count: 1, wasInert: sibling.inert === true });
        sibling.inert = true;
      }
      affected.push(sibling);
    }
    if (parent === document.body) break;
    activeBranch = parent;
  }

  return () => {
    for (const element of affected) {
      const current = inertState.get(element);
      if (!current) continue;
      current.count -= 1;
      if (current.count === 0) {
        element.inert = current.wasInert;
        inertState.delete(element);
      }
    }
  };
}

interface DialogFocusOptions {
  onClose: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Gives a mounted modal the expected keyboard and focus behavior.
 * The dialog element using this ref must have `tabIndex={-1}`.
 */
export function useDialogFocus<T extends HTMLElement = HTMLDivElement>({
  onClose,
  initialFocusRef,
}: DialogFocusOptions) {
  const dialogRef = useRef<T>(null);
  const onCloseRef = useRef(onClose);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const trigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockBodyScroll();
    const restoreOutsideContent = makeOutsideContentInert(dialog);

    const initialTarget =
      initialFocusRef?.current ?? getFocusableElements(dialog)[0] ?? dialog;
    initialTarget.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = getFocusableElements(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      restoreOutsideContent();
      const remainingLocks = unlockBodyScroll();
      if (remainingLocks === 0 && trigger?.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [initialFocusRef]);

  return dialogRef;
}
