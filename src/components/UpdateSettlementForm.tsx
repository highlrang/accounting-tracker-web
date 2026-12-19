
import React, { useState, useEffect } from 'react';
import type { Settlement, Customer } from '../types';
import {
  getPaymentStatus,
  formatItemTime,
  PAYMENT_STATUS_LABELS
} from '../types';
import { fetchCustomers, resolveAmbiguousMatches } from '../api';
import CustomerSelect from './CustomerSelect';
import './Form.css';
import { notify } from './feedback';

interface UpdateSettlementFormProps {
  settlement: Settlement;
  onUpdate: (updatedSettlement: Settlement) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
  // "검토 완료" 처리 후 목록 새로고침용
  onReviewed?: () => void;
}

const UpdateSettlementForm: React.FC<UpdateSettlementFormProps> = ({
  settlement,
  onUpdate,
  onDelete,
  onClose,
  onReviewed
}) => {

  const [reviewing, setReviewing] = useState(false);

  const needsReview =
    settlement.paymentId != null &&
    settlement.matchType === 'AUTO_AMBIGUOUS';

  const handleReviewed = async () => {
    if (settlement.paymentId == null) return;
    setReviewing(true);
    try {
      await resolveAmbiguousMatches(settlement.paymentId);
      notify('검토 완료로 처리했어요.', 'success');
      onReviewed?.();
    } catch (error) {
      notify(error instanceof Error ? error.message : '처리하지 못했어요.', 'error');
    } finally {
      setReviewing(false);
    }
  };

  const [itemDate, setItemDate] = useState(settlement.itemDate);
  const [itemTime, setItemTime] = useState(
    formatItemTime(settlement.itemTime)
  );
  const [origin, setOrigin] = useState(settlement.origin);
  const [destination, setDestination] = useState(settlement.destination);
  const [notes, setNotes] = useState(settlement.notes ?? '');
  const [amount, setAmount] = useState(settlement.amount);
  const [isPaid, setIsPaid] = useState(settlement.isPaid);

  const [customerId, setCustomerId] = useState<number | null>(
    settlement.customerId ?? null
  );

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [customerError, setCustomerError] = useState('');

  const hasPaymentMatch = settlement.paymentId != null;

  const currentPaymentStatus = getPaymentStatus(settlement);


  useEffect(() => {

    setItemDate(settlement.itemDate);
    setItemTime(formatItemTime(settlement.itemTime));
    setOrigin(settlement.origin);
    setDestination(settlement.destination);
    setNotes(settlement.notes ?? '');
    setAmount(settlement.amount);
    setIsPaid(settlement.isPaid);
    setCustomerId(settlement.customerId ?? null);

  }, [settlement]);

  useEffect(() => {

    const loadCustomers = async () => {

      try {

        setLoadingCustomers(true);
        setCustomerError('');

        const data = await fetchCustomers();

        setCustomers(data);

      } catch (error) {

        console.error('거래처 조회 실패:', error);
        setCustomerError('거래처 목록을 불러오지 못했습니다.');

      } finally {
        setLoadingCustomers(false);
      }
    };

    loadCustomers();

  }, []);

  const handleSubmit = (e: React.FormEvent) => {

    e.preventDefault();

    if (
      !itemDate ||
      !origin ||
      !destination ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      notify(
        '모든 항목의 날짜, 출발지, 도착지, 금액은 필수 입력이며, 금액은 유효한 숫자여야 합니다.'
      );
      return;
    }

    if (
      hasPaymentMatch &&
      (
        itemDate !== settlement.itemDate ||
        itemTime !== formatItemTime(settlement.itemTime) ||
        amount !== settlement.amount ||
        customerId !== (settlement.customerId ?? null)
      )
    ) {
      notify(
        '입금이 연결된 작업은 매칭 해제 후 날짜, 시간, 금액, 거래처를 변경할 수 있습니다.'
      );
      return;
    }

    onUpdate({
      ...settlement,
      itemDate,
      itemTime: itemTime || null,
      origin,
      destination,
      notes,
      amount,
      isPaid,
      customerId,
    });

    onClose();
  };

  const handleDelete = () => {

    if (hasPaymentMatch) {
      notify(
        '입금이 연결된 작업은 매칭 해제 후 삭제할 수 있습니다.'
      );
      return;
    }

    onDelete(settlement.id);
    onClose();
  };


  return (

    <form
      onSubmit={handleSubmit}
      className="form-container"
    >

      <h2>운행 수정</h2>

      <div className="form-content-scrollable">

        {needsReview && (
          <div className="notice notice-warning notice-with-action">
            <span>
              <strong>검토 필요</strong> · 같은 금액이 되는 다른 운행 조합이 있어
              자동으로 고른 입금이에요. 실제 정산과 맞으면 검토 완료를 눌러 주세요.
              (같은 입금에 묶인 운행이 함께 처리돼요)
            </span>
            <button
              type="button"
              className="button-primary"
              disabled={reviewing}
              onClick={handleReviewed}
            >
              {reviewing ? '처리 중…' : '검토 완료'}
            </button>
          </div>
        )}

        {hasPaymentMatch && (
          <div className="notice notice-info">
            입금에 연결된 운행이라 날짜·시간·거래처·금액 변경과 삭제는
            입금 화면에서 연결을 해제한 뒤 할 수 있어요.
          </div>
        )}

        <div className="form-row">

          <div className="form-group">
            <label htmlFor="itemDate">날짜</label>
            <input
              id="itemDate"
              type="date"
              value={itemDate}
              onChange={(e) => setItemDate(e.target.value)}
              disabled={hasPaymentMatch}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="itemTime">시간 (선택)</label>
            <input
              id="itemTime"
              type="time"
              value={itemTime}
              onChange={(e) => setItemTime(e.target.value)}
              disabled={hasPaymentMatch}
            />
            <small style={{ color: '#777' }}>
              같은 날 운행이 여러 건이면 시간이 이른 운행부터 매칭돼요.
            </small>
          </div>

          <div className="form-group">
            <label htmlFor="customerId">거래처</label>

            <CustomerSelect
              id="customerId"
              customers={customers}
              value={customerId}
              loading={loadingCustomers}
              disabled={hasPaymentMatch}
              emptyLabel="거래처 선택 안 함"
              fallbackName={settlement.customerName}
              onChange={setCustomerId}
              onCreated={customer =>
                setCustomers(prev => [...prev, customer])
              }
            />

            {customerError && (
              <small style={{ color: '#dc2626' }}>
                {customerError}
              </small>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="notes">비고</label>
            <input
              id="notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="origin">출발지</label>
            <input
              id="origin"
              type="text"
              value={origin}
              autoComplete="off"
              onChange={(e) => setOrigin(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="destination">도착지</label>
            <input
              id="destination"
              type="text"
              value={destination}
              autoComplete="off"
              onChange={(e) => setDestination(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="amount">금액</label>
            <input
              id="amount"
              type="text"
              value={
                amount === 0
                  ? ''
                  : amount.toLocaleString('ko-KR')
              }
              autoComplete="off"
              inputMode="numeric"
              disabled={hasPaymentMatch}
              onChange={(e) => {

                const rawValue =
                  e.target.value.replace(/[^0-9]/g, '');

                setAmount(
                  rawValue === '' ? 0 : Number(rawValue)
                );
              }}
              onBlur={(e) => {

                const formattedValue = Number(
                  e.target.value.replace(/[^0-9]/g, '')
                ).toLocaleString('ko-KR');

                e.target.value =
                  formattedValue === '0'
                    ? ''
                    : formattedValue;
              }}
              onFocus={(e) => {

                e.target.value =
                  amount === 0 ? '' : String(amount);
              }}
              required
            />
          </div>

          <div className="form-group">

            <label>수금 상태</label>

            {hasPaymentMatch ? (
              <div>
                <span className="pill pill-success">수금 완료</span>
                <small className="text-muted">
                  {' '}입금에 연결되어 있어요.
                </small>
              </div>
            ) : (
              <label className="paid-toggle">
                <input
                  type="checkbox"
                  checked={isPaid}
                  onChange={e => setIsPaid(e.target.checked)}
                />
                <span>
                  수금 완료로 표시
                  <small className="text-muted">
                    {' '}현금으로 받았거나 입금 기록 없이 정리할 때
                  </small>
                </span>
              </label>
            )}

            {!hasPaymentMatch && isPaid !== settlement.isPaid && (
              <small style={{ color: '#2563eb' }}>
                저장하면 {PAYMENT_STATUS_LABELS[isPaid ? 'PAID' : 'UNPAID']}(으)로 바뀝니다.
              </small>
            )}

          </div>

        </div>

      </div>

      <div
        className="form-actions"
        style={{ justifyContent: 'space-between' }}
      >

        <button
          type="button"
          onClick={handleDelete}
          className="button-danger"
          disabled={hasPaymentMatch}
          title={
            hasPaymentMatch
              ? '입금 매칭 해제 후 삭제할 수 있습니다.'
              : undefined
          }
        >
          삭제
        </button>

        <div style={{ display: 'flex', gap: '1rem' }}>

          <button
            type="submit"
            className="button-primary"
          >
            저장
          </button>

          <button
            type="button"
            onClick={onClose}
            className="button-secondary"
          >
            취소
          </button>

        </div>

      </div>

    </form>
  );
};

export default UpdateSettlementForm;
