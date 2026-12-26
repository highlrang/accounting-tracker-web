
import { useState, useEffect, useCallback, useRef } from 'react';

import '../App.css';
import '../components/Form.css';

import Modal from '../components/Modal';
import SearchPanel from '../components/SearchPanel';
import ReceivableSummary from '../components/ReceivableSummary';
import Pagination from '../components/Pagination';
import CustomerSelect from '../components/CustomerSelect';

import {
  fetchCustomers,
  fetchPayments,
  fetchPayment,
  fetchSettlements,
  addPayment,
  updatePayment,
  deletePayment,
  fetchPaymentMatchPreview,
  manualMatchPayment,
  resolveAmbiguousMatches,
  unmatchPayment,
  unmatchAccountItem
} from '../api';

import type {
  Customer,
  Payment,
  PaymentRequest,
  PaymentDetail,
  PaymentMatchStatus,
  PaymentMatchPreviewResponse,
  Settlement
} from '../types';

import {
  PAYMENT_MATCH_STATUS_LABELS,
  PAYMENT_MATCH_TYPE_LABELS,
  formatItemTime,
  getPaymentStatus
} from '../types';

import AmbiguousBadge from '../components/AmbiguousBadge';
import { notify, confirmDialog } from '../components/feedback';

const ITEMS_PER_PAGE = 10;

interface PaymentFilters {
  startDate: string;
  endDate: string;
  customerId: string;
  keyword: string;
  matchStatus: PaymentMatchStatus | '';
}

interface PaymentFormData {
  customerId: string;
  paymentDate: string;
  amount: string;
  notes: string;
}

const EMPTY_FILTERS: PaymentFilters = {
  startDate: '',
  endDate: '',
  customerId: '',
  keyword: '',
  matchStatus: ''
};

const getToday = (): string => {

  const date = new Date();

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    date.getDate()
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getEmptyForm = (): PaymentFormData => ({
  customerId: '',
  paymentDate: getToday(),
  amount: '',
  notes: ''
});

const formatAmount = (amount: number): string =>
  `${amount.toLocaleString('ko-KR', {
    maximumFractionDigits: 2
  })}원`;

// 운행의 예상 입금액(부가세 포함, 산재보험료 차감). 서버 값이 없으면 공급가 사용
const getExpectedDeposit = (item: Settlement): number =>
  item.expectedDepositAmount ?? item.amount;

const toCents = (amount: number): number =>
  Math.round(amount * 100);

const STATUS_PILL_CLASS: Record<PaymentMatchStatus, string> = {
  UNMATCHED: 'pill pill-danger',
  PARTIALLY_MATCHED: 'pill pill-warning',
  MATCHED: 'pill pill-success',
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error
    ? error.message
    : '처리 중 오류가 발생했습니다.';

function PaymentPage() {

  const [customers, setCustomers] =
    useState<Customer[]>([]);

  const [payments, setPayments] =
    useState<Payment[]>([]);

  const [tempFilters, setTempFilters] =
    useState<PaymentFilters>({
      ...EMPTY_FILTERS
    });

  const [filters, setFilters] =
    useState<PaymentFilters>({
      ...EMPTY_FILTERS
    });

  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [errorMessage, setErrorMessage] =
    useState('');

  const [customerError, setCustomerError] =
    useState('');

  const [isFormOpen, setIsFormOpen] =
    useState(false);

  const [editingPayment, setEditingPayment] =
    useState<Payment | null>(null);

  const [form, setForm] =
    useState<PaymentFormData>(getEmptyForm);

  const [detail, setDetail] =
    useState<PaymentDetail | null>(null);

  const [isDetailOpen, setIsDetailOpen] =
    useState(false);

  const [isManualMatchOpen, setIsManualMatchOpen] =
    useState(false);

  const [manualCandidates, setManualCandidates] =
    useState<Settlement[]>([]);

  const [selectedIds, setSelectedIds] =
    useState<number[]>([]);

  const [candidateLoading, setCandidateLoading] =
    useState(false);

  const [candidateError, setCandidateError] =
    useState('');

  // 등록 전 매칭 미리보기
  const [preview, setPreview] =
    useState<PaymentMatchPreviewResponse | null>(null);

  const [previewLoading, setPreviewLoading] =
    useState(false);

  const [previewError, setPreviewError] =
    useState('');

  // 선택한 조합 번호
  const [previewChoice, setPreviewChoice] =
    useState<number>(0);

  const busyRef = useRef(false);
  const listRequestId = useRef(0);


  // ========================================
  // 거래처 조회
  // ========================================

  const loadCustomers = useCallback(async () => {

    try {

      setCustomerError('');

      const result = await fetchCustomers();

      setCustomers(result);

    } catch (error) {

      setCustomerError(
        getErrorMessage(error)
      );
    }

  }, []);

  useEffect(() => {

    loadCustomers();

  }, [loadCustomers]);


  // ========================================
  // 입금 목록 조회
  // ========================================

  const loadPayments = useCallback(async () => {

    const requestId = ++listRequestId.current;

    setLoading(true);
    setErrorMessage('');

    try {

      const result = await fetchPayments({
        page,
        size: ITEMS_PER_PAGE,

        startDate:
          filters.startDate || undefined,

        endDate:
          filters.endDate || undefined,

        customerId: filters.customerId
          ? Number(filters.customerId)
          : undefined,

        keyword:
          filters.keyword || undefined,

        matchStatus:
          filters.matchStatus || undefined
      });

      if (
        requestId !== listRequestId.current
      ) return;

      setPayments(result.content);
      setTotalPages(result.totalPages);
      setTotalCount(result.totalElements);

      if (
        page > 0 &&
        page >= result.totalPages
      ) {

        setPage(
          Math.max(0, result.totalPages - 1)
        );
      }

    } catch (error) {

      if (
        requestId !== listRequestId.current
      ) return;

      setErrorMessage(
        getErrorMessage(error)
      );

      setPayments([]);
      setTotalCount(0);
      setTotalPages(0);

    } finally {

      if (
        requestId === listRequestId.current
      ) {
        setLoading(false);
      }
    }

  }, [filters, page]);

  useEffect(() => {

    loadPayments();

    return () => {
      listRequestId.current += 1;
    };

  }, [loadPayments]);


  // ========================================
  // 검색
  // ========================================

  const handleFilterChange = (
    field: keyof PaymentFilters,
    value: string
  ) => {

    setTempFilters(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSearch = () => {

    if (
      tempFilters.startDate &&
      tempFilters.endDate &&
      tempFilters.startDate > tempFilters.endDate
    ) {

      notify(
        '시작 날짜는 종료 날짜보다 늦을 수 없습니다.'
      );

      return;
    }

    setPage(0);

    setFilters({
      ...tempFilters,
      keyword: tempFilters.keyword.trim()
    });
  };

  const handleResetFilters = () => {

    setPage(0);

    setTempFilters({
      ...EMPTY_FILTERS
    });

    setFilters({
      ...EMPTY_FILTERS
    });
  };


  // ========================================
  // 공통 운행 처리
  // ========================================

  const executeAction = async (
    action: () => Promise<void>
  ): Promise<boolean> => {

    if (busyRef.current) return false;

    busyRef.current = true;

    setBusy(true);

    try {

      await action();

      return true;

    } catch (error) {

      console.error(error);

      notify(
        getErrorMessage(error)
      );

      return false;

    } finally {

      busyRef.current = false;

      setBusy(false);
    }
  };


  // ========================================
  // 입금 등록 / 수정
  // ========================================

  const openAddForm = () => {

    setEditingPayment(null);
    setForm(getEmptyForm());
    setIsFormOpen(true);
  };

  const openEditForm = (payment: Payment) => {

    setEditingPayment(payment);

    setForm({
      customerId: String(payment.customerId),
      paymentDate: payment.paymentDate,
      amount: String(payment.amount),
      notes: payment.notes ?? ''
    });

    setIsDetailOpen(false);
    setIsFormOpen(true);
  };

  const handleFormChange = (
    field: keyof PaymentFormData,
    value: string
  ) => {

    setForm(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSavePayment = async (
    e: React.FormEvent
  ) => {

    e.preventDefault();

    const amount = Number(form.amount);

    if (
      !form.customerId ||
      !form.paymentDate ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 9999999999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(form.amount)
    ) {

      notify(
        '거래처, 입금 날짜, 올바른 입금 금액을 입력해 주세요.'
      );

      return;
    }

    const request: PaymentRequest = {
      customerId: Number(form.customerId),
      paymentDate: form.paymentDate,
      amount,
      notes:
        form.notes.trim() || null,
      accountItemIds: getSelectedPreviewIds()
    };

    const matchingFieldsChanged =
      editingPayment != null &&
      (
        editingPayment.customerId !== request.customerId ||
        editingPayment.paymentDate !== request.paymentDate ||
        editingPayment.amount !== request.amount
      );

    if (
      matchingFieldsChanged &&
      (editingPayment?.matchedCount ?? 0) > 0
    ) {

      const confirmed = await confirmDialog(
        '거래처, 입금 날짜 또는 금액을 변경하면 기존 매칭을 해제하고 자동 매칭을 다시 진행합니다. 계속하시겠습니까?'
      );

      if (!confirmed) return;
    }

    await executeAction(async () => {

      const result = editingPayment
        ? await updatePayment(
            editingPayment.id,
            request
          )
        : await addPayment(request);

      setIsFormOpen(false);
      setEditingPayment(null);

      notify(
        editingPayment ? '입금 내역을 수정했습니다.' : '입금 내역을 등록했습니다.',
        'success'
      );

      await loadPayments();

      try {

        const latestDetail = await fetchPayment(
          result.id
        );

        setDetail(latestDetail);
        setIsDetailOpen(true);

      } catch (error) {

        notify(
          `입금은 저장되었지만 상세 조회에 실패했습니다: ${getErrorMessage(error)}`
        );
      }
    });
  };


  // ========================================
  // 매칭 미리보기 (입력이 멈추면 조회)
  // ========================================

  // 수정 시 거래처·날짜·금액이 바뀌지 않으면 재매칭하지 않으므로 미리보기도 하지 않는다.
  const previewNeeded =
    isFormOpen &&
    !!form.customerId &&
    !!form.paymentDate &&
    /^\d+(\.\d{1,2})?$/.test(form.amount) &&
    Number(form.amount) > 0 &&
    (
      editingPayment == null ||
      editingPayment.customerId !== Number(form.customerId) ||
      editingPayment.paymentDate !== form.paymentDate ||
      editingPayment.amount !== Number(form.amount)
    );

  useEffect(() => {

    setPreview(null);
    setPreviewError('');
    setPreviewChoice(0);

    if (!previewNeeded) {
      setPreviewLoading(false);
      return;
    }

    const controller = new AbortController();

    setPreviewLoading(true);

    const timer = window.setTimeout(async () => {

      try {

        const result = await fetchPaymentMatchPreview(
          {
            customerId: Number(form.customerId),
            paymentDate: form.paymentDate,
            amount: Number(form.amount),
            paymentId: editingPayment?.id
          },
          controller.signal
        );

        setPreview(result);

      } catch (error) {

        if (controller.signal.aborted) return;

        setPreviewError(getErrorMessage(error));

      } finally {

        if (!controller.signal.aborted) {
          setPreviewLoading(false);
        }
      }

    }, 400);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };

  }, [
    previewNeeded,
    form.customerId,
    form.paymentDate,
    form.amount,
    editingPayment?.id
  ]);

  // 저장 요청에 담을 운행 id
  // undefined: 서버 자동 매칭
  const getSelectedPreviewIds = (): number[] | undefined => {

    if (!preview || previewLoading) return undefined;

    // 조합이 하나뿐이면 자동 매칭과 결과가 같으므로 자동으로 맡긴다.
    // (나중에 빠진 운행을 추가해도 알아서 다시 맞춰지도록)
    // 여러 조합 중 직접 고른 경우만 '직접 확인'으로 고정한다.
    if (preview.options.length <= 1) return undefined;

    const option = preview.options[previewChoice];

    return option
      ? option.items.map(item => item.accountItemId)
      : undefined;
  };


  // ========================================
  // 입금 상세 조회
  // ========================================

  const openDetail = async (id: number) => {

    await executeAction(async () => {

      const result = await fetchPayment(id);

      setDetail(result);
      setIsDetailOpen(true);
    });
  };

  const refreshDetail = async (id: number) => {

    try {

      const result = await fetchPayment(id);

      setDetail(result);

    } catch (error) {

      setIsDetailOpen(false);
      setDetail(null);

      notify(
        `변경 사항은 저장되었지만 상세 조회에 실패했습니다: ${getErrorMessage(error)}`
      );
    }

    await loadPayments();
  };


  // ========================================
  // 입금 삭제
  // ========================================

  const handleDeletePayment = async (
    payment: Payment
  ) => {

    const confirmed = await confirmDialog(
      '입금 내역을 삭제하시겠습니까? 연결된 운행의 매칭도 함께 해제됩니다.',
      { title: '입금 삭제', confirmText: '삭제', danger: true }
    );

    if (!confirmed) return;

    await executeAction(async () => {

      await deletePayment(payment.id);

      setIsDetailOpen(false);
      setDetail(null);

      await loadPayments();
    });
  };


  // ========================================
  // 전체 매칭 해제
  // ========================================

  const handleUnmatchAll = async (
    payment: Payment
  ) => {

    if (!await confirmDialog(
      '연결된 모든 운행의 매칭을 해제하시겠습니까?'
    )) return;

    await executeAction(async () => {

      await unmatchPayment(payment.id);

      await refreshDetail(payment.id);
    });
  };


  // ========================================
  // "검토 필요" 해제
  // ========================================

  const handleResolveAmbiguous = async (paymentId: number) => {

    await executeAction(async () => {

      await resolveAmbiguousMatches(paymentId);

      notify('검토 완료로 처리했어요.', 'success');

      await refreshDetail(paymentId);
    });
  };


  // ========================================
  // 개별 매칭 해제
  // ========================================

  const handleUnmatchItem = async (
    paymentId: number,
    accountItemId: number
  ) => {

    if (!await confirmDialog(
      '해당 운행의 입금 매칭을 해제하시겠습니까?'
    )) return;

    await executeAction(async () => {

      await unmatchAccountItem(
        paymentId,
        accountItemId
      );

      await refreshDetail(paymentId);
    });
  };


  // ========================================
  // 수동 매칭 대상 조회
  // ========================================

  const openManualMatch = async (
    payment: Payment
  ) => {

    if (
      payment.unmatchedAmount <= 0 ||
      busyRef.current
    ) return;

    setSelectedIds([]);
    setManualCandidates([]);
    setCandidateError('');
    setCandidateLoading(true);

    setIsDetailOpen(false);
    setIsManualMatchOpen(true);

    try {

      const candidates: Settlement[] = [];

      let currentPage = 0;

      while (true) {

        const result = await fetchSettlements({
          page: currentPage,
          size: 100,
          customerId: payment.customerId,
          endDate: payment.paymentDate,
          paymentStatus: 'UNPAID'
        });

        candidates.push(
          ...result.content
        );

        if (
          result.isLast ||
          currentPage + 1 >= result.totalPages ||
          result.content.length === 0
        ) break;

        currentPage += 1;
      }

      const uniqueCandidates = Array.from(
        new Map(
          candidates.map(item => [item.id, item])
        ).values()
      );

      setManualCandidates(
        uniqueCandidates.filter(item =>

          !item.isDeleted &&
          !item.paymentId &&
          getPaymentStatus(item) === 'UNPAID' &&
          item.amount > 0 &&
          toCents(getExpectedDeposit(item)) <=
            toCents(payment.unmatchedAmount)
        )
      );

    } catch (error) {

      setCandidateError(
        getErrorMessage(error)
      );

    } finally {

      setCandidateLoading(false);
    }
  };

  const toggleCandidate = (id: number) => {

    setSelectedIds(prev =>

      prev.includes(id)
        ? prev.filter(itemId => itemId !== id)
        : [...prev, id]
    );
  };

  // 운행 금액은 부가세 별도 공급가이므로, 입금액과 비교할 때는
  // 예상 입금액(부가세 포함 − 산재보험료)으로 합산한다.
  // 소수점 연산 오차 방지를 위해 최소 화폐 단위로 합산
  const selectedAmountInCents =
    manualCandidates
      .filter(item => selectedIds.includes(item.id))
      .reduce(
        (sum, item) =>
          sum + toCents(getExpectedDeposit(item)),
        0
      );

  const selectedAmount =
    selectedAmountInCents / 100;

  const remainingAmount =
    detail?.payment.unmatchedAmount ?? 0;

  const remainingAmountInCents =
    Math.round(remainingAmount * 100);

  const isManualAmountExceeded =
    selectedAmountInCents > remainingAmountInCents;

  const closeManualMatch = () => {

    if (
      busyRef.current ||
      candidateLoading
    ) return;

    setIsManualMatchOpen(false);
    setIsDetailOpen(true);
  };

  const handleManualMatch = async () => {

    if (!detail) return;

    if (selectedIds.length === 0) {

      notify(
        '매칭할 운행을 선택해 주세요.'
      );

      return;
    }

    if (isManualAmountExceeded) {

      notify(
        '선택한 운행의 합계가 남은 입금 금액을 초과합니다.'
      );

      return;
    }

    await executeAction(async () => {

      await manualMatchPayment(
        detail.payment.id,
        selectedIds
      );

      setIsManualMatchOpen(false);
      setIsDetailOpen(true);
      setSelectedIds([]);

      await refreshDetail(
        detail.payment.id
      );
    });
  };


  // ========================================
  // 매칭 미리보기 화면
  // ========================================

  const renderPreview = () => {

    if (!isFormOpen) return null;

    if (!previewNeeded) {

      if (editingPayment) {
        return (
          <p className="text-muted preview-hint">
            거래처·날짜·금액을 바꾸면 연결될 운행을 미리 보여드려요.
          </p>
        );
      }

      if (!editingPayment) {
        return (
          <p className="text-muted preview-hint">
            거래처·입금 날짜·금액을 입력하면 연결될 운행을 미리 보여드려요.
          </p>
        );
      }

      return null;
    }

    if (previewLoading) {
      return (
        <div className="preview-panel">
          <p className="text-muted">연결될 운행을 찾는 중…</p>
        </div>
      );
    }

    if (previewError) {
      return (
        <div className="preview-panel">
          <p className="text-danger">미리보기 실패: {previewError}</p>
          <p className="text-muted">저장하면 서버에서 자동 매칭을 시도합니다.</p>
        </div>
      );
    }

    if (!preview) return null;

    if (preview.options.length === 0) {

      const reason =
        preview.status === 'NO_CANDIDATES'
          ? '입금일 이전의 미수금 운행이 없습니다.'
          : preview.status === 'TOO_MANY_CANDIDATES'
            ? `미수금 운행이 ${preview.candidateCount}건으로 많아서(최대 ${preview.maxCandidates}건) 자동으로 찾지 못했습니다. 이전 입금을 먼저 등록하거나, 저장 후 수동 매칭해 주세요.`
            : `미수금 운행 ${preview.candidateCount}건 중 이 금액과 맞는 조합이 없습니다. 금액을 다시 확인하거나, 저장 후 수동 매칭해 주세요.`;

      return (
        <div className="preview-panel preview-panel-empty">
          <strong>연결될 운행 없음</strong>
          <p>{reason}</p>
        </div>
      );
    }

    return (
      <div className="preview-panel">

        <div className="preview-header">
          <strong>
            {preview.status === 'AMBIGUOUS'
              ? `맞는 조합이 ${preview.options.length}개 이상 있어요. 실제 정산과 같은 것을 골라 주세요.`
              : '이 입금은 아래 운행과 연결됩니다.'}
          </strong>
        </div>

        {preview.options.map((option, index) => (

          <label
            key={index}
            className={
              `preview-option${previewChoice === index ? ' is-selected' : ''}`
            }
          >

            {preview.options.length > 1 && (
              <input
                type="radio"
                name="previewChoice"
                checked={previewChoice === index}
                disabled={busy}
                onChange={() => setPreviewChoice(index)}
              />
            )}

            <div className="preview-option-body">

              {preview.options.length > 1 && (
                <div className="preview-option-title">
                  {index === 0 ? '추천 (운행일이 빠른 순)' : `다른 조합 ${index}`}
                </div>
              )}

              <ul className="preview-items">
                {option.items.map(item => (
                  <li key={item.accountItemId}>
                    <span>
                      {item.itemDate.slice(5).replace('-', '/')}
                      {item.itemTime && ` ${formatItemTime(item.itemTime)}`}
                      <span className="text-muted">
                        {' '}{item.origin}
                        {item.destination !== item.origin && ` → ${item.destination}`}
                      </span>
                    </span>
                    <span className="num">
                      {formatAmount(item.matchedAmount)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="preview-total">
                <span>{option.items.length}건 합계</span>
                <strong>{formatAmount(option.totalAmount)}</strong>
              </div>

            </div>

          </label>

        ))}


      </div>
    );
  };


  // ========================================
  // 화면
  // ========================================

  return (

    <div className="payment-page">

      <ReceivableSummary refreshKey={payments} />

      {/* 검색 영역 */}

      <SearchPanel summary={[filters.startDate || filters.endDate ? `${filters.startDate.slice(2) || '처음'} ~ ${filters.endDate.slice(2) || '오늘'}` : '전체 기간', filters.customerId && (customers.find(c => String(c.id) === filters.customerId)?.name ?? '거래처'), filters.matchStatus && PAYMENT_MATCH_STATUS_LABELS[filters.matchStatus], filters.keyword].filter(Boolean).join(' · ')}>

        <div className="search-bar-row">

          <input
            type="date"
            className="search-input"
            aria-label="입금 시작 날짜"
            value={tempFilters.startDate}
            onChange={e =>
              handleFilterChange(
                'startDate',
                e.target.value
              )
            }
          />

          <input
            type="date"
            className="search-input"
            aria-label="입금 종료 날짜"
            value={tempFilters.endDate}
            onChange={e =>
              handleFilterChange(
                'endDate',
                e.target.value
              )
            }
          />

        </div>

        <div className="search-bar-row">

          <input
            type="text"
            className="search-input"
            placeholder="금액, 비고 검색"
            value={tempFilters.keyword}
            onChange={e =>
              handleFilterChange(
                'keyword',
                e.target.value
              )
            }
            onKeyDown={e => {

              if (
                e.key === 'Enter' &&
                !busy
              ) {
                handleSearch();
              }
            }}
          />

          <select
            className="filter-select"
            value={tempFilters.customerId}
            onChange={e =>
              handleFilterChange(
                'customerId',
                e.target.value
              )
            }
          >

            <option value="">
              거래처 (전체)
            </option>

            {customers.map(customer => (

              <option
                key={customer.id}
                value={customer.id}
              >
                {customer.name}
              </option>

            ))}

          </select>

        </div>

        <div className="search-bar-row">

          <select
            className="filter-select"
            value={tempFilters.matchStatus}
            onChange={e =>
              handleFilterChange(
                'matchStatus',
                e.target.value
              )
            }
          >

            <option value="">
              매칭 상태 (전체)
            </option>

            <option value="UNMATCHED">
              미매칭
            </option>

            <option value="PARTIALLY_MATCHED">
              부분 매칭
            </option>

            <option value="MATCHED">
              매칭 완료
            </option>

          </select>

        </div>

        {customerError && (
          <p style={{ color: '#dc2626' }}>
            거래처 조회 실패: {customerError}
          </p>
        )}

        <div
          className="search-bar-actions"
          style={{ gap: '8px' }}
        >

          <button
            className="button-secondary"
            onClick={handleResetFilters}
            disabled={busy}
          >
            초기화
          </button>

          <button
            className="button-primary search-button"
            onClick={handleSearch}
            disabled={busy}
          >
            검색
          </button>

        </div>

      </SearchPanel>


      {/* 입금 등록 버튼 */}

      <div className="list-toolbar">

        <span className="text-muted">
          총 {totalCount.toLocaleString('ko-KR')}건
        </span>

        <button
          className="button-primary fab-on-mobile"
          aria-label="입금 등록"
          onClick={openAddForm}
          disabled={busy}
        >
          <span aria-hidden="true">+</span>
          <span className="fab-label"> 입금 등록</span>
        </button>

      </div>

      {errorMessage && (

        <p
          role="alert"
          style={{ color: '#dc2626' }}
        >
          {errorMessage}
        </p>

      )}


      {/* 입금 목록 */}

      <table className="settlement-table table-cards table-payment">

        <thead>

          <tr>
            <th>입금일</th>
            <th>거래처</th>
            <th className="num">입금액</th>
            <th className="num">매칭 금액</th>
            <th className="num">미매칭 금액</th>
            <th className="num">운행</th>
            <th>상태</th>
          </tr>

        </thead>

        <tbody>

          {payments.map(payment => (

            <tr
              key={payment.id}
              className="clickable-row"
              tabIndex={0}
              onClick={() => openDetail(payment.id)}
              onKeyDown={e => {
                if (e.key === 'Enter') openDetail(payment.id);
              }}
            >

              <td className="c-date">
                {payment.paymentDate}
              </td>

              <td className="c-customer">
                {payment.customerName}
                {payment.notes && (
                  <span className="text-muted"> · {payment.notes}</span>
                )}
              </td>

              <td className="c-amount num">
                <strong>{formatAmount(payment.amount)}</strong>
              </td>

              <td className="c-matched num">
                {formatAmount(payment.matchedAmount)}
              </td>

              <td
                className={
                  `c-unmatched num${payment.unmatchedAmount > 0 ? '' : ' is-empty'}`
                }
              >
                <span
                  className={
                    payment.unmatchedAmount > 0
                      ? 'text-danger'
                      : 'text-muted'
                  }
                >
                  <span className="mobile-only">미매칭 </span>
                  {formatAmount(payment.unmatchedAmount)}
                </span>
              </td>

              <td className="c-count num">
                <span className="text-muted-mobile">
                  운행 {payment.matchedCount}건
                </span>
              </td>

              <td className="c-status">
                <span
                  className={
                    STATUS_PILL_CLASS[payment.matchStatus]
                  }
                >
                  {
                    PAYMENT_MATCH_STATUS_LABELS[
                      payment.matchStatus
                    ]
                  }
                </span>
              </td>

            </tr>

          ))}

          {!loading &&
            payments.length === 0 && (

              <tr className="empty-row">
                <td colSpan={7}>
                  조회된 입금 내역이 없습니다.
                </td>
              </tr>

          )}

        </tbody>

      </table>

      {loading && (

        <div
          style={{
            textAlign: 'center',
            padding: '1rem'
          }}
        >

          <div
            className="loading-spinner"
            style={{
              borderColor: '#3498db',
              borderTopColor: 'transparent'
            }}
          />

        </div>

      )}


      {/* 페이징 */}

      <Pagination
        page={page}
        totalPages={totalPages}
        disabled={loading || busy}
        onChange={setPage}
      />


      {/* 입금 등록 / 수정 모달 */}

      <Modal
        isOpen={isFormOpen}
        onClose={() => {

          if (!busyRef.current) {
            setIsFormOpen(false);
          }
        }}
      >

        <form
          className="form-container"
          onSubmit={handleSavePayment}
        >

          <h2>
            {editingPayment
              ? '입금 내역 수정'
              : '입금 내역 등록'}
          </h2>

          <div className="form-content-scrollable">



            <div className="form-row">

              <div className="form-group">

                <label htmlFor="paymentCustomer">
                  거래처
                </label>

                <CustomerSelect
                  id="paymentCustomer"
                  customers={customers}
                  value={form.customerId ? Number(form.customerId) : null}
                  disabled={busy}
                  fallbackName={editingPayment?.customerName}
                  onChange={customerId =>
                    handleFormChange(
                      'customerId',
                      customerId == null ? '' : String(customerId)
                    )
                  }
                  onCreated={customer =>
                    setCustomers(prev => [...prev, customer])
                  }
                />

              </div>

              <div className="form-group">

                <label htmlFor="paymentDate">
                  입금 날짜
                </label>

                <input
                  id="paymentDate"
                  type="date"
                  value={form.paymentDate}
                  disabled={busy}
                  onChange={e =>
                    handleFormChange(
                      'paymentDate',
                      e.target.value
                    )
                  }
                  required
                />

              </div>

              <div className="form-group">

                <label htmlFor="paymentAmount">
                  입금 금액 (원)
                </label>

                <div className="amount-input">

                  <input
                    id="paymentAmount"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="통장에 찍힌 금액 그대로 입력"
                    value={
                      form.amount.replace(
                        /\B(?=(\d{3})+(?!\d)(?=\.|$))/g,
                        ','
                      )
                    }
                    disabled={busy}
                    onChange={e => {

                      const value =
                        e.target.value.replace(/,/g, '');

                      if (/^\d{0,13}(\.\d{0,2})?$/.test(value)) {

                        handleFormChange(
                          'amount',
                          value
                        );
                      }
                    }}
                    required
                  />

                  <span className="amount-input-suffix">원</span>

                </div>

              </div>

              <div className="form-group">

                <label htmlFor="paymentNotes">
                  비고
                </label>

                <input
                  id="paymentNotes"
                  type="text"
                  maxLength={255}
                  value={form.notes}
                  disabled={busy}
                  onChange={e =>
                    handleFormChange(
                      'notes',
                      e.target.value
                    )
                  }
                />

              </div>

            </div>

            {/* 매칭 미리보기 */}

            {renderPreview()}

          </div>

          <div className="form-actions">

            <button
              type="submit"
              className="button-primary"
              disabled={busy || previewLoading}
            >
              {busy
                ? '저장 중...'
                : previewLoading
                  ? '확인 중...'
                  : preview?.options[previewChoice]?.items.length
                    ? `저장 · ${preview.options[previewChoice].items.length}건 연결`
                    : '저장'}
            </button>

            <button
              type="button"
              className="button-secondary"
              disabled={busy}
              onClick={() => setIsFormOpen(false)}
            >
              취소
            </button>

          </div>

        </form>

      </Modal>


      {/* 입금 상세 모달 */}

      {detail && (

        <Modal
          isOpen={isDetailOpen}
          onClose={() => {

            if (!busyRef.current) {
              setIsDetailOpen(false);
            }
          }}
        >

          <div className="form-container">

            <h2>입금 상세 내역</h2>

            <div className="form-content-scrollable">

              <div className="payment-detail-info">

                <p>
                  <strong>거래처: </strong>
                  {detail.payment.customerName}
                </p>

                <p>
                  <strong>입금일: </strong>
                  {detail.payment.paymentDate}
                </p>

                <p>
                  <strong>비고: </strong>
                  {detail.payment.notes || '-'}
                </p>

                <p>
                  <strong>매칭 상태: </strong>

                  <span
                    className={
                      STATUS_PILL_CLASS[
                        detail.payment.matchStatus
                      ]
                    }
                  >
                    {
                      PAYMENT_MATCH_STATUS_LABELS[
                        detail.payment.matchStatus
                      ]
                    }
                  </span>

                </p>

              </div>


              {/* 금액 요약 */}

              <div className="payment-summary">

                <div className="payment-summary-item">

                  <span>입금 금액</span>

                  <strong>
                    {formatAmount(detail.payment.amount)}
                  </strong>

                </div>

                <div className="payment-summary-item">

                  <span>매칭 금액</span>

                  <strong style={{ color: '#2563eb' }}>
                    {formatAmount(detail.payment.matchedAmount)}
                  </strong>

                </div>

                <div className="payment-summary-item">

                  <span>미매칭 금액</span>

                  <strong
                    style={{
                      color:
                        detail.payment.unmatchedAmount > 0
                          ? '#dc2626'
                          : '#16a34a'
                    }}
                  >
                    {formatAmount(detail.payment.unmatchedAmount)}
                  </strong>

                </div>

              </div>


              {/* 매칭 운행 목록 */}

              <h3>
                연결된 운행 ({detail.payment.matchedCount}건)
              </h3>

              {detail.matches.some(
                match =>
                  match.matchType === 'AUTO_AMBIGUOUS'
              ) && (

                <div className="notice notice-warning notice-with-action">
                  <span>
                    같은 금액이 되는 다른 운행 조합도 있어서, 날짜가 빠른 운행부터
                    자동으로 연결했어요. 실제 정산과 맞으면 검토 완료를 눌러 주세요.
                    다르면 해당 운행을 해제한 뒤 수동 매칭하면 돼요.
                  </span>
                  <button
                    type="button"
                    className="button-primary"
                    disabled={busy}
                    onClick={() => handleResolveAmbiguous(detail.payment.id)}
                  >
                    검토 완료
                  </button>
                </div>

              )}

              {detail.matches.length === 0 && (

                <p style={{ color: '#777' }}>
                  연결된 운행이 없습니다.
                </p>

              )}

              <ul className="match-list">

                {[...detail.matches]
                  .sort((a, b) =>
                    (a.itemDate + (a.itemTime ?? '')).localeCompare(
                      b.itemDate + (b.itemTime ?? '')
                    )
                  )
                  .map(match => (

                  <li key={match.id} className="match-row">

                    <div className="match-row-main">

                      <div>
                        <strong>
                          {match.itemDate}
                          {match.itemTime &&
                            ` ${formatItemTime(match.itemTime)}`}
                        </strong>
                        {match.matchType === 'AUTO_AMBIGUOUS' && (
                          <AmbiguousBadge />
                        )}
                      </div>

                      <div className="text-muted">
                        {match.origin}
                        {match.destination &&
                          match.destination !== match.origin &&
                          ` → ${match.destination}`}
                        {' · '}
                        {PAYMENT_MATCH_TYPE_LABELS[match.matchType]}
                      </div>

                    </div>

                    <div className="amount-stack">
                      <strong>{formatAmount(match.matchedAmount)}</strong>
                      {match.amount != null && (
                        <small>공급가 {formatAmount(match.amount)}</small>
                      )}
                    </div>

                    <button
                      type="button"
                      className="button-link"
                      disabled={busy}
                      title="이 운행만 연결 해제 (미수금으로 돌아감)"
                      onClick={() =>
                        handleUnmatchItem(
                          detail.payment.id,
                          match.accountItemId
                        )
                      }
                    >
                      해제
                    </button>

                  </li>

                ))}

              </ul>

              {/* 매칭 관리 버튼 */}

              <div className="payment-match-actions">

                {detail.payment.unmatchedAmount > 0 && (

                  <button
                    type="button"
                    className="button-secondary"
                    disabled={busy}
                    onClick={() =>
                      openManualMatch(detail.payment)
                    }
                  >
                    수동 매칭
                  </button>

                )}

                {detail.payment.matchedCount > 0 && (

                  <button
                    type="button"
                    className="button-secondary"
                    disabled={busy}
                    onClick={() =>
                      handleUnmatchAll(detail.payment)
                    }
                  >
                    매칭 전체 해제
                  </button>

                )}

              </div>

            </div>

            <div
              className="form-actions"
              style={{
                justifyContent: 'space-between'
              }}
            >

              <button
                className="button-danger"
                disabled={busy}
                onClick={() =>
                  handleDeletePayment(detail.payment)
                }
              >
                삭제
              </button>

              <div
                style={{
                  display: 'flex',
                  gap: '8px'
                }}
              >

                <button
                  className="button-primary"
                  disabled={busy}
                  onClick={() =>
                    openEditForm(detail.payment)
                  }
                >
                  수정
                </button>

                <button
                  className="button-secondary"
                  disabled={busy}
                  onClick={() =>
                    setIsDetailOpen(false)
                  }
                >
                  닫기
                </button>

              </div>

            </div>

          </div>

        </Modal>

      )}


      {/* 수동 매칭 모달 */}

      {detail && (

        <Modal
          isOpen={isManualMatchOpen}
          onClose={closeManualMatch}
        >

          <div className="form-container">

            <h2>수동 매칭</h2>

            <div className="form-content-scrollable">

              <p>
                거래처: {detail.payment.customerName}
              </p>

              <p>
                입금일: {detail.payment.paymentDate}
              </p>

              <div className="payment-summary">

                <div className="payment-summary-item">

                  <span>매칭 가능 금액</span>

                  <strong>
                    {formatAmount(remainingAmount)}
                  </strong>

                </div>

                <div className="payment-summary-item">

                  <span>선택한 운행 예상 입금액</span>

                  <strong
                    style={{
                      color: isManualAmountExceeded
                        ? '#dc2626'
                        : '#2563eb'
                    }}
                  >
                    {formatAmount(selectedAmount)}
                  </strong>

                </div>

                <div className="payment-summary-item">

                  <span>매칭 후 잔액</span>

                  <strong>
                    {
                      formatAmount(
                        (
                          remainingAmountInCents -
                          selectedAmountInCents
                        ) / 100
                      )
                    }
                  </strong>

                </div>

              </div>

              {isManualAmountExceeded && (

                <p style={{ color: '#dc2626' }}>
                  선택한 운행의 합계가 매칭 가능 금액을
                  초과합니다.
                </p>

              )}

              {candidateLoading && (
                <p>미수금 운행 조회 중...</p>
              )}

              {candidateError && (

                <p style={{ color: '#dc2626' }}>
                  {candidateError}
                </p>

              )}

              {!candidateLoading &&
                !candidateError &&
                manualCandidates.length === 0 && (

                  <p style={{ color: '#777' }}>
                    매칭 가능한 미수금 운행이 없습니다.
                  </p>

              )}

              {manualCandidates.map(item => (

                <label
                  key={item.id}
                  className="manual-match-item"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 0',
                    borderBottom: '1px solid #ddd',
                    cursor: 'pointer'
                  }}
                >

                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    disabled={busy}
                    onChange={() =>
                      toggleCandidate(item.id)
                    }
                  />

                  <div style={{ flex: 1 }}>

                    <strong>
                      {item.itemDate}
                      {item.itemTime &&
                        ` ${formatItemTime(item.itemTime)}`}
                    </strong>

                    <div className="text-muted">
                      {item.origin}
                      {' → '}
                      {item.destination}
                      {item.notes && ` · ${item.notes}`}
                    </div>

                  </div>

                  <div className="amount-stack">
                    <strong>
                      {formatAmount(getExpectedDeposit(item))}
                    </strong>
                    <small>
                      공급가 {formatAmount(item.amount)}
                    </small>
                  </div>

                </label>

              ))}

            </div>

            <div className="form-actions">

              <button
                className="button-primary"
                disabled={
                  busy ||
                  candidateLoading ||
                  !!candidateError ||
                  selectedIds.length === 0 ||
                  isManualAmountExceeded
                }
                onClick={handleManualMatch}
              >
                {busy
                  ? '처리 중...'
                  : `${selectedIds.length}건 매칭`}
              </button>

              <button
                className="button-secondary"
                disabled={
                  busy || candidateLoading
                }
                onClick={closeManualMatch}
              >
                취소
              </button>

            </div>

          </div>

        </Modal>

      )}

    </div>

  );
}

export default PaymentPage;
