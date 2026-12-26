import type { MonthlyOutgoRow } from '../types';

// ========================================
// 통계 화면 공통: 남은 돈 = 입금 − 지출 − 대출 상환 (체크한 것만)
// ========================================

export type OutKey = 'expense' | 'loan';
export type OutState = Record<OutKey, boolean>;

const OUT_STORAGE_KEY = 'statistics-out-items';

export const OUT_ITEMS: {
  key: OutKey;
  label: string;
  amount: (row: MonthlyOutgoRow) => number;
}[] = [
  { key: 'expense', label: '지출', amount: r => r.expenseAmount },
  // 통장에서 나간 상환액 전체 (원금·이자를 나누지 않은 상환도 포함)
  {
    key: 'loan',
    label: '대출 상환',
    amount: r => r.interestAmount + r.principalAmount + r.reviewAmount
  }
];

export const readOutState = (): OutState => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(OUT_STORAGE_KEY) ?? '{}');
    return { expense: saved?.expense !== false, loan: saved?.loan !== false };
  } catch {
    return { expense: true, loan: true };
  }
};

export const saveOutState = (state: OutState): void => {
  try {
    window.localStorage.setItem(OUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 저장하지 못해도 화면은 그대로 쓸 수 있다
  }
};

// ========================================
// 월 계산 (yyyy-MM)
// ========================================

export const currentMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export const isMonth = (value: string | null | undefined): value is string =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '');

export const addMonths = (month: string, diff: number): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + diff, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const lastDayOf = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

export const monthLabel = (month: string): string =>
  `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`;

// ========================================
// 표시
// ========================================

const num = (n: number): string => Math.round(n).toLocaleString('ko-KR');
export const won = (n: number): string => `${num(n)}원`;
export const minusWon = (n: number): string => (n > 0 ? `-${num(n)}원` : '0원');

export const shortDate = (iso: string): string =>
  `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

export const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '통계를 불러오지 못했습니다.';
