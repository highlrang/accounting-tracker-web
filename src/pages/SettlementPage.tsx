
import React, {
  useState,
  useEffect,
  useRef,
  useCallback
} from 'react';

import '../App.css';

import {
  fetchSettlements,
  fetchCustomers,
  addSettlements as apiAddSettlements,
  updateSettlement as apiUpdateSettlement,
  deleteSettlement as apiDeleteSettlement
} from '../api';

import type {
  Settlement,
  Customer,
  PaymentStatus
} from '../types';

import {
  getPaymentStatus,
  formatItemTime,
  PAYMENT_STATUS_LABELS
} from '../types';

import AmbiguousBadge from '../components/AmbiguousBadge';

import Modal from '../components/Modal';
import SearchPanel from '../components/SearchPanel';
import ReceivableSummary from '../components/ReceivableSummary';
import Pagination from '../components/Pagination';
import AddSettlementForm from '../components/AddSettlementForm';
import UpdateSettlementForm from '../components/UpdateSettlementForm';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';
import { notify } from '../components/feedback';

const ITEMS_PER_PAGE = 10;

const SETTLEMENT_STORAGE_KEY = 'settlementPageStateV3';

interface SettlementFilters {
  startDate: string;
  endDate: string;
  keyword: string;
  customerId: string;
  paymentStatus: PaymentStatus | '';
}

interface StoredSettlementState {
  tempFilters: SettlementFilters;
  filters: SettlementFilters;
}

const getFormattedDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1)
    .toString()
    .padStart(2, '0');

  const day = date.getDate()
    .toString()
    .padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getDefaultFilters = (): SettlementFilters => {

  const today = new Date();

  const sixMonthsAgo = new Date(today);
  sixMonthsAgo.setMonth(today.getMonth() - 6);

  const januaryFirst2026 = new Date(2026, 0, 1);

  const initialStartDate =
    sixMonthsAgo < januaryFirst2026
      ? januaryFirst2026
      : sixMonthsAgo;

  return {
    startDate: getFormattedDate(initialStartDate),
    endDate: getFormattedDate(today),
    keyword: '',
    customerId: '',
    paymentStatus: ''
  };
};

const readStoredSettlementState =
  (): StoredSettlementState | null => {

    if (typeof window === 'undefined') return null;

    try {

      const raw = window.localStorage.getItem(
        SETTLEMENT_STORAGE_KEY
      );

      if (!raw) return null;

      return JSON.parse(raw);

    } catch (error) {

      console.warn(
        'Failed to read stored settlement state:',
        error
      );

      return null;
    }
  };

const getStatusClassName = (
  status: PaymentStatus
): string => {

  switch (status) {

    case 'PAID':
      return 'pill pill-success';

    default:
      return 'pill pill-danger';
  }
};

function SettlementPage() {

  const storedState = React.useMemo(
    () => readStoredSettlementState(),
    []
  );

  const [data, setData] = useState<Settlement[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [initialLoading, setInitialLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [customerError, setCustomerError] = useState('');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [selectedSettlement, setSelectedSettlement] =
    useState<Settlement | null>(null);

  const [settlementToDelete, setSettlementToDelete] =
    useState<number | null>(null);

  const [tempFilters, setTempFilters] =
    useState<SettlementFilters>({
      ...getDefaultFilters(),
      ...storedState?.tempFilters
    });

  const [filters, setFilters] =
    useState<SettlementFilters>({
      // 화면에 보이는 기본 기간과 실제 조회 조건을 맞춘다
      ...getDefaultFilters(),
      ...storedState?.filters
    });

  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);


  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);
  const mutationRef = useRef(false);


  // ========================================
  // 거래처 목록 조회
  // ========================================

  const loadCustomers = useCallback(async () => {

    try {

      setCustomerError('');

      const result = await fetchCustomers();

      setCustomers(result);

    } catch (error) {

      console.error('Failed to fetch customers:', error);

      setCustomerError(
        '거래처 목록을 불러오지 못했습니다.'
      );
    }

  }, []);

  useEffect(() => {

    loadCustomers();

  }, [loadCustomers]);


  // ========================================
  // 운행 내역 조회 (페이지 단위)
  // ========================================

  const loadData = useCallback(async (
    targetPage: number
  ) => {

    const requestId = ++requestIdRef.current;

    loadingRef.current = true;
    setInitialLoading(true);
    setErrorMessage('');

    try {

      const result = await fetchSettlements({
        page: targetPage,
        size: ITEMS_PER_PAGE,
        startDate: filters.startDate || undefined,
        endDate: filters.endDate || undefined,
        keyword: filters.keyword || undefined,
        customerId: filters.customerId
          ? Number(filters.customerId)
          : undefined,
        paymentStatus:
          filters.paymentStatus || undefined
      });

      // 이전 요청의 늦은 응답 무시
      if (requestId !== requestIdRef.current) return;

      setData(result.content);
      setTotalCount(result.totalElements);
      setTotalPages(result.totalPages);

      // 삭제 등으로 마지막 페이지가 사라졌으면 앞 페이지로
      if (targetPage > 0 && targetPage >= result.totalPages) {
        setPage(Math.max(0, result.totalPages - 1));
      }

    } catch (error) {

      if (requestId !== requestIdRef.current) return;

      console.error('Failed to fetch settlements:', error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : '운행 내역을 불러오지 못했습니다.'
      );

      setData([]);
      setTotalCount(0);
      setTotalPages(0);

    } finally {

      if (requestId === requestIdRef.current) {
        loadingRef.current = false;
        setInitialLoading(false);
      }
    }

  }, [filters]);

  useEffect(() => {

    loadData(page);

    return () => {
      requestIdRef.current += 1;
      loadingRef.current = false;
    };

  }, [loadData, page]);


  // ========================================
  // 검색 조건 저장
  // ========================================

  useEffect(() => {

    try {

      window.localStorage.setItem(
        SETTLEMENT_STORAGE_KEY,
        JSON.stringify({
          tempFilters,
          filters
        })
      );

    } catch (error) {

      console.warn(
        'Failed to store settlement state:',
        error
      );
    }

  }, [tempFilters, filters]);


  // ========================================
  // 검색 조건 변경
  // ========================================

  const handleFilterChange = (
    field: keyof SettlementFilters,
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

    const resetFilters: SettlementFilters = {
      startDate: '',
      endDate: '',
      keyword: '',
      customerId: '',
      paymentStatus: ''
    };

    setTempFilters(resetFilters);
    setPage(0);
    setFilters(resetFilters);
  };


  // ========================================
  // 등록 / 수정 / 삭제 공통 처리
  // ========================================

  const executeMutation = async (
    action: () => Promise<unknown>
  ): Promise<boolean> => {

    if (mutationRef.current) return false;

    mutationRef.current = true;

    setIsUpdating(true);
    setErrorMessage('');

    try {

      await action();

      await loadData(page);

      return true;

    } catch (error) {

      console.error(
        'Failed to update settlement:',
        error
      );

      const message =
        error instanceof Error
          ? error.message
          : '작업 처리 중 오류가 발생했습니다.';

      setErrorMessage(message);

      notify(message);

      return false;

    } finally {

      mutationRef.current = false;

      setIsUpdating(false);
    }
  };


  // ========================================
  // 작업 등록
  // ========================================

  const handleAddSettlement = async (
    newSettlement: Omit<
      Settlement,
      'id' | 'isDeleted'
    >
  ) => {

    const success = await executeMutation(
      () => apiAddSettlements([newSettlement])
    );

    if (success) {

      setIsAddModalOpen(false);

    } else {

      setIsAddModalOpen(true);
    }
  };


  // ========================================
  // 작업 수정
  // ========================================

  const handleUpdateSettlement = async (
    updatedSettlement: Settlement
  ) => {

    const success = await executeMutation(
      () => apiUpdateSettlement(
        updatedSettlement.id,
        updatedSettlement
      )
    );

    if (success) {

      setIsUpdateModalOpen(false);
      setSelectedSettlement(null);

    } else {

      setIsUpdateModalOpen(true);
    }
  };

  const openUpdateModal = (
    settlement: Settlement
  ) => {

    if (isUpdating) return;

    setSelectedSettlement(settlement);
    setIsUpdateModalOpen(true);
  };


  // ========================================
  // 작업 삭제
  // ========================================

  const openDeleteModal = (id: number) => {

    setSettlementToDelete(id);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {

    if (settlementToDelete === null) return;

    const success = await executeMutation(
      () => apiDeleteSettlement(
        settlementToDelete
      )
    );

    if (success) {

      setIsDeleteModalOpen(false);
      setIsUpdateModalOpen(false);
      setSettlementToDelete(null);
      setSelectedSettlement(null);
    }
  };


  // ========================================
  // 화면
  // ========================================

  return (

    <div>

      <ReceivableSummary refreshKey={data} />

      <SearchPanel summary={[filters.startDate && filters.endDate ? `${filters.startDate.slice(2)} ~ ${filters.endDate.slice(2)}` : filters.startDate || filters.endDate ? '기간 일부' : '전체 기간', filters.customerId && (customers.find(c => String(c.id) === filters.customerId)?.name ?? '거래처'), filters.paymentStatus && PAYMENT_STATUS_LABELS[filters.paymentStatus], filters.keyword].filter(Boolean).join(' · ')}>

        <div className="search-bar-row">

          <input
            type="date"
            className="search-input"
            aria-label="검색 시작 날짜"
            value={tempFilters.startDate}
            onChange={(e) =>
              handleFilterChange(
                'startDate',
                e.target.value
              )
            }
          />

          <input
            type="date"
            className="search-input"
            aria-label="검색 종료 날짜"
            value={tempFilters.endDate}
            onChange={(e) =>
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
            placeholder="키워드로 검색"
            className="search-input"
            value={tempFilters.keyword}
            autoComplete="off"
            onChange={(e) =>
              handleFilterChange(
                'keyword',
                e.target.value
              )
            }
            onKeyDown={(e) => {

              if (
                e.key === 'Enter' &&
                !isUpdating
              ) {
                handleSearch();
              }
            }}
          />

          <select
            className="filter-select"
            aria-label="거래처 검색"
            value={tempFilters.customerId}
            onChange={(e) =>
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
            aria-label="수금 상태 검색"
            value={tempFilters.paymentStatus}
            onChange={(e) =>
              handleFilterChange(
                'paymentStatus',
                e.target.value
              )
            }
          >

            <option value="">
              수금 상태 (전체)
            </option>

            <option value="UNPAID">
              미수금
            </option>

            <option value="PAID">
              수금 완료
            </option>

          </select>

        </div>

        {customerError && (

          <small style={{ color: '#dc2626' }}>
            {customerError}
          </small>

        )}

        <div
          className="search-bar-actions"
          style={{ gap: '8px' }}
        >

          <button
            className="button-secondary"
            onClick={handleResetFilters}
            disabled={isUpdating}
          >
            초기화
          </button>

          <button
            className="search-button button-primary"
            onClick={handleSearch}
            disabled={isUpdating}
          >
            검색

            {initialLoading && (
              <div className="loading-spinner" />
            )}

          </button>

        </div>

      </SearchPanel>


      {/* 조회 결과 및 등록 버튼 */}

      <div className="list-toolbar">

        <span className="text-muted">
          총 {totalCount.toLocaleString('ko-KR')}건
        </span>

        <button
          className="button-primary fab-on-mobile"
          aria-label="운행 추가"
          onClick={() => setIsAddModalOpen(true)}
          disabled={isUpdating}
        >
          <span aria-hidden="true">+</span>
          <span className="fab-label"> 운행 추가</span>
        </button>

      </div>


      {/* 오류 메시지 */}

      {errorMessage && (

        <div
          role="alert"
          style={{
            padding: '12px',
            marginBottom: '12px',
            color: '#dc2626',
            backgroundColor: '#fef2f2',
            borderRadius: '6px'
          }}
        >
          {errorMessage}
        </div>

      )}


      {/* 작업 목록 */}

      <table className="settlement-table table-cards table-settlement">

        <thead>

          <tr>
            <th>날짜</th>
            <th>거래처</th>
            <th>구간</th>
            <th>비고</th>
            <th className="num">금액</th>
            <th>수금 상태</th>
          </tr>

        </thead>

        <tbody>

          {data.map(item => {

            const paymentStatus =
              getPaymentStatus(item);

            return (

              <tr
                key={item.id}
                onClick={() => openUpdateModal(item)}
                className="clickable-row"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter') openUpdateModal(item);
                }}
              >

                <td className="c-date">
                  {item.itemDate}
                  {item.itemTime && (
                    <span className="text-muted">
                      {' '}{formatItemTime(item.itemTime)}
                    </span>
                  )}
                </td>

                <td className="c-customer">
                  {item.customerName || '-'}
                </td>

                <td className="c-route">
                  {item.origin === item.destination
                    ? item.origin
                    : `${item.origin} → ${item.destination}`}
                </td>

                <td className={`c-notes${item.notes ? '' : ' is-empty'}`}>
                  {item.notes || '-'}
                </td>

                <td className="c-amount num">
                  <div className="amount-stack">
                    <strong>
                      {item.amount.toLocaleString('ko-KR')}원
                    </strong>
                    {item.expectedDepositAmount != null && (
                      <small title="부가세 10% 포함, 산재보험료 차감">
                        입금 예상 {item.expectedDepositAmount.toLocaleString('ko-KR', { maximumFractionDigits: 0 })}원
                      </small>
                    )}
                  </div>
                </td>

                <td className="c-status">

                  <span
                    className={
                      getStatusClassName(paymentStatus)
                    }
                  >
                    {PAYMENT_STATUS_LABELS[paymentStatus]}
                  </span>

                  {item.matchType === 'AUTO_AMBIGUOUS' && (
                    <AmbiguousBadge />
                  )}

                </td>

              </tr>

            );
          })}

          {!initialLoading && data.length === 0 && (

            <tr className="empty-row">

              <td colSpan={6}>
                조회된 운행 내역이 없습니다.
              </td>

            </tr>

          )}

        </tbody>

      </table>


      {/* 로딩 상태 */}

      {initialLoading && (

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

      <Pagination
        page={page}
        totalPages={totalPages}
        disabled={initialLoading || isUpdating}
        onChange={setPage}
      />


      {/* 등록 모달 */}

      <Modal
        isOpen={isAddModalOpen}
        onClose={() => {

          if (!mutationRef.current) {
            setIsAddModalOpen(false);
          }
        }}
      >

        <AddSettlementForm
          onAdd={handleAddSettlement}
          onClose={() => {

            if (!mutationRef.current) {
              setIsAddModalOpen(false);
            }
          }}
        />

      </Modal>


      {/* 수정 모달 */}

      {selectedSettlement && (

        <Modal
          isOpen={isUpdateModalOpen}
          onClose={() => {

            if (!mutationRef.current) {
              setIsUpdateModalOpen(false);
            }
          }}
        >

          <UpdateSettlementForm
            settlement={selectedSettlement}
            onUpdate={handleUpdateSettlement}
            onDelete={openDeleteModal}
            onReviewed={() => {
              setIsUpdateModalOpen(false);
              setSelectedSettlement(null);
              loadData(page);
            }}
            onClose={() => {

              if (!mutationRef.current) {
                setIsUpdateModalOpen(false);
              }
            }}
          />

        </Modal>

      )}


      {/* 삭제 확인 모달 */}

      <DeleteConfirmationModal
        isOpen={isDeleteModalOpen}
        onClose={() => {

          if (!mutationRef.current) {

            setIsDeleteModalOpen(false);
            setSettlementToDelete(null);
          }
        }}
        onConfirm={confirmDelete}
      />

    </div>

  );
}

export default SettlementPage;
