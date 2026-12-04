import type { AppSettings, AppUser, EmployeeDocument, EmployeeDocumentCategory, UserRole } from '../types';

// Keep Bearer token strictly in memory (never localStorage or sessionStorage)
let authToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOnUnauthorized(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  requireAuthHeader = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (requireAuthHeader && authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401 && requireAuthHeader && onUnauthorizedCallback) {
    authToken = null;
    onUnauthorizedCallback();
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Erro na requisição (${res.status}).`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

// ---------------------------------------------------------------------------
// Auth API
// ---------------------------------------------------------------------------
export interface AuthStatusResponse {
  needsSetup: boolean;
  envAdminConfigured: boolean;
}

export interface AuthSessionResponse {
  token: string;
  user: AppUser;
}

export function getAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>('/api/auth/status', { method: 'GET' }, false);
}

export function setupFirstAdmin(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>(
    '/api/auth/setup',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    false
  );
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    false
  );
}

export function changeOwnPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Admin Users API
// ---------------------------------------------------------------------------
export function listUsers(): Promise<{ users: AppUser[] }> {
  return apiRequest<{ users: AppUser[] }>('/api/users', { method: 'GET' });
}

export function createUser(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<{ user: AppUser }> {
  return apiRequest<{ user: AppUser }>('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUser(
  userId: string,
  payload: {
    name?: string;
    role?: UserRole;
    active?: boolean;
    password?: string;
  }
): Promise<{ user: AppUser }> {
  return apiRequest<{ user: AppUser }>(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteUser(userId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

// ---------------------------------------------------------------------------
// App State API
// ---------------------------------------------------------------------------
export interface LoadedAppState {
  state: {
    companies?: unknown[];
    activeCompanyId?: string;
    clients?: unknown[];
    templates?: unknown[];
    services?: unknown[];
    history?: unknown[];
    settings?: AppSettings;
  };
  documentsByClient: Record<string, EmployeeDocument[]>;
}

export function loadAppState(): Promise<LoadedAppState> {
  return apiRequest<LoadedAppState>('/api/state', { method: 'GET' });
}

export function saveAppStateKey(key: string, value: unknown): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/state/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify({ value }),
  });
}

// ---------------------------------------------------------------------------
// Employee Documents & Real File Storage API
// ---------------------------------------------------------------------------
export function listClientDocuments(clientId: string): Promise<{ documents: EmployeeDocument[] }> {
  return apiRequest<{ documents: EmployeeDocument[] }>(
    `/api/clients/${encodeURIComponent(clientId)}/documents`,
    { method: 'GET' }
  );
}

export interface SaveDocumentInput {
  category: EmployeeDocumentCategory;
  title: string;
  issuedAt?: string;
  expiresAt?: string;
  notes?: string;
  file?: File | null;
  removeFile?: boolean;
}

export function createClientDocument(
  clientId: string,
  input: SaveDocumentInput
): Promise<{ document: EmployeeDocument }> {
  const form = new FormData();
  form.append('category', input.category);
  form.append('title', input.title);
  if (input.issuedAt) form.append('issuedAt', input.issuedAt);
  if (input.expiresAt) form.append('expiresAt', input.expiresAt);
  if (input.notes) form.append('notes', input.notes);
  if (input.file) form.append('file', input.file);

  return apiRequest<{ document: EmployeeDocument }>(
    `/api/clients/${encodeURIComponent(clientId)}/documents`,
    {
      method: 'POST',
      body: form,
    }
  );
}

export function updateEmployeeDocument(
  docId: string,
  input: SaveDocumentInput
): Promise<{ document: EmployeeDocument }> {
  const form = new FormData();
  form.append('category', input.category);
  form.append('title', input.title);
  form.append('issuedAt', input.issuedAt ?? '');
  form.append('expiresAt', input.expiresAt ?? '');
  form.append('notes', input.notes ?? '');
  if (input.removeFile) form.append('removeFile', 'true');
  if (input.file) form.append('file', input.file);

  return apiRequest<{ document: EmployeeDocument }>(
    `/api/documents/${encodeURIComponent(docId)}`,
    {
      method: 'PUT',
      body: form,
    }
  );
}

export function deleteEmployeeDocument(docId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/documents/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
  });
}

export function deleteAllClientDocuments(clientId: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/clients/${encodeURIComponent(clientId)}/documents`,
    { method: 'DELETE' }
  );
}

export async function fetchDocumentBlob(docId: string): Promise<Blob> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/file`, {
    method: 'GET',
    headers,
  });

  if (res.status === 401 && onUnauthorizedCallback) {
    authToken = null;
    onUnauthorizedCallback();
  }

  if (!res.ok) {
    throw new ApiError('Não foi possível baixar o arquivo anexo.', res.status);
  }

  return res.blob();
}
