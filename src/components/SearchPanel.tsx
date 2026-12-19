import { useState } from 'react';
import type { ReactNode } from 'react';

interface SearchPanelProps {
  children: ReactNode;
  // 접힌 상태에서 보여줄 현재 조건 요약 (모바일)
  summary?: string;
}

// 검색 조건 영역. 모바일에서는 기본으로 접어서 목록이 먼저 보이게 한다.
export default function SearchPanel({ children, summary }: SearchPanelProps) {

  const [open, setOpen] = useState(false);

  return (
    <div className={`search-panel${open ? ' is-open' : ''}`}>

      <button
        type="button"
        className="search-panel-toggle"
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
      >
        <span>검색 조건</span>
        <span className="search-panel-summary">
          {summary ?? ''}
        </span>
        <span aria-hidden="true" className="search-panel-chevron">
          ▾
        </span>
      </button>

      <div className="search-bar">
        {children}
      </div>

    </div>
  );
}
