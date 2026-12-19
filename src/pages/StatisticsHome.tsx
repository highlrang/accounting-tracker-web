import { useEffect, useState } from 'react';

import '../App.css';
import './StatisticsHome.css';

import {
  fetchCustomers,
  fetchReceivables,
  fetchMonthlyIncome
} from '../api';

import type {
  Customer,
  ReceivablesResponse,
  MonthlyIncomeResponse
} from '../types';

const won = (n: number): string =>
  `${Math.round(n).toLocaleString('ko-KR')}원`;

const formatDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '통계를 불러오지 못했습니다.';

// 통계: 받을 돈 + 연도별 월 합계
export default function StatisticsHome() {

  const thisYear = new Date().getFullYear();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [year, setYear] = useState(thisYear);

  const [receivables, setReceivables] = useState<ReceivablesResponse | null>(null);
  const [monthly, setMonthly] = useState<MonthlyIncomeResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchCustomers().then(setCustomers).catch(() => setCustomers([]));
  }, []);

  useEffect(() => {
    let alive = true;
    setError('');
    fetchReceivables({ customerId: customerId ? Number(customerId) : undefined })
      .then(r => { if (alive) setReceivables(r); })
      .catch(e => { if (alive) setError(getErrorMessage(e)); });
    return () => { alive = false; };
  }, [customerId]);

  useEffect(() => {
    let alive = true;
    setMonthly(null);
    const lastMonth = year === thisYear
      ? String(new Date().getMonth() + 1).padStart(2, '0')
      : '12';
    fetchMonthlyIncome({
      from: `${year}-01`,
      to: `${year}-${lastMonth}`,
      customerId: customerId ? Number(customerId) : undefined
    })
      .then(r => { if (alive) setMonthly(r); })
      .catch(e => { if (alive) setError(getErrorMessage(e)); });
    return () => { alive = false; };
  }, [year, customerId, thisYear]);


  return (
    <div className="simple-stats">

      <div className="simple-filter">
        <div className="year-picker">
          <button type="button" aria-label="이전 연도" onClick={() => setYear(y => y - 1)}>‹</button>
          <strong>{year}년</strong>
          <button type="button" aria-label="다음 연도" disabled={year >= thisYear}
            onClick={() => setYear(y => y + 1)}>›</button>
        </div>
        <select
          className="filter-select"
          aria-label="거래처"
          value={customerId}
          onChange={e => setCustomerId(e.target.value)}
        >
          <option value="">모든 거래처</option>
          {customers.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {error && <div className="stats-error" role="alert">{error}</div>}

      <div className="simple-cards">

        <div className="simple-card">
          <span>받을 돈</span>
          <strong>{receivables ? won(receivables.totalExpectedAmount) : '-'}</strong>
          <small>
            {receivables
              ? receivables.totalCount === 0
                ? '남은 돈 없음'
                : `미수금 운행 ${receivables.totalCount}건` +
                  (receivables.oldestItemDate ? ` · ${formatDate(receivables.oldestItemDate)}부터` : '')
              : ' '}
          </small>
        </div>

        <div className="simple-card">
          <span>{year}년 운행</span>
          <strong>{monthly ? won(monthly.total.supplyAmount) : '-'}</strong>
          <small>
            {monthly ? `${monthly.total.workCount}건 · 입금 ${won(monthly.total.receivedAmount)}` : ' '}
          </small>
        </div>

      </div>

      <table className="simple-table">
        <thead>
          <tr>
            <th>월</th>
            <th className="num">운행</th>
            <th className="num">운행 금액</th>
            <th className="num">입금</th>
          </tr>
        </thead>
        <tbody>
          {monthly && [...monthly.rows].reverse().map(row => (
            <tr key={row.month} className={row.workCount === 0 && row.receivedAmount === 0 ? 'is-empty-month' : undefined}>
              <td>{Number(row.month.slice(5))}월</td>
              <td className="num">{row.workCount}건</td>
              <td className="num">{won(row.supplyAmount)}</td>
              <td className="num">{won(row.receivedAmount)}</td>
            </tr>
          ))}
          {!monthly && !error && (
            <tr><td colSpan={4} className="simple-loading">불러오는 중…</td></tr>
          )}
        </tbody>
        {monthly && (
          <tfoot>
            <tr>
              <td>합계</td>
              <td className="num">{monthly.total.workCount}건</td>
              <td className="num">{won(monthly.total.supplyAmount)}</td>
              <td className="num">{won(monthly.total.receivedAmount)}</td>
            </tr>
          </tfoot>
        )}
      </table>

      <p className="simple-note">
        운행 금액은 부가세 별도 공급가, 입금은 그 달 통장에 들어온 금액이에요.
      </p>

    </div>
  );
}
