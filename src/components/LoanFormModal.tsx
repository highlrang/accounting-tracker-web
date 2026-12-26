import { useState } from 'react';
import type { FormEvent } from 'react';

import './Form.css';

import Modal from './Modal';
import MoneyInput from './MoneyInput';
import { notify, confirmDialog } from './feedback';

import { addLoan, updateLoan, deleteLoan } from '../api';
import type { Loan, LoanRequest } from '../types';

import { toStr, useAction } from '../pages/finance';

interface LoanForm {
  name: string;
  lender: string;
  principalAmount: string;
  interestRate: string;
  monthlyPayment: string;
  startDate: string;
  maturityDate: string;
  memo: string;
}

const toForm = (loan: Loan | null): LoanForm => ({
  name: loan?.name ?? '',
  lender: loan?.lender ?? '',
  principalAmount: toStr(loan?.principalAmount),
  interestRate: loan?.interestRate == null ? '' : String(loan.interestRate),
  monthlyPayment: toStr(loan?.monthlyPayment),
  startDate: loan?.startDate ?? '',
  maturityDate: loan?.maturityDate ?? '',
  memo: loan?.memo ?? ''
});

interface LoanFormModalProps {
  loan: Loan | null; // null 이면 새로 등록
  onClose: () => void;
  onSaved: () => void;
  onDeleted?: () => void;
}

// 대출 등록·수정. 열 때마다 새로 만들어서 처음 값으로 시작한다.
export default function LoanFormModal({ loan, onClose, onSaved, onDeleted }: LoanFormModalProps) {

  const { busy, run } = useAction();
  const [loanForm, setLoanForm] = useState<LoanForm>(() => toForm(loan));

  const save = (e: FormEvent) => {
    e.preventDefault();

    if (!loanForm.name.trim() || !loanForm.principalAmount) {
      notify('대출 이름과 원금을 입력해 주세요.');
      return;
    }

    if (loanForm.interestRate !== '' && !/^\d{1,3}(\.\d{1,3})?$/.test(loanForm.interestRate)) {
      notify('이자율은 숫자로 입력해 주세요. (예: 5.9)');
      return;
    }

    const request: LoanRequest = {
      name: loanForm.name.trim(),
      lender: loanForm.lender.trim() || null,
      principalAmount: Number(loanForm.principalAmount),
      interestRate: loanForm.interestRate === '' ? null : Number(loanForm.interestRate),
      monthlyPayment: loanForm.monthlyPayment === '' ? null : Number(loanForm.monthlyPayment),
      startDate: loanForm.startDate || null,
      maturityDate: loanForm.maturityDate || null,
      memo: loanForm.memo.trim() || null
    };

    run(async () => {
      if (loan) {
        await updateLoan(loan.id, request);
      } else {
        await addLoan(request);
      }
      notify(loan ? '대출 정보를 수정했어요.' : '대출을 등록했어요.', 'success');
      onSaved();
    });
  };

  const remove = async () => {
    if (!loan) return;
    if (!await confirmDialog(
      `"${loan.name}"을(를) 삭제할까요? 상환 내역도 함께 삭제돼요.`,
      { title: '대출 삭제', confirmText: '삭제', danger: true }
    )) return;

    run(async () => {
      await deleteLoan(loan.id);
      notify('대출을 삭제했어요.', 'success');
      onDeleted?.();
    });
  };

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }}>
      <form className="form-container" onSubmit={save}>
        <h2>{loan ? '대출 수정' : '대출 등록'}</h2>
        <div className="form-content-scrollable">
          <div className="form-row loan-form">

            <div className="form-group span-2">
              <label htmlFor="loanName">대출 이름</label>
              <input id="loanName" type="text" maxLength={100} required value={loanForm.name}
                placeholder="예: 차 할부" disabled={busy}
                onChange={e => setLoanForm(f => ({ ...f, name: e.target.value }))} />
            </div>

            <div className="form-group span-2">
              <label htmlFor="loanLender">대출 기관 (선택)</label>
              <input id="loanLender" type="text" maxLength={100} value={loanForm.lender}
                placeholder="예: OO캐피탈" disabled={busy}
                onChange={e => setLoanForm(f => ({ ...f, lender: e.target.value }))} />
            </div>

            <div className="form-group span-2">
              <label htmlFor="loanPrincipal">빌린 원금</label>
              <MoneyInput id="loanPrincipal" value={loanForm.principalAmount} required disabled={busy}
                onChange={v => setLoanForm(f => ({ ...f, principalAmount: v }))} />
            </div>

            <div className="form-group">
              <label htmlFor="loanMonthly">월 상환액 (선택)</label>
              <MoneyInput id="loanMonthly" value={loanForm.monthlyPayment} disabled={busy}
                onChange={v => setLoanForm(f => ({ ...f, monthlyPayment: v }))} />
            </div>

            <div className="form-group">
              <label htmlFor="loanRate">연 이자율 % (선택)</label>
              <input id="loanRate" type="text" inputMode="decimal" value={loanForm.interestRate}
                placeholder="예: 5.9" disabled={busy}
                onChange={e => {
                  const v = e.target.value.replace(/[^0-9.]/g, '');
                  if (/^\d{0,3}(\.\d{0,3})?$/.test(v)) setLoanForm(f => ({ ...f, interestRate: v }));
                }} />
            </div>

            <div className="form-group">
              <label htmlFor="loanStart">시작일 (선택)</label>
              <input id="loanStart" type="date" value={loanForm.startDate} disabled={busy}
                onChange={e => setLoanForm(f => ({ ...f, startDate: e.target.value }))} />
            </div>

            <div className="form-group">
              <label htmlFor="loanMaturity">만기일 (선택)</label>
              <input id="loanMaturity" type="date" value={loanForm.maturityDate} disabled={busy}
                onChange={e => setLoanForm(f => ({ ...f, maturityDate: e.target.value }))} />
            </div>

            <div className="form-group span-2">
              <label htmlFor="loanMemo">메모</label>
              <input id="loanMemo" type="text" maxLength={255} value={loanForm.memo} disabled={busy}
                onChange={e => setLoanForm(f => ({ ...f, memo: e.target.value }))} />
            </div>

          </div>
        </div>
        <div className="form-actions" style={{ justifyContent: loan ? 'space-between' : 'flex-end' }}>
          {loan && (
            <button type="button" className="button-danger" disabled={busy}
              onClick={remove}>삭제</button>
          )}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="button-primary" disabled={busy}>
              {busy ? '저장 중…' : '저장'}
            </button>
            <button type="button" className="button-secondary" disabled={busy}
              onClick={onClose}>취소</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
