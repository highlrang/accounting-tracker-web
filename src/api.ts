
import type {
  Settlement,
  SettlementSearchRequest,
  Customer,
  CustomerRequest,
  Payment,
  PaymentRequest,
  PaymentSearchRequest,
  PaymentDetail,
  PaymentMatchPreviewRequest,
  PaymentMatchPreviewResponse,
  ManualPaymentMatchRequest,
  PageResponse,
  ReceivablesResponse,
  MonthlyIncomeResponse,
  MonthlyOutgoResponse,
  DepositDiffResponse,
  Expense,
  ExpenseRequest,
  ExpenseSummary,
  ExpenseCategory,
  Loan,
  LoanRequest,
  LoanDetail,
  LoanRepayment,
  LoanRepaymentRequest,
} from './types';

const BASE_URL = import.meta.env.DEV
  ? import.meta.env.VITE_API_BASE_URL || ''
  : '';


// ========================================
// 공통 API 요청
// ========================================

async function apiFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {

  const headers = new Headers(options.headers);

  headers.set('Content-Type', 'application/json');

  headers.set(
    'X-App-Version',
    import.meta.env.VITE_APP_VERSION || '1.0.0'
  );

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {

    let message = `API 요청 실패 (${response.status})`;

    try {
      const error = await response.json();
      message = error.message || error.error || message;
    } catch {
      // JSON 응답이 아닌 경우 기본 메시지 사용
    }

    throw new Error(message);
  }

  return response;
}


function buildQuery(params: object): string {

  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {

    if (
      value !== undefined &&
      value !== null &&
      value !== ''
    ) {
      query.append(key, String(value));
    }
  });

  const result = query.toString();

  return result ? `?${result}` : '';
}


// ========================================
// 작업 내역 API
// ========================================

export async function fetchSettlements(
  params: SettlementSearchRequest = {}
): Promise<PageResponse<Settlement>> {

  const response = await apiFetch(
    `/api/account-items${buildQuery(params)}`
  );

  return response.json();
}


export async function fetchSettlement(
  id: number
): Promise<Settlement> {

  const response = await apiFetch(
    `/api/account-items/${id}`
  );

  return response.json();
}


function toSettlementRequest(
  settlement: Omit<Settlement, 'id'>
) {

  return {
    itemDate: settlement.itemDate,
    itemTime: settlement.itemTime
      ? (settlement.itemTime.length === 5
          ? `${settlement.itemTime}:00`
          : settlement.itemTime)
      : null,
    origin: settlement.origin,
    destination: settlement.destination,
    amount: settlement.amount,
    isPaid: settlement.isPaid,
    notes: settlement.notes ?? null,
    customerId: settlement.customerId ?? null,
  };
}


export async function addSettlement(
  settlement: Omit<Settlement, 'id'>
): Promise<Settlement> {

  const response = await apiFetch(
    '/api/account-items',
    {
      method: 'POST',
      body: JSON.stringify(
        toSettlementRequest(settlement)
      ),
    }
  );

  return response.json();
}


export async function addSettlements(
  settlements: Omit<Settlement, 'id'>[]
): Promise<Settlement[]> {

  const results: Settlement[] = [];

  for (const settlement of settlements) {
    results.push(
      await addSettlement(settlement)
    );
  }

  return results;
}


export async function updateSettlement(
  id: number,
  settlement: Omit<Settlement, 'id'>
): Promise<Settlement> {

  const response = await apiFetch(
    `/api/account-items/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(
        toSettlementRequest(settlement)
      ),
    }
  );

  return response.json();
}


export async function updateSettlementsStatus(
  ids: number[],
  isPaid: boolean
): Promise<void> {

  for (const id of ids) {

    const settlement = await fetchSettlement(id);

    await updateSettlement(id, {
      ...settlement,
      isPaid,
    });
  }
}


export async function deleteSettlement(
  id: number
): Promise<void> {

  await apiFetch(
    `/api/account-items/${id}`,
    {
      method: 'DELETE',
    }
  );
}


export async function deleteSettlements(
  ids: number[]
): Promise<void> {

  for (const id of ids) {
    await deleteSettlement(id);
  }
}


// ========================================
// 거래처 API
// ========================================

export async function fetchCustomers(
  keyword?: string
): Promise<Customer[]> {

  const response = await apiFetch(
    `/api/customers${buildQuery({ keyword })}`
  );

  return response.json();
}


export async function fetchCustomer(
  id: number
): Promise<Customer> {

  const response = await apiFetch(
    `/api/customers/${id}`
  );

  return response.json();
}


export async function addCustomer(
  request: CustomerRequest
): Promise<Customer> {

  const response = await apiFetch(
    '/api/customers',
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );

  return response.json();
}


export async function updateCustomer(
  id: number,
  request: CustomerRequest
): Promise<Customer> {

  const response = await apiFetch(
    `/api/customers/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(request),
    }
  );

  return response.json();
}


export async function deleteCustomer(
  id: number
): Promise<void> {

  await apiFetch(
    `/api/customers/${id}`,
    {
      method: 'DELETE',
    }
  );
}


// ========================================
// 입금 내역 API
// ========================================

export async function fetchPayments(
  params: PaymentSearchRequest = {}
): Promise<PageResponse<Payment>> {

  const response = await apiFetch(
    `/api/payments${buildQuery(params)}`
  );

  return response.json();
}


export async function fetchPayment(
  id: number
): Promise<PaymentDetail> {

  const response = await apiFetch(
    `/api/payments/${id}`
  );

  return response.json();
}


export async function fetchPaymentMatchPreview(
  request: PaymentMatchPreviewRequest,
  signal?: AbortSignal
): Promise<PaymentMatchPreviewResponse> {

  const response = await apiFetch(
    '/api/payments/match-preview',
    {
      method: 'POST',
      body: JSON.stringify(request),
      signal,
    }
  );

  return response.json();
}


export async function addPayment(
  request: PaymentRequest
): Promise<Payment> {

  const response = await apiFetch(
    '/api/payments',
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );

  return response.json();
}


export async function updatePayment(
  id: number,
  request: PaymentRequest
): Promise<Payment> {

  const response = await apiFetch(
    `/api/payments/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(request),
    }
  );

  return response.json();
}


export async function deletePayment(
  id: number
): Promise<void> {

  await apiFetch(
    `/api/payments/${id}`,
    {
      method: 'DELETE',
    }
  );
}


// ========================================
// 입금 매칭 API
// ========================================

export async function autoMatchPayment(
  id: number
): Promise<Payment> {

  const response = await apiFetch(
    `/api/payments/${id}/auto-match`,
    {
      method: 'POST',
    }
  );

  return response.json();
}


export async function manualMatchPayment(
  id: number,
  accountItemIds: number[]
): Promise<Payment> {

  const request: ManualPaymentMatchRequest = {
    accountItemIds,
  };

  const response = await apiFetch(
    `/api/payments/${id}/manual-match`,
    {
      method: 'POST',
      body: JSON.stringify(request),
    }
  );

  return response.json();
}


// 자동 매칭 "검토 필요" 해제
export async function resolveAmbiguousMatches(
  id: number
): Promise<Payment> {

  const response = await apiFetch(
    `/api/payments/${id}/matches/resolve`,
    { method: 'POST' }
  );

  return response.json();
}


export async function unmatchPayment(
  id: number
): Promise<Payment> {

  const response = await apiFetch(
    `/api/payments/${id}/matches`,
    {
      method: 'DELETE',
    }
  );

  return response.json();
}


export async function unmatchAccountItem(
  paymentId: number,
  accountItemId: number
): Promise<Payment> {

  const response = await apiFetch(
    `/api/payments/${paymentId}/matches/${accountItemId}`,
    {
      method: 'DELETE',
    }
  );

  return response.json();
}


// 거래처 자동 매칭 다시 하기
// unmatched: 가장 이른 미매칭 입금부터 / all: 전체
// 반환: 다시 맞춘 시작 날짜 (null 이면 미매칭 입금이 없어 할 일이 없었음)
export async function autoMatchCustomerPayments(
  customerId: number,
  scope: 'unmatched' | 'all' = 'unmatched'
): Promise<string | null> {

  const response = await apiFetch(
    `/api/payments/customers/${customerId}/auto-match?scope=${scope}`,
    {
      method: 'POST',
    }
  );

  const body = await response.json();

  return body.fromDate ?? null;
}


// ========================================
// 통계 API
// ========================================

export async function fetchReceivables(
  params: { customerId?: number; asOf?: string } = {}
): Promise<ReceivablesResponse> {

  const response = await apiFetch(
    `/api/statistics/receivables${buildQuery(params)}`
  );

  return response.json();
}


export async function fetchMonthlyIncome(
  params: { from: string; to: string; customerId?: number }
): Promise<MonthlyIncomeResponse> {

  const response = await apiFetch(
    `/api/statistics/monthly-income${buildQuery(params)}`
  );

  return response.json();
}


export async function fetchMonthlyOutgo(
  params: { from: string; to: string }
): Promise<MonthlyOutgoResponse> {

  const response = await apiFetch(
    `/api/statistics/monthly-outgo${buildQuery(params)}`
  );

  return response.json();
}


export async function fetchDepositDiffs(
  params: { startDate: string; endDate: string; customerId?: number }
): Promise<DepositDiffResponse> {

  const response = await apiFetch(
    `/api/statistics/deposit-diffs${buildQuery(params)}`
  );

  return response.json();
}


// ========================================
// 지출 API
// ========================================

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export async function fetchExpenses(
  params: { yearMonth: string; category?: ExpenseCategory; page?: number; size?: number }
): Promise<PageResponse<Expense>> {
  const response = await apiFetch(`/api/expenses${buildQuery(params)}`);
  return response.json();
}

export async function fetchExpenseSummary(
  yearMonth: string
): Promise<ExpenseSummary> {
  const response = await apiFetch(`/api/expenses/summary${buildQuery({ yearMonth })}`);
  return response.json();
}

export async function addExpense(request: ExpenseRequest): Promise<Expense> {
  const response = await apiFetch('/api/expenses', json('POST', request));
  return response.json();
}

export async function updateExpense(id: number, request: ExpenseRequest): Promise<Expense> {
  const response = await apiFetch(`/api/expenses/${id}`, json('PUT', request));
  return response.json();
}

export async function deleteExpense(id: number): Promise<void> {
  await apiFetch(`/api/expenses/${id}`, json('DELETE'));
}


// ========================================
// 대출 API
// ========================================

export async function fetchLoans(): Promise<Loan[]> {
  const response = await apiFetch('/api/loans');
  return response.json();
}

export async function fetchLoan(id: number): Promise<LoanDetail> {
  const response = await apiFetch(`/api/loans/${id}`);
  return response.json();
}

export async function addLoan(request: LoanRequest): Promise<Loan> {
  const response = await apiFetch('/api/loans', json('POST', request));
  return response.json();
}

export async function updateLoan(id: number, request: LoanRequest): Promise<Loan> {
  const response = await apiFetch(`/api/loans/${id}`, json('PUT', request));
  return response.json();
}

export async function deleteLoan(id: number): Promise<void> {
  await apiFetch(`/api/loans/${id}`, json('DELETE'));
}

export async function addLoanRepayment(
  loanId: number,
  request: LoanRepaymentRequest
): Promise<LoanRepayment> {
  const response = await apiFetch(`/api/loans/${loanId}/repayments`, json('POST', request));
  return response.json();
}

export async function updateLoanRepayment(
  loanId: number,
  repaymentId: number,
  request: LoanRepaymentRequest
): Promise<LoanRepayment> {
  const response = await apiFetch(
    `/api/loans/${loanId}/repayments/${repaymentId}`,
    json('PUT', request)
  );
  return response.json();
}

export async function deleteLoanRepayment(
  loanId: number,
  repaymentId: number
): Promise<void> {
  await apiFetch(`/api/loans/${loanId}/repayments/${repaymentId}`, json('DELETE'));
}
