import { useState } from 'react';
import type { Customer } from '../types';
import { addCustomer } from '../api';
import { notify } from './feedback';

interface CustomerSelectProps {
  id?: string;
  customers: Customer[];
  value: number | null;
  onChange: (customerId: number | null) => void;
  // 새 거래처가 만들어지면 목록에 추가할 수 있도록 알려준다
  onCreated: (customer: Customer) => void;
  disabled?: boolean;
  loading?: boolean;
  // 선택 안 함 허용 여부와 문구
  emptyLabel?: string;
  // 목록에 없는 현재 값(삭제된 거래처 등) 표시용
  fallbackName?: string | null;
}

const NEW_VALUE = '__new__';

// 거래처 선택 + 목록 맨 아래 "새 거래처 추가"
export default function CustomerSelect({
  id,
  customers,
  value,
  onChange,
  onCreated,
  disabled,
  loading,
  emptyLabel = '거래처 선택',
  fallbackName
}: CustomerSelectProps) {

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {

    const trimmed = name.trim();

    if (!trimmed) {
      notify('거래처명을 입력해 주세요.');
      return;
    }

    setSaving(true);

    try {
      const created = await addCustomer({ name: trimmed });
      onCreated(created);
      onChange(created.id);
      setAdding(false);
      setName('');
      notify(`"${created.name}" 거래처를 추가했습니다.`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : '거래처를 추가하지 못했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (adding) {
    return (
      <div className="customer-inline-add">
        <input
          id={id}
          type="text"
          value={name}
          placeholder="새 거래처명"
          maxLength={100}
          autoFocus
          autoComplete="off"
          disabled={saving}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCreate();
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              setAdding(false);
            }
          }}
        />
        <button
          type="button"
          className="button-primary"
          disabled={saving}
          onClick={handleCreate}
        >
          {saving ? '추가 중…' : '추가'}
        </button>
        <button
          type="button"
          className="button-secondary"
          disabled={saving}
          onClick={() => setAdding(false)}
        >
          취소
        </button>
      </div>
    );
  }

  const exists = value != null && customers.some(c => c.id === value);

  return (
    <select
      id={id}
      className="filter-select"
      value={value ?? ''}
      disabled={disabled || loading}
      onChange={e => {
        if (e.target.value === NEW_VALUE) {
          setAdding(true);
          return;
        }
        onChange(e.target.value ? Number(e.target.value) : null);
      }}
    >
      <option value="">
        {loading ? '거래처 불러오는 중...' : emptyLabel}
      </option>

      {value != null && !exists && !loading && (
        <option value={value}>
          {fallbackName ?? `거래처 #${value}`}
        </option>
      )}

      {customers.map(customer => (
        <option key={customer.id} value={customer.id}>
          {customer.name}
        </option>
      ))}

      <option value={NEW_VALUE}>+ 새 거래처 추가</option>
    </select>
  );
}
