
// 운행 수금 상태
// PAID: 입금이 연결됐거나, 입금 없이 직접 수금 완료로 표시한 운행
export type PaymentStatus =
  | 'UNPAID'
  | 'PAID';

// 입금 매칭 상태
export type PaymentMatchStatus =
  | 'UNMATCHED'
  | 'PARTIALLY_MATCHED'
  | 'MATCHED';

// 입금 매칭 방식
export type PaymentMatchType =
  | 'AUTO'
  | 'AUTO_AMBIGUOUS'
  | 'MANUAL';

// 작업 내역
export interface Settlement {
  id: number;
  itemDate: string;
  itemTime?: string | null;
  origin: string;
  destination: string;
  amount: number;
  isPaid: boolean;
  notes?: string | null;
  createdAt?: string;
  isDeleted?: boolean;

  customerId?: number | null;
  customerName?: string | null;
  paymentId?: number | null;
  paymentStatus?: PaymentStatus;
  matchType?: PaymentMatchType | null;

  // 서버 계산 값: 부가세 포함 − 산재보험료 = 예상 입금액
  vatAmount?: number | null;
  insuranceAmount?: number | null;
  expectedDepositAmount?: number | null;
  expectedDepositMaxAmount?: number | null;
}

// 작업 검색 조건
export interface SettlementSearchRequest {
  startDate?: string;
  endDate?: string;
  keyword?: string;
  isPaid?: boolean;
  isDeleted?: boolean;
  customerId?: number;
  paymentStatus?: PaymentStatus;
  page?: number;
  size?: number;
  sort?: string;
}

// 거래처
export interface Customer {
  id: number;
  name: string;
  notes: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string | null;
}

// 거래처 등록 및 수정
export interface CustomerRequest {
  name: string;
  notes?: string | null;
}

// ========================================
// 통계
// ========================================

export interface ReceivableByCustomer {
  customerId: number;
  customerName: string;
  count: number;
  expectedAmount: number;
  oldestItemDate: string;
}

export interface ReceivablesResponse {
  asOf: string;
  totalCount: number;
  totalExpectedAmount: number;
  oldestItemDate: string | null;
  customers: ReceivableByCustomer[];
}

export interface MonthlyIncomeRow {
  month: string;
  workCount: number;
  supplyAmount: number;
  vatAmount: number;
  insuranceAmount: number;
  expectedDepositAmount: number;
  receivedAmount: number;
  paymentCount: number;
}

export interface MonthlyIncomeResponse {
  rows: MonthlyIncomeRow[];
  total: MonthlyIncomeRow;
}

// 월별 나간 돈 (지출·대출 상환)
export interface MonthlyOutgoRow {
  month: string;
  expenseAmount: number;
  interestAmount: number;
  principalAmount: number;
  // 원금·이자를 아직 나누지 않은 상환 (합계에 들어가지 않음)
  reviewCount: number;
  reviewAmount: number;
}

export interface MonthlyOutgoResponse {
  rows: MonthlyOutgoRow[];
}

export type DepositDiffFlag =
  | 'NORMAL'
  | 'LESS'
  | 'MORE'
  | 'UNMATCHED';

export interface DepositDiffRow {
  paymentId: number;
  paymentDate: string;
  customerName: string;
  amount: number;
  itemCount: number;
  expectedAmount: number;
  diffAmount: number;
  diffPerItem: number | null;
  unmatchedAmount: number;
  flag: DepositDiffFlag;
}

export interface DepositDiffResponse {
  rows: DepositDiffRow[];
  totalAmount: number;
  totalExpectedAmount: number;
  totalDiffAmount: number;
}

// 입금 내역
export interface Payment {
  id: number;
  customerId: number;
  customerName: string;
  paymentDate: string;
  amount: number;
  notes: string | null;

  matchedAmount: number;
  unmatchedAmount: number;
  matchedCount: number;
  matchStatus: PaymentMatchStatus;

  isDeleted: boolean;
  createdAt: string;
  updatedAt: string | null;
}

// 입금 등록 및 수정
export interface PaymentRequest {
  customerId: number;
  paymentDate: string;
  amount: number;
  notes?: string | null;
  // 미리보기에서 확인한 작업 id
  // undefined: 서버 자동 매칭
  accountItemIds?: number[];
}

// 입금 매칭 미리보기 요청
export interface PaymentMatchPreviewRequest {
  customerId: number;
  paymentDate: string;
  amount: number;
  paymentId?: number;
}

export type PaymentMatchPreviewStatus =
  | 'MATCHED'
  | 'AMBIGUOUS'
  | 'NO_CANDIDATES'
  | 'TOO_MANY_CANDIDATES'
  | 'NO_COMBINATION';

export interface PaymentMatchPreviewItem {
  accountItemId: number;
  itemDate: string;
  itemTime?: string | null;
  origin: string;
  destination: string;
  amount: number;
  matchedAmount: number;
}

export interface PaymentMatchPreviewOption {
  items: PaymentMatchPreviewItem[];
  totalAmount: number;
}

export interface PaymentMatchPreviewResponse {
  status: PaymentMatchPreviewStatus;
  candidateCount: number;
  maxCandidates: number;
  options: PaymentMatchPreviewOption[];
}

// 입금 검색 조건
export interface PaymentSearchRequest {
  startDate?: string;
  endDate?: string;
  customerId?: number;
  keyword?: string;
  matchStatus?: PaymentMatchStatus;
  page?: number;
  size?: number;
  sort?: string;
}

// 입금과 작업의 매칭 정보
export interface PaymentMatch {
  id: number;
  paymentId: number;
  accountItemId: number;
  itemDate: string;
  itemTime?: string | null;
  origin: string;
  destination: string | null;
  amount?: number;
  matchedAmount: number;
  matchType: PaymentMatchType;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

// 입금 상세 조회
export interface PaymentDetail {
  payment: Payment;
  matches: PaymentMatch[];
}

// 수동 매칭 요청
export interface ManualPaymentMatchRequest {
  accountItemIds: number[];
}

// 공통 페이징 응답
export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isLast: boolean;
}

// 작업 수금 상태 표시명
export const PAYMENT_STATUS_LABELS: Record<
  PaymentStatus,
  string
> = {
  UNPAID: '미수금',
  PAID: '수금 완료',
};

// 입금 매칭 상태 표시명
export const PAYMENT_MATCH_STATUS_LABELS: Record<
  PaymentMatchStatus,
  string
> = {
  UNMATCHED: '미매칭',
  PARTIALLY_MATCHED: '부분 매칭',
  MATCHED: '매칭 완료',
};

// 매칭 방식 표시명
export const PAYMENT_MATCH_TYPE_LABELS: Record<
  PaymentMatchType,
  string
> = {
  AUTO: '자동 매칭',
  AUTO_AMBIGUOUS: '자동 매칭',
  MANUAL: '직접 확인',
};

// 기존 데이터 호환용 수금 상태 반환
export function getPaymentStatus(
  settlement: Settlement
): PaymentStatus {
  return (
    settlement.paymentStatus ??
    (settlement.isPaid || settlement.paymentId != null ? 'PAID' : 'UNPAID')
  );
}

// 모호한 자동 매칭 안내 문구
export const AMBIGUOUS_MATCH_MESSAGE =
  '같은 금액의 다른 작업이 있어 작업일 순으로 자동 매칭됨. 확인해 주세요.';

// 시간 표시 (HH:mm:ss -> HH:mm)
export const formatItemTime = (
  time?: string | null
): string => (time ? time.substring(0, 5) : '');

// ========================================
// 지출
// ========================================

export type ExpenseCategory =
  | 'FUEL'
  | 'TOLL'
  | 'MAINTENANCE'
  | 'INSURANCE'
  | 'MEAL'
  | 'ETC';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  FUEL: '주유',
  TOLL: '통행료',
  MAINTENANCE: '정비·수리',
  INSURANCE: '보험',
  MEAL: '식비',
  ETC: '기타'
};

export const EXPENSE_CATEGORIES = Object.keys(
  EXPENSE_CATEGORY_LABELS
) as ExpenseCategory[];

export interface Expense {
  id: number;
  expenseDate: string;
  category: ExpenseCategory;
  amount: number;
  memo: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface ExpenseRequest {
  expenseDate: string;
  category: ExpenseCategory;
  amount: number;
  memo?: string | null;
}

export interface ExpenseSummary {
  yearMonth: string;
  totalAmount: number;
  count: number;
  byCategory: { category: ExpenseCategory; amount: number; count: number }[];
}

// ========================================
// 대출
// ========================================

export interface Loan {
  id: number;
  name: string;
  lender: string | null;
  principalAmount: number;
  interestRate: number | null;
  monthlyPayment: number | null;
  startDate: string | null;
  maturityDate: string | null;
  memo: string | null;
  totalRepaid: number;
  repaidPrincipal: number;
  remainingPrincipal: number;
  totalInterest: number;
  repaymentCount: number;
  needsReviewCount: number;
  lastRepaymentDate: string | null;
  createdAt: string;
}

export interface LoanRequest {
  name: string;
  lender?: string | null;
  principalAmount: number;
  interestRate?: number | null;
  monthlyPayment?: number | null;
  startDate?: string | null;
  maturityDate?: string | null;
  memo?: string | null;
}

export interface LoanRepayment {
  id: number;
  loanId: number;
  repaymentDate: string;
  amount: number;
  principalAmount: number | null;
  interestAmount: number | null;
  needsReview: boolean;
  memo: string | null;
}

export interface LoanRepaymentRequest {
  repaymentDate: string;
  amount: number;
  principalAmount?: number | null;
  interestAmount?: number | null;
  memo?: string | null;
}

export interface LoanDetail {
  loan: Loan;
  repayments: LoanRepayment[];
}
