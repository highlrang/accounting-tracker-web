import { useState } from 'react';
import type { FormEvent } from 'react';

import './Form.css';

import Modal from './Modal';
import MoneyInput from './MoneyInput';
import { notify, confirmDialog } from './feedback';

import { addLoanRepayment, updateLoanRepayment, deleteLoanRepayment } from '../api';
import type { Loan, LoanRepayment } from '../types';

import { today, toStr, useAction } from '../pages/finance';

interface RepaymentForm {
  repaymentDate: string;
  amount: string;
  principalAmount: string;
  interestAmount: string;
  memo: string;
}

interface RepaymentFormModalProps {
  loan: Loan;
  repayment: LoanRepayment | null; // null 이면 새로 추가
  onClose: () => void;
  onSaved: () => void;
}

// 상환 추가·수정. 열 때마다 새로 만들어서 처음 값으로 시작한다.
export default function RepaymentFormModal({ loan, repayment, onClose, onSaved }: RepaymentFormModalProps) {

  const { busy, run } = useAction();

  const [repayForm, setRepayForm] = useState<RepaymentForm>(() => ({
    repaymentDate: repayment?.repaymentDate ?? today(),
    amount: toStr(repayment ? repayment.amount : loan.monthlyPayment),
    principalAmount: toStr(repayment?.principalAmount),
    interestAmount: toStr(repayment?.interestAmount),
    memo: repayment?.memo ?? ''
  }));

  // 마지막으로 직접 입력한 칸 (다른 칸을 자동 계산)
  const [lastEdited, setLastEdited] = useState<'principal' | 'interest' | null>(
    repayment?.principalAmount != null ? 'principal' : null
  );

  // 원금 또는 이자 중 하나를 입력하면 나머지를 상환액에서 뺀 값으로 채운다
  const updateRepay = (field: 'amount' | 'principalAmount' | 'interestAmount', value: string) => {
    setRepayForm(prev => {
      const next = { ...prev, [field]: value };
      const total = Number(next.amount || 0);
      const source = field === 'principalAmount' ? 'principal'
        : field === 'interestAmount' ? 'interest' : lastEdited;

      if (source === 'principal' && next.principalAmount !== '' && total > 0) {
        next.interestAmount = String(Math.max(0, total - Number(next.principalAmount)));
      } else if (source === 'interest' && next.interestAmount !== '' && total > 0) {
        next.principalAmount = String(Math.max(0, total - Number(next.interestAmount)));
      } else if (field !== 'amount' && value === '') {
        // 한 칸을 지우면 둘 다 비워서 "확인 필요"로
        next.principalAmount = '';
        next.interestAmount = '';
      }
      return next;
    });
    if (field === 'principalAmount') setLastEdited(value === '' ? null : 'principal');
    if (field === 'interestAmount') setLastEdited(value === '' ? null : 'interest');
  };

  const splitUnknown = repayForm.principalAmount === '' && repayForm.interestAmount === '';
  const splitOver =
    !splitUnknown &&
    Number(repayForm.principalAmount || 0) + Number(repayForm.interestAmount || 0) !==
      Number(repayForm.amount || 0);

  const save = (e: FormEvent) => {
    e.preventDefault();

    if (!repayForm.repaymentDate || !repayForm.amount || Number(repayForm.amount) <= 0) {
      notify('상환일과 상환액을 입력해 주세요.');
      return;
    }
    if (splitOver) {
      notify('원금과 이자의 합이 상환액과 같아야 해요.');
      return;
    }

    const request = {
      repaymentDate: repayForm.repaymentDate,
      amount: Number(repayForm.amount),
      // 구분을 모르면 둘 다 비워서 보낸다 (확인 필요)
      principalAmount: splitUnknown ? null : Number(repayForm.principalAmount || 0),
      interestAmount: splitUnknown ? null : Number(repayForm.interestAmount || 0),
      memo: repayForm.memo.trim() || null
    };

    run(async () => {
      if (repayment) {
        await updateLoanRepayment(loan.id, repayment.id, request);
      } else {
        await addLoanRepayment(loan.id, request);
      }
      notify(repayment ? '상환 내역을 수정했어요.' : '상환 내역을 등록했어요.', 'success');
      onSaved();
    });
  };

  const remove = async () => {
    if (!repayment) return;
    if (!await confirmDialog('이 상환 내역을 삭제할까요?', {
      title: '상환 삭제', confirmText: '삭제', danger: true
    })) return;

    run(async () => {
      await deleteLoanRepayment(loan.id, repayment.id);
      notify('상환 내역을 삭제했어요.', 'success');
      onSaved();
    });
  };

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }}>
      <form className="form-container" onSubmit={save}>
        <h2>{repayment ? '상환 수정' : '상환 추가'}</h2>
        <div className="form-content-scrollable">
          <div className="form-row loan-form">

            <div className="form-group span-2">
              <label htmlFor="repayDate">상환일</label>
              <input id="repayDate" type="date" required value={repayForm.repaymentDate} disabled={busy}
                onChange={e => setRepayForm(f => ({ ...f, repaymentDate: e.target.value }))} />
            </div>

            <div className="form-group span-2">
              <label htmlFor="repayAmount">나간 금액</label>
              <MoneyInput id="repayAmount" value={repayForm.amount} required disabled={busy}
                onChange={v => updateRepay('amount', v)} />
            </div>

            <div className="form-group">
              <label htmlFor="repayPrincipal">그중 원금</label>
              <MoneyInput id="repayPrincipal" value={repayForm.principalAmount} disabled={busy}
                placeholder="모르면 비워두기" onChange={v => updateRepay('principalAmount', v)} />
            </div>

            <div className="form-group">
              <label htmlFor="repayInterest">그중 이자</label>
              <MoneyInput id="repayInterest" value={repayForm.interestAmount} disabled={busy}
                placeholder="모르면 비워두기" onChange={v => updateRepay('interestAmount', v)} />
            </div>

            <div className="span-2">
              {splitUnknown ? (
                <div className="notice notice-warning" style={{ margin: 0 }}>
                  원금·이자를 비워 두면 <b>확인 필요</b>로 저장돼요. 상환 명세서를 보고 나중에 채우면 돼요.
                  한 칸만 입력하면 나머지는 자동으로 계산돼요.
                </div>
              ) : splitOver ? (
                <div className="notice notice-warning" style={{ margin: 0 }}>
                  원금과 이자의 합이 나간 금액과 달라요.
                </div>
              ) : (
                <p className="text-muted" style={{ margin: 0 }}>이자만 비용으로 집계돼요.</p>
              )}
            </div>

            <div className="form-group span-2">
              <label htmlFor="repayMemo">메모</label>
              <input id="repayMemo" type="text" maxLength={255} value={repayForm.memo} disabled={busy}
                onChange={e => setRepayForm(f => ({ ...f, memo: e.target.value }))} />
            </div>

          </div>
        </div>
        <div className="form-actions" style={{ justifyContent: repayment ? 'space-between' : 'flex-end' }}>
          {repayment && (
            <button type="button" className="button-danger" disabled={busy} onClick={remove}>삭제</button>
          )}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="submit" className="button-primary" disabled={busy || splitOver}>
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
