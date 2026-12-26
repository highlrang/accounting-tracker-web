import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import '../App.css';
import '../components/Form.css';
import './FinancePages.css';

import Modal from '../components/Modal';
import Pagination from '../components/Pagination';
import MoneyInput from '../components/MoneyInput';
import { notify, confirmDialog } from '../components/feedback';

import {
  fetchExpenses,
  fetchExpenseSummary,
  addExpense,
  updateExpense,
  deleteExpense
} from '../api';

import type {
  Expense,
  ExpenseCategory,
  ExpenseSummary
} from '../types';

import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS
} from '../types';

const PAGE_SIZE = 20;

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;

const pad = (n: number) => String(n).padStart(2, '0');

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const toYearMonth = (y: number, m: number) => `${y}-${pad(m)}`;

const getErrorMessage = (e: unknown) =>
  e instanceof Error ? e.message : '처리 중 오류가 발생했습니다.';

interface FormState {
  expenseDate: string;
  category: ExpenseCategory;
  amount: string;
  memo: string;
}

const emptyForm = (): FormState => ({
  expenseDate: today(),
  category: 'FUEL',
  amount: '',
  memo: ''
});

export default function ExpensePage() {

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [category, setCategory] = useState<ExpenseCategory | ''>('');
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<Expense[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [busy, setBusy] = useState(false);

  const yearMonth = toYearMonth(year, month);
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth() + 1;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, sum] = await Promise.all([
        fetchExpenses({
          yearMonth,
          category: category || undefined,
          page,
          size: PAGE_SIZE
        }),
        fetchExpenseSummary(yearMonth)
      ]);
      setItems(list.content);
      setTotalPages(list.totalPages);
      setSummary(sum);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [yearMonth, category, page]);

  useEffect(() => { load(); }, [load]);

  const moveMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
    setPage(0);
  };

  const openAdd = () => {
    setEditing(null);
    const f = emptyForm();
    // 지난달을 보고 있으면 그 달 1일을 기본 날짜로
    if (!isCurrentMonth) f.expenseDate = `${yearMonth}-01`;
    setForm(f);
    setIsFormOpen(true);
  };

  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setForm({
      expenseDate: expense.expenseDate,
      category: expense.category,
      amount: String(Math.round(expense.amount)),
      memo: expense.memo ?? ''
    });
    setIsFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();

    if (!form.expenseDate || !form.amount || Number(form.amount) <= 0) {
      notify('날짜와 금액을 입력해 주세요.');
      return;
    }

    setBusy(true);
    try {
      const request = {
        expenseDate: form.expenseDate,
        category: form.category,
        amount: Number(form.amount),
        memo: form.memo.trim() || null
      };
      if (editing) {
        await updateExpense(editing.id, request);
      } else {
        await addExpense(request);
      }
      notify(editing ? '지출을 수정했어요.' : '지출을 등록했어요.', 'success');
      setIsFormOpen(false);
      await load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!await confirmDialog('이 지출을 삭제할까요?', {
      title: '지출 삭제', confirmText: '삭제', danger: true
    })) return;

    setBusy(true);
    try {
      await deleteExpense(editing.id);
      notify('지출을 삭제했어요.', 'success');
      setIsFormOpen(false);
      await load();
    } catch (err) {
      notify(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="finance-page">

      <div className="month-picker">
        <button type="button" aria-label="이전 달" onClick={() => moveMonth(-1)}>‹</button>
        <strong>{year}년 {month}월</strong>
        <button type="button" aria-label="다음 달" disabled={isCurrentMonth}
          onClick={() => moveMonth(1)}>›</button>
      </div>

      <div className="finance-summary">
        <span>이번 달 지출</span>
        <strong>{summary ? won(summary.totalAmount) : '-'}</strong>
        <small>{summary ? `${summary.count}건` : ' '}</small>
        {summary && summary.byCategory.length > 0 && (
          <div className="category-totals">
            {summary.byCategory.map(c => (
              <span key={c.category}>
                {EXPENSE_CATEGORY_LABELS[c.category]} <b>{won(c.amount)}</b>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="chip-filter" role="group" aria-label="분류">
        <button type="button" className={category === '' ? 'is-active' : undefined}
          onClick={() => { setCategory(''); setPage(0); }}>전체</button>
        {EXPENSE_CATEGORIES.map(c => (
          <button key={c} type="button" className={category === c ? 'is-active' : undefined}
            onClick={() => { setCategory(c); setPage(0); }}>
            {EXPENSE_CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      <div className="list-toolbar">
        <span className="text-muted">
          {category ? EXPENSE_CATEGORY_LABELS[category] : '전체'} 지출
        </span>
        <button className="button-primary fab-on-mobile" onClick={openAdd} aria-label="지출 등록">
          <span aria-hidden="true">+</span>
          <span className="fab-label"> 지출 등록</span>
        </button>
      </div>

      {error && <div className="stats-error" role="alert">{error}</div>}

      <ul className="finance-list">
        {items.map(item => (
          <li key={item.id}>
            <button type="button" className="finance-row" onClick={() => openEdit(item)}>
              <div className="finance-row-main">
                <strong>{item.expenseDate.slice(5).replace('-', '/')}</strong>
                <span className="pill pill-muted">{EXPENSE_CATEGORY_LABELS[item.category]}</span>
                {item.memo && <span className="text-muted finance-memo">{item.memo}</span>}
              </div>
              <strong className="num">{won(item.amount)}</strong>
            </button>
          </li>
        ))}
        {!loading && items.length === 0 && !error && (
          <li className="finance-empty">이 달에 등록된 지출이 없어요.</li>
        )}
      </ul>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} disabled={loading} />

      <Modal isOpen={isFormOpen} onClose={() => { if (!busy) setIsFormOpen(false); }}>
        <form className="form-container" onSubmit={handleSave}>

          <h2>{editing ? '지출 수정' : '지출 등록'}</h2>

          <div className="form-content-scrollable">
            <div className="form-row">

              <div className="form-group">
                <label htmlFor="expenseDate">날짜</label>
                <input id="expenseDate" type="date" value={form.expenseDate} required
                  disabled={busy}
                  onChange={e => setForm(f => ({ ...f, expenseDate: e.target.value }))} />
              </div>

              <div className="form-group">
                <label>분류</label>
                <div className="chip-filter is-form">
                  {EXPENSE_CATEGORIES.map(c => (
                    <button key={c} type="button" disabled={busy}
                      className={form.category === c ? 'is-active' : undefined}
                      onClick={() => setForm(f => ({ ...f, category: c }))}>
                      {EXPENSE_CATEGORY_LABELS[c]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="expenseAmount">금액</label>
                <MoneyInput id="expenseAmount" value={form.amount} disabled={busy} required
                  onChange={v => setForm(f => ({ ...f, amount: v }))} />
              </div>

              <div className="form-group">
                <label htmlFor="expenseMemo">메모</label>
                <input id="expenseMemo" type="text" maxLength={255} value={form.memo}
                  placeholder="예: 타이어 교체, 경부고속도로"
                  disabled={busy}
                  onChange={e => setForm(f => ({ ...f, memo: e.target.value }))} />
              </div>

            </div>
          </div>

          <div className="form-actions" style={{ justifyContent: editing ? 'space-between' : 'flex-end' }}>
            {editing && (
              <button type="button" className="button-danger" disabled={busy} onClick={handleDelete}>
                삭제
              </button>
            )}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" className="button-primary" disabled={busy}>
                {busy ? '저장 중…' : '저장'}
              </button>
              <button type="button" className="button-secondary" disabled={busy}
                onClick={() => setIsFormOpen(false)}>
                취소
              </button>
            </div>
          </div>

        </form>
      </Modal>

    </div>
  );
}
