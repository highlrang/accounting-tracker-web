import { Settlement } from './types';

// Container builds use the same-origin Nginx proxy. Only Vite dev uses a local URL.
const BASE_URL = import.meta.env.DEV ? (import.meta.env.VITE_API_BASE_URL || '') : '';
const webVersion = import.meta.env.VITE_APP_VERSION;

function apiFetch(url: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (webVersion) headers.set('X-App-Version', webVersion);
  return fetch(url, { ...init, headers });
}

interface FetchSettlementsParams {
  page?: number;
  size?: number;
  startDate?: string;
  endDate?: string;
  keyword?: string;
  isPaid?: boolean;
}

interface FetchSettlementsResult {
  settlements: Settlement[];
  totalCount: number;
}

export const fetchSettlements = async ({
  page = 0,
  size = 20,
  startDate,
  endDate,
  keyword,
  isPaid,
}: FetchSettlementsParams): Promise<FetchSettlementsResult> => {
  const params = new URLSearchParams();
  params.append('page', page.toString());
  params.append('size', size.toString());
  params.append('sort', 'itemDate,DESC');
  params.append('sort', 'createdAt,DESC');

  if (startDate) {
    params.append('startDate', startDate);
  }
  if (endDate) {
    params.append('endDate', endDate);
  }
  if (keyword) {
    params.append('keyword', keyword);
  }
  if (isPaid !== null && isPaid !== undefined) {
    params.append('isPaid', String(isPaid));
  }

  const response = await apiFetch(`${BASE_URL}/api/account-items?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  const data = await response.json();

  const settlements: Settlement[] = data.content.map((item: any) => ({
    id: item.id,
    itemDate: item.itemDate,
    origin: item.origin,
    destination: item.destination,
    notes: item.notes,
    amount: item.amount,
    isPaid: item.isPaid,
    createdAt: item.createdAt,
  }));

  return { settlements, totalCount: data.totalElements };
};

export const addSettlements = async (newSettlementItems: Omit<Settlement, 'id' | 'isDeleted'>[]): Promise<Settlement[]> => {
  const results: Settlement[] = [];
  for (const item of newSettlementItems) {
    const response = await apiFetch(`${BASE_URL}/api/account-items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        itemDate: item.itemDate,
        origin: item.origin,
        destination: item.destination,
        notes: item.notes,
        amount: item.amount,
        isPaid: item.isPaid,
      }),
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const addedItem = await response.json();
    results.push({
      id: addedItem.id,
      itemDate: addedItem.itemDate,
      origin: addedItem.origin,
      destination: addedItem.destination,
      notes: addedItem.notes,
      amount: addedItem.amount,
      isPaid: addedItem.isPaid,
    });
  }
  return results;
};

export const updateSettlement = async (updatedSettlement: Settlement): Promise<Settlement> => {
  const response = await apiFetch(`${BASE_URL}/api/account-items/${updatedSettlement.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      itemDate: updatedSettlement.itemDate,
      origin: updatedSettlement.origin,
      destination: updatedSettlement.destination,
      notes: updatedSettlement.notes,
      amount: updatedSettlement.amount,
      isPaid: updatedSettlement.isPaid,
    }),
  });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  const data = await response.json();
  return {
    id: data.id,
    itemDate: data.itemDate,
    origin: data.origin,
    destination: data.destination,
    notes: data.notes,
    amount: data.amount,
    isPaid: data.isPaid,
  };
};

export const updateSettlementsStatus = async (ids: number[], isPaidStatus: boolean): Promise<number[]> => {
  const results: number[] = [];
  for (const id of ids) {
    const currentSettlementResponse = await apiFetch(`${BASE_URL}/api/account-items/${id}`);
    if (!currentSettlementResponse.ok) {
      console.error(`Failed to fetch settlement with id ${id}. Status: ${currentSettlementResponse.status}`);
      continue;
    }
    const currentSettlementData = await currentSettlementResponse.json();

    const updatedSettlement: Settlement = {
      id: currentSettlementData.id,
      itemDate: currentSettlementData.itemDate,
      origin: currentSettlementData.origin,
      destination: currentSettlementData.destination,
      notes: currentSettlementData.notes,
      amount: currentSettlementData.amount,
      isPaid: isPaidStatus,
    };

    await updateSettlement(updatedSettlement);
    results.push(id);
  }
  return results;
};

export const deleteSettlement = async (id: number): Promise<void> => {
  const response = await apiFetch(`${BASE_URL}/api/account-items/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
};
