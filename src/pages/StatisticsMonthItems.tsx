import { useEffect, useState } from 'react';

import {
  fetchExpenses,
  fetchLoan,
  fetchLoans,
  fetchPayments,
  fetchSettlements
} from '../api';

import { EXPENSE_CATEGORY_LABELS, PAYMENT_STATUS_LABELS } from '../types';

import { lastDayOf, minusWon, shortDate, won } from './statistics';

const LIST_SIZE = 100;

interface Row {
  id: number;
  date: string;
  title: string;
  sub?: string;
  amount: string;
}

interface Items {
  count: number;
  rows: Row[];
}

const loadPayments = async (month: string, customerId?: number): Promise<Items> => {
  const page = await fetchPayments({
    startDate: `${month}-01`, endDate: lastDayOf(month), customerId, size: LIST_SIZE
  });
  return {
    count: page.totalElements,
    rows: page.content.map(p => ({
      id: p.id,
      date: p.paymentDate,
      title: p.customerName,
      sub: p.notes ?? undefined,
      amount: won(p.amount)
    }))
  };
};

const loadExpenses = async (month: string): Promise<Items> => {
  const page = await fetchExpenses({ yearMonth: month, size: LIST_SIZE });
  return {
    count: page.totalElements,
    rows: page.content.map(e => ({
      id: e.id,
      date: e.expenseDate,
      title: EXPENSE_CATEGORY_LABELS[e.category],
      sub: e.memo ?? undefined,
      amount: minusWon(e.amount)
    }))
  };
};

const loadRepayments = async (month: string): Promise<Items> => {
  const loans = await fetchLoans();
  const details = await Promise.all(loans.map(l => fetchLoan(l.id)));
  const rows = details
    .flatMap(d => d.repayments.map(r => ({ ...r, loanName: d.loan.name })))
    .filter(r => r.repaymentDate.startsWith(month))
    .sort((a, b) => b.repaymentDate.localeCompare(a.repaymentDate) || b.id - a.id)
    .map(r => ({
      id: r.id,
      date: r.repaymentDate,
      title: r.loanName,
      sub: r.needsReview
        ? '원금·이자 확인 필요'
        : `원금 ${won(r.principalAmount ?? 0)} · 이자 ${won(r.interestAmount ?? 0)}`,
      amount: minusWon(r.amount)
    }));
  return { count: rows.length, rows };
};

const loadTrips = async (month: string, customerId?: number): Promise<Items> => {
  const page = await fetchSettlements({
    startDate: `${month}-01`, endDate: lastDayOf(month), customerId, size: LIST_SIZE
  });
  return {
    count: page.totalElements,
    rows: page.content.map(t => ({
      id: t.id,
      date: t.itemDate,
      title: t.origin === t.destination || !t.destination
        ? t.origin
        : `${t.origin} → ${t.destination}`,
      sub: [t.customerName, t.paymentStatus && PAYMENT_STATUS_LABELS[t.paymentStatus]]
        .filter(Boolean).join(' · '),
      amount: won(t.amount)
    }))
  };
};

interface Section {
  title: string;
  note?: string;
  items: Items | null; // null = 불러오지 못함
}

interface Props {
  month: string;
  customerId?: number;
}

// 통계 월 화면: 그 달의 입금·지출·대출 상환·운행 내역 (내역이 없는 묶음은 숨긴다)
export default function StatisticsMonthItems({ month, customerId }: Props) {

  const [sections, setSections] = useState<Section[] | null>(null);

  useEffect(() => {
    let alive = true;
    setSections(null);

    const sources: { title: string; note?: string; load: Promise<Items> }[] = [
      { title: '입금', load: loadPayments(month, customerId) },
      // 지출·대출에는 거래처가 없다
      ...(customerId === undefined
        ? [
            { title: '지출', load: loadExpenses(month) },
            { title: '대출 상환', load: loadRepayments(month) }
          ]
        : []),
      {
        title: '운행',
        note: '부가세 별도 금액이고, 남은 돈 계산에는 들어가지 않아요.',
        load: loadTrips(month, customerId)
      }
    ];

    // 하나가 실패해도 나머지는 보여준다
    Promise.all(sources.map(async ({ title, note, load }) => ({
      title,
      note,
      items: await load.catch(() => null)
    }))).then(result => { if (alive) setSections(result); });

    return () => { alive = false; };
  }, [month, customerId]);

  if (!sections) return <div className="stats-empty">내역을 불러오는 중…</div>;

  const visible = sections.filter(s => s.items === null || s.items.count > 0);
  if (visible.length === 0) return <div className="stats-empty">이 달에는 내역이 없어요.</div>;

  return (
    <>
      {visible.map(({ title, note, items }) => (
        <section key={title} className="stats-section">
          <h2>{title}{items && <small>{items.count}건</small>}</h2>
          {note && <p>{note}</p>}
          {items ? (
            <ul>
              {items.rows.map(r => (
                <li key={r.id}>
                  <time dateTime={r.date}>{shortDate(r.date)}</time>
                  <div>
                    <span>{r.title}</span>
                    {r.sub && <small>{r.sub}</small>}
                  </div>
                  <b>{r.amount}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className="stats-error" role="alert">{title} 내역을 불러오지 못했어요.</div>
          )}
          {items && items.count > items.rows.length && (
            <div className="stats-empty">최근 {items.rows.length}건만 보여줘요.</div>
          )}
        </section>
      ))}
    </>
  );
}
