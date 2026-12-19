import { useEffect, useState } from 'react';
import './feedback.css';

// ========================================
// 브라우저 alert / confirm 대체 (토스트 + 확인 대화상자)
// ========================================

type Tone = 'info' | 'success' | 'error';

interface Toast {
  id: number;
  message: string;
  tone: Tone;
}

interface ConfirmOptions {
  title?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

interface ConfirmRequest extends ConfirmOptions {
  message: string;
  resolve: (value: boolean) => void;
}

let toasts: Toast[] = [];
let confirmRequest: ConfirmRequest | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach(listener => listener());

const guessTone = (message: string): Tone =>
  /실패|오류|없습니다|없어|할 수 없|초과|입력해|선택해|늦을 수/.test(message)
    ? 'error'
    : 'info';

// alert 대신 사용. 몇 초 뒤 자동으로 사라진다.
export function notify(message: string, tone?: Tone): void {

  const toast: Toast = {
    id: nextId++,
    message,
    tone: tone ?? guessTone(message)
  };

  toasts = [...toasts, toast].slice(-3);
  emit();

  window.setTimeout(() => {
    toasts = toasts.filter(t => t.id !== toast.id);
    emit();
  }, toast.tone === 'error' ? 5000 : 3000);
}

// window.confirm 대신 사용. await 로 결과를 받는다.
export function confirmDialog(
  message: string,
  options: ConfirmOptions = {}
): Promise<boolean> {

  // 이전 요청이 남아 있으면 취소 처리
  confirmRequest?.resolve(false);

  return new Promise(resolve => {
    confirmRequest = { message, resolve, ...options };
    emit();
  });
}

const closeConfirm = (value: boolean) => {
  confirmRequest?.resolve(value);
  confirmRequest = null;
  emit();
};

export function FeedbackHost() {

  const [, setVersion] = useState(0);

  useEffect(() => {
    const listener = () => setVersion(v => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!confirmRequest) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const request = confirmRequest;

  return (
    <>
      <div className="toast-stack" aria-live="polite">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`toast toast-${toast.tone}`}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            onClick={() => {
              toasts = toasts.filter(t => t.id !== toast.id);
              emit();
            }}
          >
            {toast.message}
          </div>
        ))}
      </div>

      {request && (
        <div
          className="confirm-overlay"
          onClick={() => closeConfirm(false)}
        >
          <div
            className="confirm-box"
            role="alertdialog"
            aria-modal="true"
            onClick={e => e.stopPropagation()}
          >
            {request.title && <h3>{request.title}</h3>}
            <p>{request.message}</p>
            <div className="confirm-actions">
              <button
                type="button"
                className="button-secondary"
                onClick={() => closeConfirm(false)}
              >
                {request.cancelText ?? '취소'}
              </button>
              <button
                type="button"
                className={request.danger ? 'button-danger' : 'button-primary'}
                autoFocus
                onClick={() => closeConfirm(true)}
              >
                {request.confirmText ?? '확인'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
