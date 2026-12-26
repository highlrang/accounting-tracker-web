import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import '../App.css';
import './FinancePages.css';

import LoanFormModal from '../components/LoanFormModal';
import RepaymentFormModal from '../components/RepaymentFormModal';

import { fetchLoan } from '../api';
import type { LoanDetail, LoanRepayment } from '../types';

import { getErrorMessage, won } from './finance';

type Tab = 'repayments' | 'info';

const TABS: { key: Tab; label: string }[] = [
  { key: 'repayments', label: '상환 내역' },
  { key: 'info', label: '대출 정보' }
];

// 대출 상세: 남은 원금 + 상환 내역 / 대출 정보 탭
export default function LoanDetailPage() {

  const loanId = Number(useParams().loanId);
  const navigate = useNavigate();

  // 새로고침해도 보던 탭이 그대로이도록 주소에 담아 둔다
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'info' ? 'info' : 'repayments';

  const [detail, setDetail] = useState<LoanDetail | null>(null);
  const [error, setError] = useState('');

  const [isLoanFormOpen, setIsLoanFormOpen] = useState(false);
  // undefined = 닫힘, null = 새로 추가
  const [editing, setEditing] = useState<LoanRepayment | null | undefined>(undefined);

  const load = useCallback(async () => {
    setError('');
    try {
      setDetail(await fetchLoan(loanId));
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }, [loanId]);

  useEffect(() => { load(); }, [load]);

  const head = (
    <div className="loan-head">
      <Link to="/loans">‹ 대출</Link>
      <strong>{detail?.loan.name ?? ''}</strong>
    </div>
  );

  if (!detail) {
    return (
      <div className="finance-page">
        {head}
        {error
          ? <div className="stats-error" role="alert">{error}</div>
          : <div className="finance-empty">불러오는 중…</div>}
      </div>
    );
  }

  const { loan, repayments } = detail;

  const ratio = loan.principalAmount > 0
    ? Math.min(100, (loan.repaidPrincipal / loan.principalAmount) * 100)
    : 0;

  const info: [string, string | null][] = [
    ['대출 기관', loan.lender],
    ['빌린 원금', won(loan.principalAmount)],
    ['월 상환액', loan.monthlyPayment != null ? won(loan.monthlyPayment) : null],
    ['연 이자율', loan.interestRate != null ? `${loan.interestRate}%` : null],
    ['시작일', loan.startDate],
    ['만기일', loan.maturityDate],
    ['메모', loan.memo]
  ];

  return (
    <div className="finance-page">

      {head}

      {error && <div className="stats-error" role="alert">{error}</div>}

      <div className="finance-summary loan-overview">
        <span>남은 원금</span>
        <strong>{won(loan.remainingPrincipal)}</strong>
        <div className="loan-progress" aria-label={`원금 ${Math.round(ratio)}% 상환`}>
          <div style={{ width: `${ratio}%` }} />
        </div>
        <small>
          갚은 원금 {won(loan.repaidPrincipal)} ({Math.round(ratio)}%) · 낸 이자 {won(loan.totalInterest)}
        </small>
      </div>

      <div className="loan-tabs" role="tablist" aria-label="대출 상세">
        {TABS.map(t => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`loan-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls="loan-tab-panel"
            onClick={() => setParams(t.key === 'info' ? { tab: 'info' } : {}, { replace: true })}
          >
            {t.label}{t.key === 'repayments' ? ` ${repayments.length}` : ''}
          </button>
        ))}
      </div>

      <div className="loan-tab-panel" role="tabpanel" id="loan-tab-panel" aria-labelledby={`loan-tab-${tab}`}>

        {tab === 'repayments' ? (
          <>
            {loan.needsReviewCount > 0 && (
              <div className="notice notice-warning" style={{ margin: 0 }}>
                원금·이자 구분이 없는 상환이 {loan.needsReviewCount}건 있어요. 눌러서 채우면 남은 원금이 맞게 계산돼요.
              </div>
            )}

            <div className="list-toolbar">
              <span className="text-muted">총 {repayments.length}건 · {won(loan.totalRepaid)}</span>
              <button className="button-primary fab-on-mobile" onClick={() => setEditing(null)} aria-label="상환 추가">
                <span aria-hidden="true">+</span>
                <span className="fab-label"> 상환 추가</span>
              </button>
            </div>

            <ul className="finance-list">
              {repayments.map(r => (
                <li key={r.id}>
                  <button type="button" className="finance-row" onClick={() => setEditing(r)}>
                    <div className="finance-row-main">
                      <strong>{r.repaymentDate}</strong>
                      {r.needsReview ? (
                        <span className="pill pill-warning">원금·이자 확인 필요</span>
                      ) : (
                        <span className="text-muted">
                          원금 {won(r.principalAmount ?? 0)} · 이자 {won(r.interestAmount ?? 0)}
                        </span>
                      )}
                      {r.memo && <span className="text-muted finance-memo">{r.memo}</span>}
                    </div>
                    <strong className="num">{won(r.amount)}</strong>
                  </button>
                </li>
              ))}
              {repayments.length === 0 && (
                <li className="finance-empty">아직 상환 내역이 없어요.</li>
              )}
            </ul>
          </>
        ) : (
          <>
            <dl className="loan-info">
              {info.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value || '-'}</dd></div>
              ))}
            </dl>
            <button type="button" className="button-secondary" onClick={() => setIsLoanFormOpen(true)}>
              대출 정보 수정
            </button>
          </>
        )}

      </div>

      {isLoanFormOpen && (
        <LoanFormModal
          loan={loan}
          onClose={() => setIsLoanFormOpen(false)}
          onSaved={() => { setIsLoanFormOpen(false); load(); }}
          onDeleted={() => navigate('/loans', { replace: true })}
        />
      )}

      {editing !== undefined && (
        <RepaymentFormModal
          loan={loan}
          repayment={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); load(); }}
        />
      )}

    </div>
  );
}
