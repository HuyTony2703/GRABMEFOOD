import { useLayoutEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "../catalog/catalogPage";
import { SiteIcon } from "../SiteIcon";

export function InlineConfirmation({ locale, message, confirmLabel, cancelLabel, busy, feedback, onConfirm, onCancel }: {
  locale: Locale;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  busy: boolean;
  feedback?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const messageId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const modal = dialog.current;
    if (modal && !modal.open) {
      if (typeof modal.showModal === "function") modal.showModal();
      else modal.open = true;
    }
    cancel.current?.focus();
    return () => {
      const restoreFocus = modal?.contains(document.activeElement) || document.activeElement === document.body;
      if (modal?.open) {
        if (typeof modal.close === "function") modal.close();
        else modal.open = false;
      }
      if (restoreFocus && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return createPortal(<dialog ref={dialog} className="confirmation-backdrop" role="dialog" aria-modal="true"
    aria-labelledby={messageId} aria-busy={busy}
    onClick={event => { if (event.target === event.currentTarget && !busy) onCancel(); }}
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <div className="confirm-modal__card">
      <button type="button" className="confirm-modal__close" disabled={busy}
        aria-label={locale === "en" ? "Close" : "Đóng"} onClick={onCancel}><SiteIcon name="close" /></button>
      <p id={messageId}>{message}</p>
      {feedback && <p className="confirm-modal__feedback" role="alert">{feedback}</p>}
      <div className="confirm-modal__actions">
        <button type="button" ref={cancel} disabled={busy} onClick={onCancel}>{cancelLabel}</button>
        <button type="button" className="button-danger" disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </div>
  </dialog>, document.body);
}
