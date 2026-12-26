import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import '../App.css';
import './FinancePages.css';

import LoanFormModal from '../components/LoanFormModal';

import { fetchLoans } from '../api';
import type { Loan } from '../types';

import { getErrorMessage, won } from './finance';

// 대출 목록. 누르면 대출 상세 페이지로 이동한다.
export default function LoanPage() {

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setLoans(await fetchLoans());
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const totalRemaining = loans.reduce((s, l) => s + l.remainingPrincipal, 0);
  const totalInterest = loans.reduce((s, l) => s + l.totalInterest, 0);
  const totalMonthly = loans.reduce((s, l) => s + (l.monthlyPayment ?? 0), 0);
  const totalReview = loans.reduce((s, l) => s + l.needsReviewCount, 0);

  // ---------- 화면 ----------

  return (
    <div className="finance-page">

      <div className="finance-summary">
        <span>남은 원금 합계</span>
        <strong>{won(totalRemaining)}</strong>
        <small>
          월 상환 {won(totalMonthly)} · 지금까지 낸 이자 {won(totalInterest)}
        </small>
        {totalReview > 0 && (
          <div className="notice notice-warning" style={{ marginTop: 10, marginBottom: 0 }}>
            원금·이자 구분이 없는 상환이 {totalReview}건 있어요. 그만큼 남은 원금이 실제보다 많게 보일 수 있어요.
          </div>
        )}
      </div>

      <div className="list-toolbar">
        <span className="text-muted">대출 {loans.length}건</span>
        <button className="button-primary fab-on-mobile" onClick={() => setIsFormOpen(true)} aria-label="대출 등록">
          <span aria-hidden="true">+</span>
          <span className="fab-label"> 대출 등록</span>
        </button>
      </div>

      {error && <div className="stats-error" role="alert">{error}</div>}

      <ul className="loan-list">
        {loans.map(loan => {
          const ratio = loan.principalAmount > 0
            ? Math.min(100, (loan.repaidPrincipal / loan.principalAmount) * 100)
            : 0;
          return (
            <li key={loan.id}>
              <Link to={`/loans/${loan.id}`} className="loan-card">
                <div className="loan-card-head">
                  <strong>{loan.name}</strong>
                  {loan.lender && <span className="text-muted">{loan.lender}</span>}
                  {loan.needsReviewCount > 0 && (
                    <span className="pill pill-warning">확인 필요 {loan.needsReviewCount}</span>
                  )}
                </div>
                <div className="loan-card-amount">
                  <span>남은 원금</span>
                  <strong>{won(loan.remainingPrincipal)}</strong>
                  <small className="text-muted">/ {won(loan.principalAmount)}</small>
                </div>
                <div className="loan-progress" aria-label={`원금 ${Math.round(ratio)}% 상환`}>
                  <div style={{ width: `${ratio}%` }} />
                </div>
                <div className="loan-card-meta">
                  {loan.monthlyPayment != null && <span>월 {won(loan.monthlyPayment)}</span>}
                  {loan.interestRate != null && <span>연 {loan.interestRate}%</span>}
                  {loan.maturityDate && <span>만기 {loan.maturityDate}</span>}
                  <span>이자 누적 {won(loan.totalInterest)}</span>
                </div>
              </Link>
            </li>
          );
        })}
        {!loading && loans.length === 0 && !error && (
          <li className="finance-empty">등록된 대출이 없어요. 차 할부 같은 대출을 등록해 보세요.</li>
        )}
      </ul>

      {isFormOpen && (
        <LoanFormModal
          loan={null}
          onClose={() => setIsFormOpen(false)}
          onSaved={() => { setIsFormOpen(false); load(); }}
        />
      )}

    </div>
  );
}
