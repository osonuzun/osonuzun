import { auth } from '../firebase/config';

export interface DeleteAuthAccountRequest {
  uid?: string;
  emails?: string[];
  passwords?: string[];
}

export interface DeleteAuthAccountResponse {
  success: boolean;
  deletedCount?: number;
  usedAdminSdk?: boolean;
  error?: string;
}

async function getAdminAuthHeader(): Promise<Record<string, string> | null> {
  try {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return null;
    const token = await user.getIdToken();
    if (!token) return null;
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  } catch {
    return null;
  }
}

export async function deleteAccountFromAuthServer(
  payload: DeleteAuthAccountRequest
): Promise<DeleteAuthAccountResponse> {
  const headers = await getAdminAuthHeader();
  if (!headers) {
    return { success: false, error: 'Missing admin auth token' };
  }

  try {
    const res = await fetch('/api/admin/delete-account', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as DeleteAuthAccountResponse | null;
    if (!res.ok) {
      return { success: false, error: data?.error || `HTTP ${res.status}` };
    }
    return data || { success: true, deletedCount: 0 };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function deleteAccountsBatchFromAuthServer(
  accounts: DeleteAuthAccountRequest[]
): Promise<DeleteAuthAccountResponse> {
  if (!accounts.length) {
    return { success: true, deletedCount: 0 };
  }

  const headers = await getAdminAuthHeader();
  if (!headers) {
    return { success: false, error: 'Missing admin auth token' };
  }

  let totalDeleted = 0;
  let usedAdminSdk = false;
  const chunkSize = 50;

  try {
    for (let i = 0; i < accounts.length; i += chunkSize) {
      const chunk = accounts.slice(i, i + chunkSize);
      const res = await fetch('/api/admin/delete-accounts-batch', {
        method: 'POST',
        headers,
        body: JSON.stringify({ accounts: chunk }),
      });
      const data = (await res.json().catch(() => null)) as DeleteAuthAccountResponse | null;
      if (res.ok && data) {
        totalDeleted += Number(data.deletedCount || 0);
        if (data.usedAdminSdk) usedAdminSdk = true;
      }
    }
    return { success: true, deletedCount: totalDeleted, usedAdminSdk };
  } catch (err) {
    return {
      success: false,
      deletedCount: totalDeleted,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
