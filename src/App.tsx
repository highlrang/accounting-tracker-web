
import { useEffect } from 'react';
import { Routes, Route, NavLink, useLocation } from 'react-router-dom';

import SettlementPage from './pages/SettlementPage';
import PaymentPage from './pages/PaymentPage';
import CustomerPage from './pages/CustomerPage';
import StatisticsHome from './pages/StatisticsHome';
import ExpensePage from './pages/ExpensePage';
import LoanPage from './pages/LoanPage';
import LoanDetailPage from './pages/LoanDetailPage';

import './App.css';
import { FeedbackHost } from './components/feedback';

const PAGE_TITLES: Record<string, string> = {
  '/': '운행',
  '/payments': '입금',
  '/expenses': '지출',
  '/loans': '대출',
  '/stats': '통계',
  '/customers': '거래처 관리'
};

function App() {

  const { pathname } = useLocation();

  // 탭(화면)을 옮기면 스크롤을 맨 위로
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  return (
    <div className="container">

      {/* 모바일 상단 바: 화면 제목 + 거래처 관리 */}
      <div className="top-bar">
        <strong>{PAGE_TITLES[pathname] ?? (pathname.startsWith('/loans/') ? '대출' : '')}</strong>
        <NavLink to="/customers" className="top-bar-link">
          ⚙ 거래처
        </NavLink>
      </div>

      <header className="app-header">
        <nav>
          <NavLink to="/" end>
            운행
          </NavLink>

          <NavLink to="/payments">
            입금
          </NavLink>

          <NavLink to="/expenses">
            지출
          </NavLink>

          <NavLink to="/loans">
            대출
          </NavLink>

          <NavLink to="/stats">
            통계
          </NavLink>

          <NavLink to="/customers" className="nav-settings">
            ⚙ 거래처 관리
          </NavLink>
        </nav>
      </header>

      <main>
        <Routes>
          <Route
            path="/"
            element={<SettlementPage />}
          />

          <Route
            path="/payments"
            element={<PaymentPage />}
          />

          <Route
            path="/customers"
            element={<CustomerPage />}
          />

          <Route
            path="/expenses"
            element={<ExpensePage />}
          />

          <Route
            path="/loans"
            element={<LoanPage />}
          />

          <Route
            path="/loans/:loanId"
            element={<LoanDetailPage />}
          />

          <Route
            path="/stats"
            element={<StatisticsHome />}
          />
        </Routes>
      </main>

      <FeedbackHost />

    </div>
  );
}

export default App;
