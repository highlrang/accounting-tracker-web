
import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef
} from 'react';

import {
  fetchSettlements,
  fetchCustomers
} from '../api';

import type {
  Settlement,
  Customer,
  PaymentStatus
} from '../types';

import {
  getPaymentStatus
} from '../types';

import '../App.css';
import SearchPanel from '../components/SearchPanel';
import Pagination from '../components/Pagination';
import { notify } from '../components/feedback';

type PeriodType =
  | 'by-period'
  | 'monthly'
  | 'yearly';

interface StatisticsFilters {
  period: PeriodType;
  startDate: string;
  endDate: string;
  customerId: string;
  paymentStatus: PaymentStatus | '';
}

interface AggregatedStat {
  period: string;

  count: number;
  amount: number;

  unpaidCount: number;
  unpaidAmount: number;

  autoMatchedCount: number;
  autoMatchedAmount: number;

  confirmedCount: number;
  confirmedAmount: number;
}

interface StoredStatisticsState {
  tempFilters: StatisticsFilters;
  filters: StatisticsFilters;
}

const ITEMS_PER_PAGE = 20;

const STATISTICS_STORAGE_KEY =
  'statisticsPageStateV3';


// ========================================
// 날짜 관련 함수
// ========================================

const getFormattedDate = (
  period: PeriodType,
  date: Date
): string => {

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    date.getDate()
  ).padStart(2, '0');

  if (period === 'yearly') {
    return String(year);
  }

  if (period === 'monthly') {
    return `${year}-${month}`;
  }

  return `${year}-${month}-${day}`;
};

const getDefaultDateRange = (
  period: PeriodType
) => {

  const today = new Date();

  if (
    period === 'monthly' ||
    period === 'yearly'
  ) {

    const formattedDate =
      getFormattedDate(period, today);

    return {
      startDate: formattedDate,
      endDate: formattedDate
    };
  }

  const oneMonthAgo = new Date(today);

  oneMonthAgo.setMonth(
    today.getMonth() - 1
  );

  return {
    startDate: getFormattedDate(
      'by-period',
      oneMonthAgo
    ),
    endDate: getFormattedDate(
      'by-period',
      today
    )
  };
};

const getDefaultFilters =
  (): StatisticsFilters => ({

    period: 'by-period',

    ...getDefaultDateRange('by-period'),

    customerId: '',
    paymentStatus: ''
  });

const getApiDateRange = (
  filters: StatisticsFilters
) => {

  const {
    period,
    startDate,
    endDate
  } = filters;

  if (period === 'yearly') {

    return {
      startDate: `${startDate}-01-01`,
      endDate: `${endDate}-12-31`
    };
  }

  if (period === 'monthly') {

    const [year, month] =
      endDate.split('-').map(Number);

    const lastDay = new Date(
      year,
      month,
      0
    ).getDate();

    return {
      startDate: `${startDate}-01`,
      endDate: `${endDate}-${String(lastDay).padStart(2, '0')}`
    };
  }

  return {
    startDate,
    endDate
  };
};


// ========================================
// 저장된 검색 조건
// ========================================

const readStoredStatisticsState =
  (): StoredStatisticsState | null => {

    if (typeof window === 'undefined') {
      return null;
    }

    try {

      const raw = window.localStorage.getItem(
        STATISTICS_STORAGE_KEY
      );

      if (!raw) return null;

      return JSON.parse(raw);

    } catch (error) {

      console.warn(
        'Failed to read statistics state:',
        error
      );

      return null;
    }
  };


// ========================================
// 통계 계산 함수
// ========================================

const createEmptyStat = (
  period: string
): AggregatedStat => ({

  period,

  count: 0,
  amount: 0,

  unpaidCount: 0,
  unpaidAmount: 0,

  autoMatchedCount: 0,
  autoMatchedAmount: 0,

  confirmedCount: 0,
  confirmedAmount: 0
});

const addSettlementToStat = (
  stat: AggregatedStat,
  item: Settlement
) => {

  const status = getPaymentStatus(item);

  stat.count += 1;
  stat.amount += item.amount;

  switch (status) {

    case 'PAID':

      stat.confirmedCount += 1;
      stat.confirmedAmount += item.amount;

      break;

    default:

      stat.unpaidCount += 1;
      stat.unpaidAmount += item.amount;

      break;
  }
};

const formatAmount = (
  amount: number
): string =>
  `${amount.toLocaleString('ko-KR', {
    maximumFractionDigits: 2
  })}원`;

const formatCount = (
  count: number
): string =>
  `${count.toLocaleString('ko-KR')}건`;


// ========================================
// 통계 화면
// ========================================

function StatisticsPage() {

  const storedState = useMemo(
    () => readStoredStatisticsState(),
    []
  );

  const [data, setData] =
    useState<Settlement[]>([]);

  const [customers, setCustomers] =
    useState<Customer[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [errorMessage, setErrorMessage] =
    useState('');

  const [customerError, setCustomerError] =
    useState('');

  const [tempFilters, setTempFilters] =
    useState<StatisticsFilters>({

      ...getDefaultFilters(),
      ...storedState?.tempFilters
    });

  const [filters, setFilters] =
    useState<StatisticsFilters>({

      ...getDefaultFilters(),
      ...storedState?.filters
    });

  const [statsPage, setStatsPage] =
    useState(0);

  const requestIdRef = useRef(0);


  // ========================================
  // 거래처 목록 조회
  // ========================================

  useEffect(() => {

    let cancelled = false;

    const loadCustomers = async () => {

      try {

        const result = await fetchCustomers();

        if (!cancelled) {
          setCustomers(result);
        }

      } catch (error) {

        if (!cancelled) {

          setCustomerError(
            error instanceof Error
              ? error.message
              : '거래처 목록 조회에 실패했습니다.'
          );
        }
      }
    };

    loadCustomers();

    return () => {
      cancelled = true;
    };

  }, []);


  // ========================================
  // 통계 대상 작업 전체 조회
  // ========================================

  const loadStatistics = useCallback(async () => {

    const requestId = ++requestIdRef.current;

    setLoading(true);
    setErrorMessage('');
    setData([]);

    try {

      const dateRange = getApiDateRange(filters);

      const allItems: Settlement[] = [];

      let page = 0;

      while (true) {

        if (
          requestId !== requestIdRef.current
        ) return;

        const result = await fetchSettlements({

          page,
          size: 500,

          startDate: dateRange.startDate,
          endDate: dateRange.endDate,

          customerId: filters.customerId
            ? Number(filters.customerId)
            : undefined,

          paymentStatus:
            filters.paymentStatus || undefined,

          isDeleted: false,

          sort: 'id,asc'
        });

        if (
          requestId !== requestIdRef.current
        ) return;

        allItems.push(
          ...result.content
        );

        if (
          result.isLast ||
          page + 1 >= result.totalPages ||
          result.content.length === 0
        ) {
          break;
        }

        page += 1;
      }

      const uniqueItems = Array.from(
        new Map(
          allItems.map(item => [item.id, item])
        ).values()
      );

      setData(
        uniqueItems.filter(item => !item.isDeleted)
      );

      setStatsPage(0);

    } catch (error) {

      if (
        requestId !== requestIdRef.current
      ) return;

      console.error(
        'Failed to load statistics:',
        error
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : '통계 데이터를 불러오지 못했습니다.'
      );

      setData([]);

    } finally {

      if (
        requestId === requestIdRef.current
      ) {
        setLoading(false);
      }
    }

  }, [filters]);

  useEffect(() => {

    loadStatistics();

    return () => {
      requestIdRef.current += 1;
    };

  }, [loadStatistics]);


  // ========================================
  // 검색 조건 저장
  // ========================================

  useEffect(() => {

    try {

      window.localStorage.setItem(
        STATISTICS_STORAGE_KEY,
        JSON.stringify({
          tempFilters,
          filters
        })
      );

    } catch (error) {

      console.warn(
        'Failed to store statistics state:',
        error
      );
    }

  }, [tempFilters, filters]);


  // ========================================
  // 전체 통계 계산
  // ========================================

  const totalStat = useMemo(() => {

    const stat = createEmptyStat('전체');

    data.forEach(item => {
      addSettlementToStat(stat, item);
    });

    return stat;

  }, [data]);


  // ========================================
  // 기간별 / 월별 / 년별 통계
  // ========================================

  const aggregatedStats = useMemo(() => {

    if (data.length === 0) {
      return [];
    }

    if (filters.period === 'by-period') {

      return [{
        ...totalStat,
        period:
          `${filters.startDate} ~ ${filters.endDate}`
      }];
    }

    const statsMap =
      new Map<string, AggregatedStat>();

    data.forEach(item => {

      const key =
        filters.period === 'monthly'
          ? item.itemDate.substring(0, 7)
          : item.itemDate.substring(0, 4);

      if (!statsMap.has(key)) {

        statsMap.set(
          key,
          createEmptyStat(key)
        );
      }

      const stat = statsMap.get(key)!;

      addSettlementToStat(stat, item);
    });

    return Array.from(statsMap.values())
      .sort((a, b) =>
        a.period.localeCompare(b.period)
      );

  }, [data, filters, totalStat]);


  const statsTotalPages = Math.ceil(
    aggregatedStats.length / ITEMS_PER_PAGE
  );

  const displayedStats = useMemo(
    () => aggregatedStats.slice(
      statsPage * ITEMS_PER_PAGE,
      (statsPage + 1) * ITEMS_PER_PAGE
    ),
    [aggregatedStats, statsPage]
  );


  // ========================================
  // 검색 조건 변경
  // ========================================

  const handlePeriodChange = (
    period: PeriodType
  ) => {

    setTempFilters(prev => ({

      ...prev,

      period,

      ...getDefaultDateRange(period)
    }));
  };

  const handleFilterChange = (
    field: keyof StatisticsFilters,
    value: string
  ) => {

    setTempFilters(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSearch = () => {

    if (
      !tempFilters.startDate ||
      !tempFilters.endDate
    ) {

      notify(
        '조회 시작 날짜와 종료 날짜를 입력해 주세요.'
      );

      return;
    }

    if (tempFilters.period === 'yearly') {

      const validYear = (value: string) =>
        /^\d{4}$/.test(value) &&
        Number(value) >= 1000 &&
        Number(value) <= 9999;

      if (
        !validYear(tempFilters.startDate) ||
        !validYear(tempFilters.endDate)
      ) {

        notify(
          '연도를 네 자리 숫자로 입력해 주세요.'
        );

        return;
      }
    }

    if (
      tempFilters.startDate >
      tempFilters.endDate
    ) {

      notify(
        '시작 날짜는 종료 날짜보다 늦을 수 없습니다.'
      );

      return;
    }

    setFilters({
      ...tempFilters
    });
  };

  const handleReset = () => {

    const defaultFilters = getDefaultFilters();

    setTempFilters(defaultFilters);

    setFilters({
      ...defaultFilters
    });
  };


  // ========================================
  // 날짜 입력 영역
  // ========================================

  const renderDateInputs = () => {

    const inputType =
      tempFilters.period === 'monthly'
        ? 'month'
        : tempFilters.period === 'yearly'
          ? 'number'
          : 'date';

    return (

      <>

        <input
          type={inputType}
          className="search-input"
          aria-label="통계 시작 기간"
          placeholder="시작년도"
          value={tempFilters.startDate}
          min={
            inputType === 'number'
              ? 1000
              : undefined
          }
          max={
            inputType === 'number'
              ? 9999
              : undefined
          }
          onChange={e =>
            handleFilterChange(
              'startDate',
              e.target.value
            )
          }
        />

        ~

        <input
          type={inputType}
          className="search-input"
          aria-label="통계 종료 기간"
          placeholder="종료년도"
          value={tempFilters.endDate}
          min={
            inputType === 'number'
              ? 1000
              : undefined
          }
          max={
            inputType === 'number'
              ? 9999
              : undefined
          }
          onChange={e =>
            handleFilterChange(
              'endDate',
              e.target.value
            )
          }
        />

      </>
    );
  };


  // ========================================
  // 수금 상태별 비율
  // ========================================

  const getPercentage = (
    amount: number
  ): number => {

    if (totalStat.amount <= 0) {
      return 0;
    }

    return (
      amount / totalStat.amount
    ) * 100;
  };

  const unpaidPercentage = getPercentage(
    totalStat.unpaidAmount
  );


  const confirmedPercentage = getPercentage(
    totalStat.confirmedAmount
  );


  // ========================================
  // 화면
  // ========================================

  return (

    <div className="statistics-page">

      {/* 검색 영역 */}

      <SearchPanel>

        <div className="search-bar-row">

          <select
            className="filter-select"
            value={tempFilters.period}
            onChange={e =>
              handlePeriodChange(
                e.target.value as PeriodType
              )
            }
          >

            <option value="by-period">
              기간별
            </option>

            <option value="monthly">
              월별
            </option>

            <option value="yearly">
              년별
            </option>

          </select>

        </div>

        <div className="search-bar-row">
          {renderDateInputs()}
        </div>

        <div className="search-bar-row">

          <select
            className="filter-select"
            value={tempFilters.customerId}
            onChange={e =>
              handleFilterChange(
                'customerId',
                e.target.value
              )
            }
          >

            <option value="">
              거래처 (전체)
            </option>

            {customers.map(customer => (

              <option
                key={customer.id}
                value={customer.id}
              >
                {customer.name}
              </option>

            ))}

          </select>

          <select
            className="filter-select"
            value={tempFilters.paymentStatus}
            onChange={e =>
              handleFilterChange(
                'paymentStatus',
                e.target.value
              )
            }
          >

            <option value="">
              수금 상태 (전체)
            </option>

            <option value="UNPAID">
              미수금
            </option>

            <option value="PAID">
              수금 완료
            </option>

          </select>

        </div>

        {customerError && (

          <p style={{ color: '#dc2626' }}>
            {customerError}
          </p>

        )}

        <div
          className="search-bar-actions"
          style={{ gap: '8px' }}
        >

          <button
            className="button-secondary"
            onClick={handleReset}
            disabled={loading}
          >
            초기화
          </button>

          <button
            className="search-button button-primary"
            onClick={handleSearch}
            disabled={loading}
          >
            검색

            {loading && (
              <div className="loading-spinner" />
            )}

          </button>

        </div>

      </SearchPanel>


      {/* 오류 표시 */}

      {errorMessage && (

        <div
          role="alert"
          style={{
            padding: '12px',
            marginBottom: '12px',
            color: '#dc2626',
            backgroundColor: '#fef2f2',
            borderRadius: '6px'
          }}
        >
          {errorMessage}
        </div>

      )}


      {/* 통계 결과 */}

      {!loading && !errorMessage && (

        <div className="statistics-results">

          <p
            style={{
              color: '#777',
              fontSize: '13px'
            }}
          >
            작업 날짜 기준 통계입니다.
            입금 날짜 기준 통계와는 다를 수 있습니다.
          </p>


          {/* 전체 금액 요약 */}

          <div
            className="statistics-summary-grid"
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '12px',
              marginBottom: '20px'
            }}
          >

            <div
              className="statistics-summary-card"
              style={{
                border: '1px solid #ddd',
                borderRadius: '8px',
                padding: '16px'
              }}
            >

              <div>총 작업 금액</div>

              <h3 style={{ margin: '8px 0' }}>
                {formatAmount(totalStat.amount)}
              </h3>

              <small style={{ color: '#777' }}>
                {formatCount(totalStat.count)}
              </small>

            </div>

            <div
              className="statistics-summary-card"
              style={{
                border: '1px solid #ddd',
                borderRadius: '8px',
                padding: '16px'
              }}
            >

              <div style={{ color: '#dc2626' }}>
                미수금
              </div>

              <h3
                style={{
                  color: '#dc2626',
                  margin: '8px 0'
                }}
              >
                {formatAmount(totalStat.unpaidAmount)}
              </h3>

              <small style={{ color: '#777' }}>
                {formatCount(totalStat.unpaidCount)}
              </small>

            </div>

            <div
              className="statistics-summary-card"
              style={{
                border: '1px solid #ddd',
                borderRadius: '8px',
                padding: '16px'
              }}
            >

              <div style={{ color: '#16a34a' }}>
                수금 완료
              </div>

              <h3
                style={{
                  color: '#16a34a',
                  margin: '8px 0'
                }}
              >
                {formatAmount(totalStat.confirmedAmount)}
              </h3>

              <small style={{ color: '#777' }}>
                {formatCount(totalStat.confirmedCount)}
              </small>

            </div>

          </div>


          {/* 수금 상태 비율 */}

          {totalStat.amount > 0 && (

            <div
              className="statistics-progress"
              style={{ marginBottom: '24px' }}
            >

              <h3>수금 진행 현황</h3>

              <div
                style={{
                  display: 'flex',
                  height: '14px',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  backgroundColor: '#eee'
                }}
              >

                <div
                  style={{
                    width: `${unpaidPercentage}%`,
                    backgroundColor: '#dc2626'
                  }}
                  title={
                    `미수금 ${unpaidPercentage.toFixed(1)}%`
                  }
                />

                <div
                  style={{
                    width: `${confirmedPercentage}%`,
                    backgroundColor: '#16a34a'
                  }}
                  title={
                    `수금 완료 ${confirmedPercentage.toFixed(1)}%`
                  }
                />

              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '16px',
                  marginTop: '10px',
                  fontSize: '13px'
                }}
              >

                <span style={{ color: '#dc2626' }}>
                  미수금 {unpaidPercentage.toFixed(1)}%
                </span>

                <span style={{ color: '#16a34a' }}>
                  수금 완료 {confirmedPercentage.toFixed(1)}%
                </span>

              </div>

            </div>

          )}


          {/* 기간별 상세 통계 */}

          {displayedStats.length > 0 && (

            <table className="settlement-table">

              <thead>

                <tr>
                  <th>기간</th>
                  <th>총 건수</th>
                  <th>총 금액</th>
                  <th>미수금</th>
                  <th>수금 완료</th>
                </tr>

              </thead>

              <tbody>

                {displayedStats.map(stat => (

                  <tr key={stat.period}>

                    <td data-label="기간">
                      {stat.period}
                    </td>

                    <td data-label="총 건수">
                      {formatCount(stat.count)}
                    </td>

                    <td data-label="총 금액">
                      {formatAmount(stat.amount)}
                    </td>

                    <td data-label="미수금">

                      <div style={{ color: '#dc2626' }}>
                        {formatAmount(stat.unpaidAmount)}
                      </div>

                      <small style={{ color: '#777' }}>
                        {formatCount(stat.unpaidCount)}
                      </small>

                    </td>

                    <td data-label="수금 완료">

                      <div style={{ color: '#16a34a' }}>
                        {formatAmount(stat.confirmedAmount)}
                      </div>

                      <small style={{ color: '#777' }}>
                        {formatCount(stat.confirmedCount)}
                      </small>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          )}

          {aggregatedStats.length === 0 && (

            <p
              style={{
                textAlign: 'center',
                color: '#777',
                padding: '2rem'
              }}
            >
              조회된 통계 데이터가 없습니다.
            </p>

          )}

          <Pagination
            page={statsPage}
            totalPages={statsTotalPages}
            disabled={loading}
            onChange={setStatsPage}
          />

        </div>

      )}


      {/* 로딩 상태 */}

      {loading && (

        <div
          style={{
            textAlign: 'center',
            padding: '2rem'
          }}
        >

          <div
            className="loading-spinner"
            style={{
              borderColor: '#3498db',
              borderTopColor: 'transparent'
            }}
          />

          <p style={{ color: '#777' }}>
            통계 데이터를 불러오는 중입니다.
          </p>

        </div>

      )}

    </div>
  );
}

export default StatisticsPage;
