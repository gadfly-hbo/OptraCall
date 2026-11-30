import { useEffect, useRef, type ReactNode } from 'react';

/** Native modal reading surface, following the app's existing dialog pattern. */
export function ExternalReadDialog({ title, description, returnFocusTo, resetKey, onClose, children }: {
  title: string; description: string; returnFocusTo?: HTMLElement | null; resetKey?: number | string; onClose(): void; children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null), closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = returnFocusTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
    // One mounted dialog retains its original trigger while reading another chunk/reference.
  }, []);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog?.open && (document.activeElement === document.body || document.activeElement === dialog)) closeRef.current?.focus();
  }, [children]);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = 0; }, [resetKey]);
  return <dialog ref={dialogRef} className="external-read-dialog" aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header className="external-read-dialog-head"><div><h2>{title}</h2><p>{description}</p></div>
      <button ref={closeRef} type="button" className="secondary-button" aria-label="关闭对话框" onClick={onClose}>×</button>
    </header>
    <div ref={bodyRef} className="external-read-dialog-body" tabIndex={0} role="region" aria-label="正文与准确来源">{children}</div>
    <footer className="external-read-dialog-foot"><button type="button" className="secondary-button" onClick={onClose}>关闭</button></footer>
  </dialog>;
}
