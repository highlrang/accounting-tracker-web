import { useState } from 'react';

import { notify } from '../components/feedback';

// 대출 화면 공통 도구

export const won = (n: number): string => `${Math.round(n).toLocaleString('ko-KR')}원`;

export const today = (): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const getErrorMessage = (e: unknown): string =>
  e instanceof Error ? e.message : '처리 중 오류가 발생했습니다.';

export const toStr = (v: number | null | undefined): string =>
  v == null ? '' : String(Math.round(v));

// 저장·삭제처럼 한 번에 하나만 실행하고, 실패하면 알려주는 작업
export const useAction = () => {
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      notify(getErrorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return { busy, run };
};
