
import {
  useState,
  useEffect,
  useCallback,
  useRef
} from 'react';

import type { FormEvent } from 'react';

import '../App.css';
import '../components/Form.css';

import Modal from '../components/Modal';

import {
  fetchCustomers,
  addCustomer,
  updateCustomer,
  deleteCustomer,
  autoMatchCustomerPayments
} from '../api';

import type {
  Customer,
  CustomerRequest
} from '../types';
import { notify, confirmDialog } from '../components/feedback';

interface CustomerFormData {
  name: string;
  notes: string;
}

const EMPTY_FORM: CustomerFormData = {
  name: '',
  notes: ''
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error
    ? error.message
    : '처리 중 오류가 발생했습니다.';

function CustomerPage() {

  const [customers, setCustomers] =
    useState<Customer[]>([]);

  const [tempKeyword, setTempKeyword] =
    useState('');

  const [keyword, setKeyword] =
    useState('');

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [errorMessage, setErrorMessage] =
    useState('');

  const [formError, setFormError] =
    useState('');

  const [isFormOpen, setIsFormOpen] =
    useState(false);

  const [editingCustomer, setEditingCustomer] =
    useState<Customer | null>(null);

  const [form, setForm] =
    useState<CustomerFormData>({
      ...EMPTY_FORM
    });

  const busyRef = useRef(false);
  const requestIdRef = useRef(0);


  // ========================================
  // 거래처 목록 조회
  // ========================================

  const loadCustomers = useCallback(async () => {

    const requestId = ++requestIdRef.current;

    setLoading(true);
    setErrorMessage('');

    try {

      const result = await fetchCustomers(
        keyword || undefined
      );

      if (
        requestId !== requestIdRef.current
      ) return;

      setCustomers(result);

    } catch (error) {

      if (
        requestId !== requestIdRef.current
      ) return;

      console.error(
        'Failed to fetch customers:',
        error
      );

      setErrorMessage(
        getErrorMessage(error)
      );

      setCustomers([]);

    } finally {

      if (
        requestId === requestIdRef.current
      ) {
        setLoading(false);
      }
    }

  }, [keyword]);

  useEffect(() => {

    loadCustomers();

    return () => {
      requestIdRef.current += 1;
    };

  }, [loadCustomers]);


  // ========================================
  // 거래처 검색
  // ========================================

  const handleSearch = () => {

    const nextKeyword = tempKeyword.trim();

    if (keyword === nextKeyword) {

      loadCustomers();

    } else {

      setKeyword(nextKeyword);
    }
  };

  const handleReset = () => {

    setTempKeyword('');

    if (keyword === '') {

      loadCustomers();

    } else {

      setKeyword('');
    }
  };


  // ========================================
  // 공통 작업 처리
  // ========================================

  const executeAction = async (
    action: () => Promise<void>,
    showFormError = false
  ): Promise<boolean> => {

    if (busyRef.current) return false;

    busyRef.current = true;

    setBusy(true);
    setFormError('');

    try {

      await action();

      return true;

    } catch (error) {

      console.error(error);

      const message = getErrorMessage(error);

      if (showFormError) {

        setFormError(message);

      } else {

        notify(message);
      }

      return false;

    } finally {

      busyRef.current = false;

      setBusy(false);
    }
  };


  // ========================================
  // 거래처 등록 모달
  // ========================================

  const openAddForm = () => {

    setEditingCustomer(null);

    setForm({
      ...EMPTY_FORM
    });

    setFormError('');
    setIsFormOpen(true);
  };


  // ========================================
  // 거래처 수정 모달
  // ========================================

  const openEditForm = (
    customer: Customer
  ) => {

    if (busyRef.current) return;

    setEditingCustomer(customer);

    setForm({
      name: customer.name,
      notes: customer.notes ?? ''
    });

    setFormError('');
    setIsFormOpen(true);
  };

  const closeForm = () => {

    if (busyRef.current) return;

    setIsFormOpen(false);
    setEditingCustomer(null);
    setFormError('');
  };

  const handleFormChange = (
    field: keyof CustomerFormData,
    value: string
  ) => {

    setForm(prev => ({
      ...prev,
      [field]: value
    }));

    setFormError('');
  };


  // ========================================
  // 거래처 등록 / 수정
  // ========================================

  const handleSave = async (
    e: FormEvent<HTMLFormElement>
  ) => {

    e.preventDefault();

    const name = form.name.trim();
    const notes = form.notes.trim();

    if (!name) {

      setFormError(
        '거래처명을 입력해 주세요.'
      );

      return;
    }

    if (name.length > 100) {

      setFormError(
        '거래처명은 100자 이내로 입력해 주세요.'
      );

      return;
    }

    if (notes.length > 255) {

      setFormError(
        '비고는 255자 이내로 입력해 주세요.'
      );

      return;
    }

    const request: CustomerRequest = {
      name,
      notes: notes || null
    };

    await executeAction(async () => {

      if (editingCustomer) {

        await updateCustomer(
          editingCustomer.id,
          request
        );

      } else {

        await addCustomer(request);
      }

      setIsFormOpen(false);
      setEditingCustomer(null);

      await loadCustomers();

    }, true);
  };


  // ========================================
  // 거래처 삭제
  // ========================================

  const handleDelete = async (
    customer: Customer
  ) => {

    const confirmed = await confirmDialog(
      `"${customer.name}" 거래처를 삭제하시겠습니까?\n\n등록된 작업 내역 또는 입금 내역이 연결되어 있으면 삭제할 수 없습니다.`,
      { title: '거래처 삭제', confirmText: '삭제', danger: true }
    );

    if (!confirmed) return;

    await executeAction(async () => {

      await deleteCustomer(customer.id);

      setIsFormOpen(false);
      setEditingCustomer(null);

      await loadCustomers();

    }, true);
  };


  // ========================================
  // 거래처 전체 자동 매칭
  // ========================================

  const handleAutoMatch = async (
    customer: Customer,
    scope: 'unmatched' | 'all' = 'unmatched'
  ) => {

    const message = scope === 'all'
      ? `"${customer.name}"의 모든 입금을 처음부터 다시 맞출까요?\n\nSQL로 데이터를 직접 고쳤거나 매칭이 이상할 때만 쓰면 돼요. 직접 확인한 매칭은 그대로 유지돼요.`
      : `"${customer.name}"의 미매칭 입금부터 다시 맞출까요?\n\n직접 확인한 매칭은 그대로 유지돼요.`;

    const confirmed = await confirmDialog(message, {
      title: scope === 'all' ? '전체 다시 맞추기' : '자동 매칭'
    });

    if (!confirmed) return;

    await executeAction(async () => {

      const fromDate = await autoMatchCustomerPayments(
        customer.id,
        scope
      );

      notify(
        fromDate
          ? `${fromDate} 입금부터 다시 맞췄어요. 입금 화면에서 결과를 확인해 주세요.`
          : '미매칭 입금이 없어서 다시 맞출 게 없어요.',
        'success'
      );
    });
  };


  // ========================================
  // 화면
  // ========================================

  return (

    <div className="customer-page">

      {/* 검색 영역 */}

      <div className="search-bar">

        <div className="search-bar-row">

          <input
            type="text"
            className="search-input"
            placeholder="거래처명으로 검색"
            value={tempKeyword}
            autoComplete="off"
            onChange={e =>
              setTempKeyword(e.target.value)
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

        </div>

        <div
          className="search-bar-actions"
          style={{ gap: '8px' }}
        >

          <button
            className="button-secondary"
            onClick={handleReset}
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

      </div>


      {/* 등록 버튼 */}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1rem'
        }}
      >

        <span
          style={{
            color: '#777',
            fontSize: '14px'
          }}
        >
          총 {customers.length.toLocaleString('ko-KR')}개 거래처
        </span>

        <button
          className="button-primary"
          onClick={openAddForm}
          disabled={busy}
        >
          거래처 등록
        </button>

      </div>


      {/* 오류 메시지 */}

      {errorMessage && (

        <div
          role="alert"
          style={{
            padding: '12px',
            marginBottom: '12px',
            backgroundColor: '#fef2f2',
            color: '#dc2626',
            borderRadius: '6px'
          }}
        >
          {errorMessage}
        </div>

      )}


      {/* 거래처 목록 */}

      <table className="settlement-table customer-table">

        <thead>

          <tr>
            <th>순번</th>
            <th>거래처명</th>
            <th>비고</th>
            <th>등록일</th>
            <th>관리</th>
          </tr>

        </thead>

        <tbody>

          {customers.map((customer, index) => (

            <tr
              key={customer.id}
              className="clickable-row"
              onClick={() =>
                openEditForm(customer)
              }
            >

              <td data-label="순번">
                {index + 1}
              </td>

              <td data-label="거래처명">
                <strong>
                  {customer.name}
                </strong>
              </td>

              <td data-label="비고">
                {customer.notes || '-'}
              </td>

              <td data-label="등록일">
                {customer.createdAt?.slice(0, 10) || '-'}
              </td>

              <td data-label="관리">

                <div
                  className="customer-actions"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >

                  <button
                    type="button"
                    className="button-secondary"
                    disabled={busy}
                    onClick={e => {

                      e.stopPropagation();

                      openEditForm(customer);
                    }}
                  >
                    수정
                  </button>

                  <button
                    type="button"
                    className="button-primary"
                    disabled={busy}
                    onClick={e => {

                      e.stopPropagation();

                      handleAutoMatch(customer);
                    }}
                  >
                    자동 매칭
                  </button>

                </div>

              </td>

            </tr>

          ))}

          {!loading &&
            customers.length === 0 && (

              <tr>

                <td
                  colSpan={5}
                  style={{
                    textAlign: 'center',
                    padding: '2rem',
                    color: '#777'
                  }}
                >
                  등록된 거래처가 없습니다.
                </td>

              </tr>

          )}

        </tbody>

      </table>


      {/* 로딩 상태 */}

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


      {/* 거래처 등록 / 수정 모달 */}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
      >

        <form
          className="form-container"
          onSubmit={handleSave}
        >

          <h2>
            {editingCustomer
              ? '거래처 수정'
              : '거래처 등록'}
          </h2>

          <div className="form-content-scrollable">

            <div className="form-row">

              <div className="form-group">

                <label htmlFor="customerName">
                  거래처명
                </label>

                <input
                  id="customerName"
                  type="text"
                  value={form.name}
                  placeholder="거래처명을 입력하세요"
                  maxLength={100}
                  autoComplete="off"
                  disabled={busy}
                  onChange={e =>
                    handleFormChange(
                      'name',
                      e.target.value
                    )
                  }
                  required
                />

              </div>

              <div className="form-group">

                <label htmlFor="customerNotes">
                  비고
                </label>

                <textarea
                  id="customerNotes"
                  value={form.notes}
                  placeholder="거래처 관련 메모를 입력하세요"
                  maxLength={255}
                  rows={3}
                  disabled={busy}
                  onChange={e =>
                    handleFormChange(
                      'notes',
                      e.target.value
                    )
                  }
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '6px',
                    resize: 'vertical',
                    fontFamily: 'inherit'
                  }}
                />

                <small
                  style={{
                    color: '#777',
                    textAlign: 'right'
                  }}
                >
                  {form.notes.length} / 255
                </small>

              </div>


            </div>

            {editingCustomer && (
              <div className="rematch-all">
                <span className="text-muted">
                  매칭이 이상하거나 SQL로 데이터를 직접 고쳤다면
                </span>
                <button
                  type="button"
                  className="button-link"
                  disabled={busy}
                  onClick={() => handleAutoMatch(editingCustomer, 'all')}
                >
                  전체 다시 맞추기
                </button>
              </div>
            )}

            {formError && (

              <div
                role="alert"
                style={{
                  padding: '10px',
                  color: '#dc2626',
                  backgroundColor: '#fef2f2',
                  borderRadius: '6px',
                  fontSize: '13px'
                }}
              >
                {formError}
              </div>

            )}

            <p
              style={{
                fontSize: '13px',
                color: '#777'
              }}
            >
              등록된 거래처는 정산 및 입금 내역에서
              공통으로 사용됩니다.
            </p>

            {editingCustomer && (

              <p
                style={{
                  fontSize: '13px',
                  color: '#d97706'
                }}
              >
                연결된 작업 또는 입금 내역이 있는 거래처는
                삭제할 수 없습니다.
              </p>

            )}

          </div>

          <div
            className="form-actions"
            style={{
              justifyContent: editingCustomer
                ? 'space-between'
                : 'flex-end'
            }}
          >

            {editingCustomer && (

              <button
                type="button"
                className="button-danger"
                disabled={busy}
                onClick={() =>
                  handleDelete(editingCustomer)
                }
              >
                삭제
              </button>

            )}

            <div
              style={{
                display: 'flex',
                gap: '8px'
              }}
            >

              <button
                type="submit"
                className="button-primary"
                disabled={busy}
              >
                {busy ? '처리 중...' : '저장'}
              </button>

              <button
                type="button"
                className="button-secondary"
                disabled={busy}
                onClick={closeForm}
              >
                취소
              </button>

            </div>

          </div>

        </form>

      </Modal>

    </div>

  );
}

export default CustomerPage;
