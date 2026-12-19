
import React, { useEffect, useState } from 'react';
import type { Settlement, Customer } from '../types';
import { fetchCustomers } from '../api';
import CustomerSelect from './CustomerSelect';
import './Form.css';
import { notify } from './feedback';

interface AddSettlementFormProps {
  onAdd: (
    newSettlement: Omit<Settlement, 'id' | 'isDeleted'>
  ) => void;
  onClose: () => void;
}

interface NewSettlementEntry {
  itemDate: string;
  itemTime: string;
  origin: string;
  destination: string;
  notes?: string;
  amount: number;
  customerId: number | null;
}

const AddSettlementForm: React.FC<AddSettlementFormProps> = ({
  onAdd,
  onClose
}) => {

  const [newSettlement, setNewSettlement] =
    useState<NewSettlementEntry>({
      itemDate: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      itemTime: '',
      origin: '',
      destination: '',
      notes: '',
      amount: 0,
      customerId: null
    });

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [customerError, setCustomerError] = useState('');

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

  const handleChange = (
    field: keyof NewSettlementEntry,
    value: string | number | null
  ) => {

    setNewSettlement(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {

    e.preventDefault();

    const isAmountValid =
      Number.isFinite(newSettlement.amount) &&
      newSettlement.amount > 0;

    if (
      !newSettlement.itemDate ||
      !newSettlement.origin ||
      !newSettlement.destination ||
      !isAmountValid
    ) {
      notify(
        '모든 항목의 날짜, 출발지, 도착지, 금액은 필수 입력이며, 금액은 유효한 숫자여야 합니다.'
      );
      return;
    }

    onAdd({
      itemDate: newSettlement.itemDate,
      itemTime: newSettlement.itemTime || null,
      origin: newSettlement.origin,
      destination: newSettlement.destination,
      notes: newSettlement.notes,
      amount: newSettlement.amount,
      customerId: newSettlement.customerId,
      isPaid: false,
    });

    onClose();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="form-container"
    >
      <h2>운행 추가</h2>

      <div className="form-content-scrollable">
        <div className="form-row">

          <div className="form-group">
            <label htmlFor="itemDate">날짜</label>
            <input
              id="itemDate"
              type="date"
              value={newSettlement.itemDate}
              onChange={(e) =>
                handleChange('itemDate', e.target.value)
              }
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="itemTime">시간 (선택)</label>
            <input
              id="itemTime"
              type="time"
              value={newSettlement.itemTime}
              onChange={(e) =>
                handleChange('itemTime', e.target.value)
              }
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
              value={newSettlement.customerId}
              loading={loadingCustomers}
              emptyLabel="거래처 선택 안 함"
              onChange={customerId =>
                handleChange('customerId', customerId)
              }
              onCreated={customer =>
                setCustomers(prev => [...prev, customer])
              }
            />

            {customerError && (
              <small style={{ color: '#dc2626' }}>
                {customerError}
              </small>
            )}

            <small style={{ color: '#666' }}>
              거래처를 선택하면 입금 자동 매칭이 가능합니다.
            </small>
          </div>

          <div className="form-group">
            <label htmlFor="notes">비고</label>
            <input
              id="notes"
              type="text"
              value={newSettlement.notes}
              onChange={(e) =>
                handleChange('notes', e.target.value)
              }
            />
          </div>

          <div className="form-group">
            <label htmlFor="origin">출발지</label>
            <input
              id="origin"
              type="text"
              value={newSettlement.origin}
              autoComplete="off"
              onChange={(e) =>
                handleChange('origin', e.target.value)
              }
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="destination">도착지</label>
            <input
              id="destination"
              type="text"
              value={newSettlement.destination}
              autoComplete="off"
              onChange={(e) =>
                handleChange('destination', e.target.value)
              }
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="amount">금액</label>
            <input
              id="amount"
              type="text"
              value={
                newSettlement.amount === 0
                  ? ''
                  : newSettlement.amount.toLocaleString('ko-KR')
              }
              autoComplete="off"
              inputMode="numeric"
              onChange={(e) => {

                const rawValue =
                  e.target.value.replace(/[^0-9]/g, '');

                handleChange(
                  'amount',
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
                  newSettlement.amount === 0
                    ? ''
                    : String(newSettlement.amount);
              }}
              required
            />
          </div>

        </div>
      </div>

      <div className="form-actions">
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

export default AddSettlementForm;