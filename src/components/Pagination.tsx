import { useEffect, useRef, useState } from 'react';

// 좁은 화면에서는 번호를 3개만 보여준다 (« ‹ 3 4 5 › » 가 한 줄에 들어가도록)
const NARROW_QUERY = '(max-width: 480px)';

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

// 목록 시작으로 볼 요소 (페이지 이동 버튼보다 앞에 있는 형제 요소 중 가장 가까운 것)
const DEFAULT_ANCHOR = '.list-toolbar, .settlement-table, table';

// 화면 위에 고정된 바(데스크톱 상단 메뉴 / 모바일 상단 바) 높이
const getStickyOffset = (): number => {
  for (const selector of ['.top-bar', '.app-header']) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none') continue;
    if (style.position === 'sticky' || style.position === 'fixed') {
      const rect = el.getBoundingClientRect();
      // 화면 아래쪽에 붙은 바(모바일 하단 탭)는 제외
      if (rect.top <= 0 + 1) return rect.height;
    }
  }
  return 0;
};

// 목록 시작이 화면 위쪽에 이미 보이면 그대로, 아니면 그 위치로 이동
const scrollToListStart = (anchor: HTMLElement | null) => {

  const prefersReduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  const offset = getStickyOffset() + 8;

  if (!anchor) {
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    return;
  }

  const top = anchor.getBoundingClientRect().top;

  const alreadyVisible =
    top >= offset - 1 &&
    top <= window.innerHeight * 0.5;

  if (!alreadyVisible) {
    window.scrollTo({
      top: window.scrollY + top - offset,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  }

  // 키보드·스크린리더 사용자를 위해 포커스도 목록 시작으로
  if (!anchor.hasAttribute('tabindex')) {
    anchor.setAttribute('tabindex', '-1');
  }
  anchor.focus({ preventScroll: true });
};

interface PaginationProps {
  // 0부터 시작
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  disabled?: boolean;
  // 목록 시작 요소 선택자 (기본: 총 N건 줄 또는 표)
  anchorSelector?: string;
}

// 공통 페이지 이동: « ‹ 1 2 [3] 4 5 › »
export default function Pagination({
  page,
  totalPages,
  onChange,
  disabled,
  anchorSelector = DEFAULT_ANCHOR
}: PaginationProps) {

  const navRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow();

  if (totalPages <= 1) return null;

  const findAnchor = (): HTMLElement | null => {
    let el = navRef.current?.previousElementSibling ?? null;
    let found: HTMLElement | null = null;
    // 가장 앞쪽(목록 시작)에 있는 후보를 고른다
    while (el) {
      if (el instanceof HTMLElement && el.matches(anchorSelector)) {
        found = el;
      }
      if (el.matches('.search-panel, .stats-cards')) break;
      el = el.previousElementSibling;
    }
    return found;
  };

  const go = (next: number) => {
    if (next < 0 || next >= totalPages || next === page) return;
    onChange(next);
    scrollToListStart(findAnchor());
  };

  // 현재 페이지 기준 번호 개수: 넓은 화면 5개, 좁은 화면 3개
  const windowSize = narrow ? 3 : 5;
  let start = Math.max(0, page - Math.floor(windowSize / 2));
  const end = Math.min(totalPages, start + windowSize);
  start = Math.max(0, end - windowSize);

  const pages = Array.from({ length: end - start }, (_, i) => start + i);

  return (
    <nav ref={navRef} className="pagination" aria-label="페이지 이동">

      <button type="button" disabled={disabled || page === 0}
        onClick={() => go(0)} aria-label="첫 페이지">«</button>

      <button type="button" disabled={disabled || page === 0}
        onClick={() => go(page - 1)} aria-label="이전 페이지">‹</button>

      {pages.map(p => (
        <button
          key={p}
          type="button"
          className={p === page ? 'is-current' : undefined}
          aria-current={p === page ? 'page' : undefined}
          disabled={disabled}
          onClick={() => go(p)}
        >
          {p + 1}
        </button>
      ))}

      <button type="button" disabled={disabled || page + 1 >= totalPages}
        onClick={() => go(page + 1)} aria-label="다음 페이지">›</button>

      <button type="button" disabled={disabled || page + 1 >= totalPages}
        onClick={() => go(totalPages - 1)} aria-label="마지막 페이지">»</button>

      {/* 번호가 다 안 보일 때 전체 페이지 수 안내 */}
      {totalPages > windowSize && (
        <span className="pagination-total">{page + 1} / {totalPages}</span>
      )}

    </nav>
  );
}
