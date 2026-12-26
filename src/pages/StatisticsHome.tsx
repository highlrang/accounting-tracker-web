import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import '../App.css';
import './StatisticsHome.css';

import {
  fetchCustomers,
  fetchMonthlyIncome,
  fetchMonthlyOutgo
} from '../api';

import type {
  Customer,
  MonthlyIncomeResponse,
  MonthlyOutgoResponse
} from '../types';

import {
  OUT_ITEMS,
  addMonths,
  currentMonth,
  getErrorMessage,
  isMonth,
  minusWon,
  monthLabel,
  readOutState,
  saveOutState,
  won
} from './statistics';
import type { OutState } from './statistics';
import StatisticsMonthItems from './StatisticsMonthItems';

// 통계: 고른 달의 남은 돈과 내역 (연도는 합계만)
export default function StatisticsHome() {

  // 새로고침해도 보던 기간이 그대로이도록 주소에 담아 둔다
  const [params, setParams] = useSearchParams();

  const thisMonth = currentMonth();
  const thisYear = thisMonth.slice(0, 4);

  const period = params.get('period');
  const isYear = /^\d{4}$/.test(period ?? '');
  const month = isMonth(period) ? period : thisMonth;
  const year = isYear ? period! : month.slice(0, 4);
  const customerId = params.get('customerId') ?? '';

  const update = (next: { period?: string; customerId?: string }) =>
    setParams(prev => {
      const p = new URLSearchParams(prev);
      Object.entries(next).forEach(([k, v]) => { if (v) p.set(k, v); else p.delete(k); });
      return p;
    }, { replace: true });

  const from = isYear ? `${year}-01` : month;
  const to = isYear ? (year === thisYear ? thisMonth : `${year}-12`) : month;
  const atEnd = isYear ? year >= thisYear : month >= thisMonth;
  const label = isYear ? `${year}년` : monthLabel(month);

  const move = (diff: number) =>
    update({ period: isYear ? String(Number(year) + diff) : addMonths(month, diff) });

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [income, setIncome] = useState<MonthlyIncomeResponse | null>(null);
  const [outgo, setOutgo] = useState<MonthlyOutgoResponse | null>(null);
  const [error, setError] = useState('');
  const [outgoError, setOutgoError] = useState('');
  const [included, setIncluded] = useState<OutState>(readOutState);

  useEffect(() => { saveOutState(included); }, [included]);

  useEffect(() => {
    fetchCustomers().then(setCustomers).catch(() => setCustomers([]));
  }, []);

  useEffect(() => {
    let alive = true;
    setIncome(null);
    setError('');
    fetchMonthlyIncome({
      from,
      to,
      customerId: customerId ? Number(customerId) : undefined
    })
      .then(r => { if (alive) setIncome(r); })
      .catch(e => { if (alive) setError(getErrorMessage(e)); });
    return () => { alive = false; };
  }, [from, to, customerId]);

  useEffect(() => {
    let alive = true;
    setOutgo(null);
    setOutgoError('');
    fetchMonthlyOutgo({ from, to })
      .then(r => { if (alive) setOutgo(r); })
      .catch(() => {
        if (alive) setOutgoError('지출과 대출을 불러오지 못해 입금만 보여줘요.');
      });
    return () => { alive = false; };
  }, [from, to]);

  // 지출·대출에는 거래처가 없어서, 거래처를 고르면 입금만 보여준다
  const customerSelected = customerId !== '';
  const showOut = !customerSelected && !outgoError;
  const ready = income !== null && (outgo !== null || !showOut);

  const received = income?.total.receivedAmount ?? 0;
  const items = OUT_ITEMS.map(item => ({
    ...item,
    total: (outgo?.rows ?? []).reduce((sum, r) => sum + item.amount(r), 0),
    checked: showOut && included[item.key]
  }));
  const spent = items.reduce((sum, i) => sum + (i.checked ? i.total : 0), 0);
  const left = received - spent;

  return (
    <div className="simple-stats">

      <div className="simple-filter">
        <div className="period-toggle" role="group" aria-label="기간 단위">
          <button type="button" aria-pressed={!isYear}
            onClick={() => { if (isYear) update({ period: year === thisYear ? thisMonth : `${year}-12` }); }}>
            월
          </button>
          <button type="button" aria-pressed={isYear}
            onClick={() => { if (!isYear) update({ period: year }); }}>
            연
          </button>
        </div>
        <select
          className="filter-select"
          aria-label="거래처"
          value={customerId}
          onChange={e => update({ customerId: e.target.value })}
        >
          <option value="">모든 거래처</option>
          {customers.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div className="period-picker">
        <button type="button" aria-label={isYear ? '이전 연도' : '이전 달'} onClick={() => move(-1)}>‹</button>
        <strong>{label}</strong>
        <button type="button" aria-label={isYear ? '다음 연도' : '다음 달'} disabled={atEnd}
          onClick={() => move(1)}>›</button>
      </div>

      {error && <div className="stats-error" role="alert">{error}</div>}
      {outgoError && !customerSelected && (
        <div className="stats-error" role="alert">{outgoError}</div>
      )}

      <section className="balance" aria-label={`${label} 남은 돈 계산`}>

        <div className="balance-result" aria-live="polite">
          <span>{items.some(i => i.checked) ? '남은 돈' : '입금 합계'}</span>
          <strong className={left < 0 ? 'is-minus' : undefined}>{ready ? won(left) : '-'}</strong>
        </div>

        {showOut ? (
          <>
            <div className="balance-line">
              <span>입금</span>
              <b>{ready ? won(received) : '-'}</b>
            </div>
            {items.map(({ key, label: name, total, checked }) => (
              <label key={key} className={`balance-line${checked ? '' : ' is-off'}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={e => {
                    const next = e.target.checked;
                    setIncluded(prev => ({ ...prev, [key]: next }));
                  }}
                />
                <span>{name}</span>
                <b>{outgo ? minusWon(total) : '-'}</b>
              </label>
            ))}
            <small>체크를 끄면 그 항목은 빼지 않고 계산해요.</small>
          </>
        ) : customerSelected && (
          <small>지출과 대출은 거래처별로 나눌 수 없어 입금만 보여줘요.</small>
        )}

      </section>

      {!isYear && (
        <StatisticsMonthItems
          month={month}
          customerId={customerId ? Number(customerId) : undefined}
        />
      )}

    </div>
  );
}
