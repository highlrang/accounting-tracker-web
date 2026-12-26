import { useEffect, useState } from 'react';

import './ReceivableSummary.css';

import { fetchReceivables } from '../api';
import type { ReceivablesResponse } from '../types';

interface ReceivableSummaryProps {
  // 목록을 다시 불러올 때마다 바뀌는 값. 등록·수정·매칭 후 금액을 맞춘다.
  refreshKey: unknown;
}

// 아직 받을 돈: 검색 조건과 상관없는 전체 미수금 합계
export default function ReceivableSummary({ refreshKey }: ReceivableSummaryProps) {

  const [data, setData] = useState<ReceivablesResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchReceivables()
      .then(r => {
        if (!alive) return;
        setData(r);
        setFailed(false);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [refreshKey]);

  return (
    <div className="receivable-summary">
      <span>
        아직 받을 돈
        {data && !failed && (
          <small>
            {data.totalCount > 0 ? `전체 미수금 ${data.totalCount}건` : '미수금 없음'}
          </small>
        )}
      </span>
      <b>
        {failed
          ? '불러오지 못했어요'
          : data
            ? `${Math.round(data.totalExpectedAmount).toLocaleString('ko-KR')}원`
            : '-'}
      </b>
    </div>
  );
}
