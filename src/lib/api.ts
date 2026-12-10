/**
 * Backend API client. Base URL from .env: VITE_API_BASE_URL
 */

const getBaseUrl = (): string => {
  const url = import.meta.env.VITE_API_BASE_URL;
  if (url && String(url).trim()) return String(url).trim().replace(/\/$/, '');
  return 'https://api-neomed.encryptedbar.com';
};

/** WebSocket origin (ws/wss) matching the REST API base. */
export const getWsBaseUrl = (): string => {
  const base = getBaseUrl();
  if (base.startsWith('https://')) return `wss://${base.slice(8)}`;
  if (base.startsWith('http://')) return `ws://${base.slice(7)}`;
  return base;
};

/** HTTP fallback when `/ws/delivery` is down (same contract as WS `location_update`). */
export async function patchDeliveryLocationHttp(
  token: string,
  body: {
    lat: number;
    lng: number;
    speed_mps?: number | null;
    heading?: number | null;
    battery_percent?: number | null;
  },
): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/users/me/delivery-location`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      lat: body.lat,
      lng: body.lng,
      speed_mps: body.speed_mps ?? null,
      heading: body.heading ?? null,
      battery_percent: body.battery_percent ?? null,
    }),
  });
  if (res.ok || res.status === 409) return;
  notifyIfUnauthorized(res, true);
  const err = (await res.json().catch(() => ({}))) as { detail?: string };
  throw new Error(getApiError(err, res.statusText || 'Location update failed'));
}

export interface LoginResponseUser {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  role_codes: string[];
  must_change_password?: boolean;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: LoginResponseUser;
}

/** Map backend role_codes to frontend role (single). Highest privilege wins. */
export function mapBackendRoleToFrontend(roleCodes: string[]): 'admin' | 'manager' | 'delivery_boy' | 'staff' {
  const codes = new Set((roleCodes ?? []).map((c) => String(c)));
  if (codes.has('super_admin') || codes.has('admin')) return 'admin';
  if (codes.has('manager')) return 'manager';
  if (codes.has('delivery')) return 'delivery_boy';
  if (codes.has('staff')) return 'staff';
  return 'staff';
}

/** Map frontend role to backend role_code (create user). */
export function mapFrontendRoleToBackend(role: string): 'admin' | 'user' {
  if (role === 'admin') return 'admin';
  return 'user';
}

export interface ApiUser {
  id: number;
  email: string;
  full_name: string | null;
  phone?: string | null;
  department?: string | null;
  is_active: boolean;
  role_codes: string[];
}

export interface ApiRole {
  id: number;
  name: string;
  code: string;
}

export function getApiError(err: { detail?: string | { msg?: string }[] }, fallback: string): string {
  if (typeof err.detail === 'string') return err.detail;
  if (Array.isArray(err.detail) && err.detail[0]?.msg) return err.detail[0].msg;
  return fallback;
}

/**
 * Dispatched when a Bearer-authenticated request returns 401 (invalid/expired JWT).
 * Login failures also use 401 but do not send Authorization — use `sentAuthorization: false` there.
 */
export const API_UNAUTHORIZED_EVENT = 'neomed-api-401';

export function notifyIfUnauthorized(res: Response, sentAuthorization: boolean): void {
  if (typeof window === 'undefined') return;
  if (res.status === 401 && sentAuthorization) {
    window.dispatchEvent(new CustomEvent(API_UNAUTHORIZED_EVENT));
  }
}

/** Turn browser "Failed to fetch" / network errors into a clearer message. Use in catch blocks. */
export function normalizeFetchError(e: unknown, context: string): string {
  const msg = e instanceof Error ? e.message : '';
  const base = getBaseUrl();
  if (msg === 'Failed to fetch' || msg.includes('NetworkError') || msg.includes('Load failed')) {
    return `Cannot reach the API at ${base}. Is the backend running? Check VITE_API_BASE_URL in .env (e.g. https://api-neomed.encryptedbar.com).`;
  }
  return e instanceof Error ? e.message : context;
}

/** List roles. Requires admin token. Use for role dropdown in user management. */
export async function getRoles(token: string): Promise<ApiRole[]> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/roles`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load roles'));
  }
  return res.json();
}

/** List users. Admin: no params. Admin/manager: role_code=delivery for assignable delivery users. */
export async function getUsers(token: string, params?: { role_code?: string }): Promise<ApiUser[]> {
  const base = getBaseUrl();
  const url = params?.role_code ? `${base}/users?role_code=${encodeURIComponent(params.role_code)}` : `${base}/users`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load users'));
  }
  return res.json();
}

export interface SuspectedPowerOffRow {
  server_logged_at: string;
  last_device_ping_at: string;
  battery_percent_at_last_ping: number;
}

export interface OnDutyDeliveryRow {
  user_id: number;
  full_name: string | null;
  email: string;
  lat: number | null;
  lng: number | null;
  status: string;
  speed_mps: number | null;
  last_location_at: string | null;
  battery_percent: number | null;
  suspected_power_off: SuspectedPowerOffRow | null;
}

export interface StoreGeoSetting {
  id: number;
  latitude: number;
  longitude: number;
  radius_meters: number;
  created_at: string;
  updated_at?: string | null;
}

export interface WorkingLocation {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  created_at: string;
  updated_at?: string | null;
}

export interface DeliveryPathPoint {
  lat: number;
  lng: number;
  at: string;
  speed_mps: number | null;
  battery_percent: number | null;
}

export interface DeliveryDayPathResponse {
  user_id: number;
  date: string;
  source: string;
  points: DeliveryPathPoint[];
}

export interface DeliveryCheckpointRow {
  id: number;
  user_id: number;
  invoice_id?: number | null;
  task_id?: number | null;
  path_id?: number | null;
  checkpoint_type: string;
  source: string;
  reason?: string | null;
  lat?: number | null;
  lng?: number | null;
  speed_mps?: number | null;
  battery_percent?: number | null;
  recorded_at: string;
  created_at: string;
}

/** On-duty delivery users with last known GPS (admin or manager). */
export async function getOnDutyDeliveries(token: string): Promise<OnDutyDeliveryRow[]> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/tracking/on-duty-deliveries`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load tracking'));
  }
  return res.json();
}

/** List store geofences (admin/manager). */
export async function listStoreGeoSettings(token: string): Promise<StoreGeoSetting[]> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/store-geo-settings`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load store geofence'));
  }
  const data = await res.json();
  if (Array.isArray(data)) return data as StoreGeoSetting[];
  if (data && typeof data === 'object') return [data as StoreGeoSetting];
  return [];
}

/** Create one store geofence (admin/manager). */
export async function createStoreGeoSetting(
  token: string,
  data: { latitude: number; longitude: number; radius_meters: number }
): Promise<StoreGeoSetting> {
  const base = getBaseUrl();
  let res = await fetch(`${base}/store-geo-settings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      latitude: data.latitude,
      longitude: data.longitude,
      radius_meters: data.radius_meters,
    }),
  });
  // Legacy backend compatibility: older API used PUT /store-geo-settings for upsert.
  if (res.status === 404 || res.status === 405) {
    res = await fetch(`${base}/store-geo-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        latitude: data.latitude,
        longitude: data.longitude,
        radius_meters: data.radius_meters,
      }),
    });
  }
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to save store geofence'));
  }
  return res.json();
}

/** Update one store geofence (admin/manager). */
export async function updateStoreGeoSetting(
  token: string,
  settingId: number,
  data: { latitude: number; longitude: number; radius_meters: number }
): Promise<StoreGeoSetting> {
  const base = getBaseUrl();
  let res = await fetch(`${base}/store-geo-settings/${settingId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  // Legacy backend compatibility: older API used PUT /store-geo-settings for singleton update.
  if (res.status === 404 || res.status === 405) {
    res = await fetch(`${base}/store-geo-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
  }
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update store geofence'));
  }
  return res.json();
}

/** Delete one store geofence (admin/manager). */
export async function deleteStoreGeoSetting(token: string, settingId: number): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/store-geo-settings/${settingId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to delete store geofence'));
  }
}

// ── Working Location (staff geofence) ────────────────────────────────────

/** List all working locations (all authenticated users). */
export async function listWorkingLocations(token: string): Promise<WorkingLocation[]> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/working-locations`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    throw new Error('Failed to load working locations');
  }
  const data = await res.json();
  if (Array.isArray(data)) return data as WorkingLocation[];
  if (data && typeof data === 'object') return [data as WorkingLocation];
  return [];
}

/** Create a working location (admin/manager). */
export async function createWorkingLocation(
  token: string,
  data: { name: string; latitude: number; longitude: number; radius_meters: number },
): Promise<WorkingLocation> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/working-locations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to create working location'));
  }
  return res.json() as Promise<WorkingLocation>;
}

/** Update a working location (admin/manager). */
export async function updateWorkingLocation(
  token: string, locationId: number,
  data: { name: string; latitude: number; longitude: number; radius_meters: number },
): Promise<WorkingLocation> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/working-locations/${locationId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update working location'));
  }
  return res.json() as Promise<WorkingLocation>;
}

/** Delete a working location (admin/manager). */
export async function deleteWorkingLocation(token: string, locationId: number): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/working-locations/${locationId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to delete working location'));
  }
}

export interface PathReportPoint {
  lat: number;
  lng: number;
  at: string;
  speed_mps: number | null;
  battery_percent: number | null;
  state: string | null;
}

export interface PathReportSegment {
  segment_type: 'moving' | 'slow' | 'idle' | string;
  started_at: string;
  ended_at: string;
  duration_secs: number;
  avg_speed_mps: number | null;
  distance_m: number;
  points: PathReportPoint[];
}

export interface DeliveryPathReportResponse {
  user_id: number;
  date: string;
  source: string;
  summary: {
    total_distance_m: number;
    moving_time_secs: number;
    slow_time_secs: number;
    idle_time_secs: number;
    idle_segments_ge_2min: number;
  };
  segments: PathReportSegment[];
}

/** Day path with movement segments (moving / slow / idle) for reports. */
export async function getDeliveryPathReport(
  token: string,
  userId: number,
  date?: string
): Promise<DeliveryPathReportResponse> {
  const base = getBaseUrl();
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  const res = await fetch(`${base}/tracking/delivery-path-report/${userId}${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load path report'));
  }
  return res.json();
}

/** Delivery user's recorded day path (from Redis hot buffer or DB archive). */
export async function getDeliveryDayPath(
  token: string,
  userId: number,
  date?: string
): Promise<DeliveryDayPathResponse> {
  const base = getBaseUrl();
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  const res = await fetch(`${base}/tracking/delivery-path/${userId}${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load travel path'));
  }
  return res.json();
}

export interface DeliveryPathSegmentResponse {
  id: number;
  user_id: number;
  invoice_id?: number | null;
  task_id?: number | null;
  start_checkpoint_id?: number | null;
  end_checkpoint_id?: number | null;
  started_at: string;
  ended_at: string;
  point_count: number;
  is_smoothed: boolean;
  points: DeliveryPathPoint[];
  source: string;
}

/** Checkpoint history uploaded by delivery app. */
export async function getDeliveryCheckpoints(
  token: string,
  params?: { user_id?: number; invoice_id?: number; task_id?: number; checkpoint_type?: string; date_from?: string; date_to?: string }
): Promise<DeliveryCheckpointRow[]> {
  const base = getBaseUrl();
  const sp = new URLSearchParams();
  if (params?.user_id != null) sp.set('user_id', String(params.user_id));
  if (params?.invoice_id != null) sp.set('invoice_id', String(params.invoice_id));
  if (params?.task_id != null) sp.set('task_id', String(params.task_id));
  if (params?.checkpoint_type) sp.set('checkpoint_type', params.checkpoint_type);
  if (params?.date_from) sp.set('date_from', params.date_from);
  if (params?.date_to) sp.set('date_to', params.date_to);
  const url = `${base}/tracking/checkpoints${sp.toString() ? `?${sp.toString()}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load checkpoints'));
  }
  return res.json();
}

/** Path polyline attached to a checkpoint (invoice/task leg). */
export async function getCheckpointPath(
  token: string,
  checkpointId: number,
): Promise<DeliveryPathSegmentResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/tracking/checkpoints/${checkpointId}/path`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load checkpoint path'));
  }
  return res.json();
}

/** Path segment by id. */
export async function getDeliveryPathSegment(
  token: string,
  segmentId: number,
): Promise<DeliveryPathSegmentResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/tracking/path-segments/${segmentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load path segment'));
  }
  return res.json();
}

/** Create user. Requires admin token. role_code: any valid role from GET /roles (e.g. admin, staff, manager, delivery, super_admin). */
export async function createUser(
  token: string,
  data: { email: string; password: string; full_name?: string | null; phone?: string | null; department?: string | null; role_code: string },
): Promise<ApiUser> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      email: data.email,
      password: data.password,
      full_name: data.full_name || undefined,
      phone: data.phone || undefined,
      department: data.department || undefined,
      role_code: data.role_code,
    }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to create user'));
  }
  return res.json();
}

/** Update user. Requires admin token. Only send fields to change. */
export async function updateUser(
  token: string,
  userId: number,
  data: { full_name?: string | null; email?: string; phone?: string | null; department?: string | null; role_code?: string; is_active?: boolean },
): Promise<ApiUser> {
  const base = getBaseUrl();
  const body: Record<string, string | boolean | null> = {};
  if (data.full_name !== undefined) body.full_name = data.full_name ?? '';
  if (data.email !== undefined) body.email = data.email;
  if (data.phone !== undefined) body.phone = data.phone ?? null;
  if (data.department !== undefined) body.department = data.department ?? null;
  if (data.role_code !== undefined) body.role_code = data.role_code;
  if (data.is_active !== undefined) body.is_active = data.is_active;
  const res = await fetch(`${base}/users/${userId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update user'));
  }
  return res.json();
}

/** Reset another user's password. Requires admin token + current admin password. */
export async function resetUserPassword(
  token: string,
  userId: number,
  adminPassword: string,
  newPassword: string,
): Promise<{ message: string }> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/users/${userId}/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      admin_password: adminPassword,
      new_password: newPassword,
    }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to reset password'));
  }
  return res.json();
}

/** Biometric (ESSL/ZKTeco) PIN mapping between a staff member and a device. */
export interface BiometricPin {
  id: number;
  user_id: number;
  device_sn: string;
  pin_on_device: string;
  device_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** List biometric PIN mappings, filtered to one user if provided. Admin/manager token. */
export async function listUserBiometricPins(token: string, userId?: number): Promise<BiometricPin[]> {
  const base = getBaseUrl();
  const url = userId != null ? `${base}/hrms/biometric/pins?user_id=${encodeURIComponent(String(userId))}` : `${base}/hrms/biometric/pins`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load biometric pins'));
  }
  return res.json();
}

/** Create a biometric PIN mapping (device serial + PIN). Admin/manager token. */
export async function createBiometricPin(
  token: string,
  data: { user_id: number; device_sn: string; pin_on_device: string; device_name?: string | null }
): Promise<BiometricPin> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/hrms/biometric/pins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      user_id: data.user_id,
      device_sn: data.device_sn,
      pin_on_device: data.pin_on_device,
      device_name: data.device_name ?? null,
    }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to create biometric pin'));
  }
  return res.json();
}

/** Update a biometric PIN mapping (device serial + pin id). Admin/manager token. */
export async function updateBiometricPin(
  token: string,
  deviceSn: string,
  pinId: number,
  data: { pin_on_device?: string; device_name?: string | null; is_active?: boolean }
): Promise<BiometricPin> {
  const base = getBaseUrl();
  const body: Record<string, string | boolean | null> = {};
  if (data.pin_on_device !== undefined) body.pin_on_device = data.pin_on_device;
  if (data.device_name !== undefined) body.device_name = data.device_name;
  if (data.is_active !== undefined) body.is_active = data.is_active;
  const res = await fetch(`${base}/hrms/biometric/devices/${encodeURIComponent(deviceSn)}/pins/${pinId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update biometric pin'));
  }
  return res.json();
}

/** Delete a biometric PIN mapping. Admin/manager token. */
export async function deleteBiometricPin(token: string, deviceSn: string, pinId: number): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/hrms/biometric/devices/${encodeURIComponent(deviceSn)}/pins/${pinId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to delete biometric pin'));
  }
}

export interface ApiTask {
  id: number;
  task_number: string;
  title: string;
  description?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
  assigned_to?: number | null;
  assignee_name?: string | null;
  completed_at?: string | null;
  photo_url?: string | null;
}

export interface TaskListParams {
  search?: string;
  status?: string;
  assigned_to?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

export interface TaskListResult {
  items: ApiTask[];
  total: number;
  page: number;
  page_size: number;
}

/** List tasks with pagination. */
export async function getTasks(
  token: string,
  params?: TaskListParams
): Promise<TaskListResult> {
  const base = getBaseUrl();
  const sp = new URLSearchParams();
  if (params?.search) sp.set('search', params.search);
  if (params?.status) sp.set('status', params.status);
  if (params?.assigned_to != null) sp.set('assigned_to', String(params.assigned_to));
  if (params?.sort_by) sp.set('sort_by', params.sort_by);
  if (params?.sort_order) sp.set('sort_order', params.sort_order);
  if (params?.page != null) sp.set('page', String(params.page));
  if (params?.page_size != null) sp.set('page_size', String(params.page_size));
  const qs = sp.toString();
  const url = `${base}/tasks${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load tasks'));
  }
  return res.json();
}

/** Get one task. */
export async function getTask(token: string, taskId: number): Promise<ApiTask> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/tasks/${taskId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load task'));
  }
  return res.json();
}

/** Create task. Admin or manager. */
export async function createTask(
  token: string,
  data: { title: string; description?: string | null; assigned_to?: number | null }
): Promise<ApiTask> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      title: data.title,
      description: data.description ?? null,
      assigned_to: data.assigned_to ?? null,
    }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to create task'));
  }
  return res.json();
}

/** Update task. */
export async function updateTask(
  token: string,
  taskId: number,
  data: { title?: string; description?: string | null; status?: string; assigned_to?: number | null }
): Promise<ApiTask> {
  const base = getBaseUrl();
  const body: Record<string, unknown> = {};
  if (data.title !== undefined) body.title = data.title;
  if (data.description !== undefined) body.description = data.description;
  if (data.status !== undefined) body.status = data.status;
  if (data.assigned_to !== undefined) body.assigned_to = data.assigned_to;
  const res = await fetch(`${base}/tasks/${taskId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update task'));
  }
  return res.json();
}

/** Upload a completion photo for a task. */
export async function uploadTaskPhoto(token: string, taskId: number, file: File): Promise<{ photo_url: string }> {
  const base = getBaseUrl();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${base}/tasks/${taskId}/photo`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to upload photo'));
  }
  return res.json();
}

/** Upload signed copy image for an invoice. Admin/manager or delivery assignee. */
export async function uploadSignedCopy(token: string, invoiceId: number, file: File): Promise<{ signed_copy_url: string }> {
  const base = getBaseUrl();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${base}/invoices/${invoiceId}/signed-copy`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to upload signed copy'));
  }
  return res.json();
}

/** Delete task. Admin or manager. */
export async function deleteTask(token: string, taskId: number): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/tasks/${taskId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to delete task'));
  }
}

export interface ApiInvoice {
  id: number;
  invoice_number: string;
  hospital_name: string;
  amount: number;
  status: string;
  created_at: string;
  updated_at?: string | null;
  assigned_to?: number | null;
  accepted_at?: string | null;
  delivered_at?: string | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  cash_received?: number | null;
  cheque_received?: number | null;
  cheque_number?: string | null;
  bank_name?: string | null;
  cheque_photo_url?: string | null;
  signed_copy_url?: string | null;
  description?: string | null;
  cancel_reason?: string | null;
  release_to_pool_reason?: string | null;
  release_to_pool_by_user_id?: number | null;
  release_to_pool_by_name?: string | null;
  release_to_pool_at?: string | null;
  delivery_feedback?: string | null;
  feedback_reason?: string | null;
  cash_confirmed?: boolean;
  cheque_confirmed?: boolean;
  invoice_type?: string | null;
  previous_amount?: number | null;
  amount_updated_at?: string | null;
  assignee_name?: string | null;
  deleted_at?: string | null;
  deleted_by_user_id?: number | null;
  deleted_by_name?: string | null;
}

export interface InvoiceListParams {
  search?: string;
  status?: string;
  assigned_to?: number;
  invoice_type?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
  omit_completed?: boolean;
  completion_from?: string;
  completion_to?: string;
  deleted?: boolean;
}

export interface InvoiceListResult {
  items: ApiInvoice[];
  total: number;
  page: number;
  page_size: number;
}

/** List invoices with pagination. Supports search, filters, sort. */
export async function getInvoices(
  token: string,
  params?: InvoiceListParams
): Promise<InvoiceListResult> {
  const base = getBaseUrl();
  const sp = new URLSearchParams();
  if (params?.search) sp.set('search', params.search);
  if (params?.status) sp.set('status', params.status);
  if (params?.assigned_to != null) sp.set('assigned_to', String(params.assigned_to));
  if (params?.invoice_type) sp.set('invoice_type', params.invoice_type);
  if (params?.date_from) sp.set('date_from', params.date_from);
  if (params?.date_to) sp.set('date_to', params.date_to);
  if (params?.sort_by) sp.set('sort_by', params.sort_by);
  if (params?.sort_order) sp.set('sort_order', params.sort_order);
  if (params?.page != null) sp.set('page', String(params.page));
  if (params?.page_size != null) sp.set('page_size', String(params.page_size));
  if (params?.omit_completed) sp.set('omit_completed', 'true');
  if (params?.completion_from) sp.set('completion_from', params.completion_from);
  if (params?.completion_to) sp.set('completion_to', params.completion_to);
  if (params?.deleted) sp.set('deleted', 'true');
  const qs = sp.toString();
  const url = `${base}/invoices${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load invoices'));
  }
  return res.json();
}

/** Get one invoice. */
export async function getInvoice(token: string, invoiceId: number): Promise<ApiInvoice> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/invoices/${invoiceId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load invoice'));
  }
  return res.json();
}

/** Create invoice. Admin or manager. */
export async function createInvoice(
  token: string,
  data: { invoice_number: string; hospital_name: string; amount?: number; description?: string; assigned_to?: number }
): Promise<ApiInvoice> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/invoices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      invoice_number: data.invoice_number,
      hospital_name: data.hospital_name,
      amount: data.amount ?? 0,
      description: data.description ?? null,
      assigned_to: data.assigned_to ?? null,
    }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to create invoice'));
  }
  return res.json();
}

/** Update invoice (assign, cancel, deliver, edit core fields, confirm cash/cheque). */
export async function updateInvoice(
  token: string,
  invoiceId: number,
  data: {
    invoice_number?: string;
    hospital_name?: string;
    amount?: number;
    status?: string;
    assigned_to?: number | null;
    cancel_reason?: string | null;
    signed_copy_url?: string | null;
    delivery_latitude?: number | null;
    delivery_longitude?: number | null;
    cash_received?: number | null;
    cheque_received?: number | null;
    cheque_number?: string | null;
    bank_name?: string | null;
    cheque_photo_url?: string | null;
    delivery_feedback?: string | null;
    feedback_reason?: string | null;
    cash_confirmed?: boolean;
    cheque_confirmed?: boolean;
  }
): Promise<ApiInvoice> {
  const base = getBaseUrl();
  const body: Record<string, unknown> = {};
  if (data.invoice_number !== undefined) body.invoice_number = data.invoice_number;
  if (data.hospital_name !== undefined) body.hospital_name = data.hospital_name;
  if (data.amount !== undefined) body.amount = data.amount;
  if (data.status !== undefined) body.status = data.status;
  if (data.assigned_to !== undefined) body.assigned_to = data.assigned_to;
  if (data.cancel_reason !== undefined) body.cancel_reason = data.cancel_reason;
  if (data.signed_copy_url !== undefined) body.signed_copy_url = data.signed_copy_url;
  if (data.delivery_latitude !== undefined) body.delivery_latitude = data.delivery_latitude;
  if (data.delivery_longitude !== undefined) body.delivery_longitude = data.delivery_longitude;
  if (data.cash_received !== undefined) body.cash_received = data.cash_received;
  if (data.cheque_received !== undefined) body.cheque_received = data.cheque_received;
  if (data.cheque_number !== undefined) body.cheque_number = data.cheque_number;
  if (data.bank_name !== undefined) body.bank_name = data.bank_name;
  if (data.cheque_photo_url !== undefined) body.cheque_photo_url = data.cheque_photo_url;
  if (data.delivery_feedback !== undefined) body.delivery_feedback = data.delivery_feedback;
  if (data.feedback_reason !== undefined) body.feedback_reason = data.feedback_reason;
  if (data.cash_confirmed !== undefined) body.cash_confirmed = data.cash_confirmed;
  if (data.cheque_confirmed !== undefined) body.cheque_confirmed = data.cheque_confirmed;
  const res = await fetch(`${base}/invoices/${invoiceId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update invoice'));
  }
  return res.json();
}

/** Assign invoice to a user. */
export async function assignInvoice(token: string, invoiceId: number, assignedTo: number): Promise<ApiInvoice> {
  return updateInvoice(token, invoiceId, { assigned_to: assignedTo });
}

/** Cancel invoice. */
export async function cancelInvoice(token: string, invoiceId: number, reason?: string): Promise<ApiInvoice> {
  return updateInvoice(token, invoiceId, { status: 'cancelled', cancel_reason: reason ?? null });
}

/** Restore a cancelled invoice to pending (unassigned) for delivery pool. Admin/manager only. */
export async function restoreInvoiceToPending(token: string, invoiceId: number): Promise<ApiInvoice> {
  return updateInvoice(token, invoiceId, { status: 'pending' });
}

/** Delete invoice. Admin or manager. */
export async function deleteInvoice(token: string, invoiceId: number): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/invoices/${invoiceId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to delete invoice'));
  }
}

/** Recover a soft-deleted invoice. Admin or manager. */
export async function restoreDeletedInvoice(token: string, invoiceId: number): Promise<ApiInvoice> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/invoices/${invoiceId}/restore-deleted`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to recover invoice'));
  }
  return res.json();
}

export interface AuditLogEntry {
  id: number;
  invoice_id: number;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  changed_by_user_id: number | null;
  changed_by_name: string | null;
  created_at: string;
}

export interface AuditLogListResult {
  items: AuditLogEntry[];
  total: number;
  page: number;
  page_size: number;
}

export interface AuditLogListParams {
  invoice_id?: number;
  field_name?: string;
  changed_by_user_id?: number;
  date_from?: string;
  date_to?: string;
  search?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

/** Get audit logs for a specific invoice. */
export async function getInvoiceAuditLogs(
  token: string,
  invoiceId: number,
  params?: { page?: number; page_size?: number }
): Promise<AuditLogListResult> {
  const base = getBaseUrl();
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set('page', String(params.page));
  if (params?.page_size != null) sp.set('page_size', String(params.page_size));
  const qs = sp.toString();
  const url = `${base}/invoices/${invoiceId}/audit-logs${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load audit logs'));
  }
  return res.json();
}

/** Get all audit logs across invoices. Admin/manager only. */
export async function getAllAuditLogs(
  token: string,
  params?: AuditLogListParams
): Promise<AuditLogListResult> {
  const base = getBaseUrl();
  const sp = new URLSearchParams();
  if (params?.invoice_id != null) sp.set('invoice_id', String(params.invoice_id));
  if (params?.field_name) sp.set('field_name', params.field_name);
  if (params?.changed_by_user_id != null) sp.set('changed_by_user_id', String(params.changed_by_user_id));
  if (params?.date_from) sp.set('date_from', params.date_from);
  if (params?.date_to) sp.set('date_to', params.date_to);
  if (params?.search) sp.set('search', params.search);
  if (params?.sort_by) sp.set('sort_by', params.sort_by);
  if (params?.sort_order) sp.set('sort_order', params.sort_order);
  if (params?.page != null) sp.set('page', String(params.page));
  if (params?.page_size != null) sp.set('page_size', String(params.page_size));
  const qs = sp.toString();
  const url = `${base}/invoices/audit-logs${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load audit logs'));
  }
  return res.json();
}

export async function sendManualNotification(
  token: string,
  data: { title: string; message: string; targets: string[]; priority: string },
): Promise<{ ok: boolean; matched_users: number; pushed: number; queued: number }> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/notifications`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to send notification'));
  }
  return res.json();
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { detail?: string | { msg?: string }[] };
    throw new Error(getApiError(err, res.statusText || 'Login failed'));
  }
  return res.json();
}

/** Change password for the authenticated user. Requires Bearer token. */
export async function changePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ message: string }> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Change password failed'));
  }
  return res.json();
}

/** Register or clear browser FCM token (admin/manager web push). */
export async function updateWebPushToken(token: string, fcmToken: string | null): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/users/me/web-push`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ fcm_token: fcmToken }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update web push token'));
  }
}

export interface GmailAccountStatus {
  id: number;
  email: string;
  is_active: boolean;
  connected_at: string;
  last_sync_at: string | null;
  error_message?: string | null;
}

export interface GmailStatusResponse {
  connected: boolean;
  account: GmailAccountStatus | null;
}

export interface GmailAuthUrlResponse {
  authorization_url: string;
  state: string;
  redirect_uri: string;
  code_verifier?: string | null;
}

export interface GmailEmail {
  id: number;
  gmail_message_id: string;
  thread_id: string | null;
  subject: string;
  sender: string;
  recipient: string;
  sent_at: string;
  snippet: string;
  body: string;
  labels: string[];
  is_read: boolean;
  is_starred: boolean;
  has_attachments?: boolean;
  import_status?: string | null;
  import_error?: string | null;
  imported_invoice_id?: number | null;
}

export interface GmailEmailListResponse {
  items: GmailEmail[];
  total: number;
  page: number;
  page_size: number;
}

export async function getGmailAuthUrl(token: string): Promise<GmailAuthUrlResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/auth-url`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to get Gmail auth URL'));
  }
  return res.json();
}

export async function completeGmailOAuth(
  token: string,
  code: string,
  state?: string,
  codeVerifier?: string
): Promise<GmailStatusResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/oauth2callback`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code, state: state || null, code_verifier: codeVerifier || null }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to complete Gmail OAuth'));
  }
  return res.json();
}

export async function getGmailStatus(token: string): Promise<GmailStatusResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load Gmail status'));
  }
  return res.json();
}

export async function disconnectGmail(token: string): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/disconnect`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to disconnect Gmail'));
  }
}

export async function listGmailEmails(
  token: string,
  params?: { q?: string; unread_only?: boolean; starred_only?: boolean; page?: number; page_size?: number }
): Promise<GmailEmailListResponse> {
  const base = getBaseUrl();
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.unread_only) sp.set('unread_only', 'true');
  if (params?.starred_only) sp.set('starred_only', 'true');
  if (params?.page != null) sp.set('page', String(params.page));
  if (params?.page_size != null) sp.set('page_size', String(params.page_size));
  const qs = sp.toString();
  const res = await fetch(`${base}/gmail/emails${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to load Gmail emails'));
  }
  return res.json();
}

export async function syncRecentGmailEmails(
  token: string,
  limit = 20,
): Promise<{ success: boolean; synced: number; message: string; invoices_imported?: number; import_errors?: number }> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/emails/sync-recent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ limit }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to sync recent Gmail emails'));
  }
  return res.json();
}

export async function markGmailEmailRead(token: string, emailId: number, isRead: boolean): Promise<GmailEmail> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/emails/${emailId}/mark-read`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ is_read: isRead }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to update email read state'));
  }
  return res.json();
}

export async function toggleGmailEmailStar(token: string, emailId: number): Promise<GmailEmail> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/emails/${emailId}/toggle-star`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err as { detail?: string }, res.statusText || 'Failed to toggle email star'));
  }
  return res.json();
}

// ── Provider API Keys ─────────────────────────────────────────────────────

export interface ProviderApiKeyItem {
  id: number;
  provider: 'groq' | 'gemini';
  label: string | null;
  key_preview: string;
  is_active: boolean;
  failure_count: number;
  last_failure_at: string | null;
  created_at: string;
}

export interface ProviderApiKeyListResponse {
  items: ProviderApiKeyItem[];
}

/** List all API keys (key values never returned). */
export async function listApiKeys(token: string): Promise<ProviderApiKeyListResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/api-keys`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to list API keys'));
  }
  return res.json();
}

/** Store a new encrypted API key. */
export async function createApiKey(
  token: string,
  data: { provider: string; label?: string; key: string }
): Promise<ProviderApiKeyItem> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/api-keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to create API key'));
  }
  return res.json();
}

/** Toggle an API key active/inactive. */
export async function toggleApiKey(token: string, keyId: number): Promise<ProviderApiKeyItem> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/api-keys/${keyId}/toggle`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to toggle API key'));
  }
  return res.json();
}

/** Delete an API key. */
export async function deleteApiKey(token: string, keyId: number): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/api-keys/${keyId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to delete API key'));
  }
}

// ── Gmail Monitor Settings ─────────────────────────────────────────────────

export interface GmailDelayRecord {
  id: number;
  email_subject: string;
  sender: string;
  sent_at: string;
  detected_at: string;
  delay_sec: number;
  created_at: string;
}

export interface GmailMonitorSettings {
  poll_interval_seconds: number;
}

/** Get the current Gmail polling interval for the connected user. */
export async function getGmailMonitorSettings(token: string): Promise<GmailMonitorSettings> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/monitor-settings`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to load Gmail monitor settings'));
  }
  return res.json();
}

/** Update the Gmail polling interval for the connected user. */
export async function updateGmailMonitorSettings(
  token: string,
  poll_interval_seconds: number,
): Promise<GmailMonitorSettings> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/monitor-settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ poll_interval_seconds }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to update Gmail monitor settings'));
  }
  return res.json();
}

/** Get delay records for the connected Gmail account. */
export async function getGmailDelayRecords(
  token: string,
  limit = 50,
): Promise<GmailDelayRecord[]> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/delay-records?limit=${limit}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to load Gmail delay records'));
  }
  return res.json();
}

/** Clear all delay records for the connected Gmail account. */
export async function clearGmailDelayRecords(token: string): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/gmail/delay-records`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to clear Gmail delay records'));
  }
}

// ── HRMS Shifts ───────────────────────────────────────────────────────────

export interface ShiftType {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  break_start: string;
  break_end: string;
  color?: string;
  is_active: boolean;
  late_grace_enabled?: boolean;
  late_grace_minutes?: number;
  late_penalty_amount?: number;
  half_day_after_minutes?: number;
  late_half_day_every?: number;
  overtime_enabled?: boolean;
  overtime_after_minutes?: number;
  overtime_rate?: number;
  overtime_rate_per_hour?: number;
}

export interface ShiftAssignment {
  id: number;
  staff_id: number;
  staff_name: string;
  shift_type_id: number;
  shift_type_name: string;
  start_time?: string | null;
  end_time?: string | null;
  location: string;
  status: 'active' | 'pending' | 'cancelled';
  schedule_type: 'alternate_day' | 'alternate_week' | 'fixed';
  frequency_weeks: number;
  working_days: string[];
  effective_from: string;
  effective_to: string | null;
  is_active?: boolean;
}

export interface DailyShiftAllocation {
  id: number;
  staff_id: number;
  staff_name: string;
  date: string;
  shift_type_id: number;
  shift_type_name: string;
  start_time?: string | null;
  end_time?: string | null;
  check_in: string | null;
  check_out: string | null;
  status: 'scheduled' | 'arrived' | 'not_arrived' | 'on_the_way' | 'late';
  late_minutes: number;
  break_minutes: number;
}

export interface ShiftSettings {
  lateEntryGraceMinutes: number;
  earlyExitGraceMinutes: number;
  halfDayThresholdHours: number;
  absentThresholdHours: number;
  overtimeCalculation: boolean;
  overtimeShiftTypeIds: number[];
  beginCheckInBeforeShiftStart: boolean;
  defaultShiftTypeId: number | null;
}

export const DEFAULT_SHIFT_SETTINGS: ShiftSettings = {
  lateEntryGraceMinutes: 30,
  earlyExitGraceMinutes: 30,
  halfDayThresholdHours: 4,
  absentThresholdHours: 2,
  overtimeCalculation: true,
  overtimeShiftTypeIds: [],
  beginCheckInBeforeShiftStart: true,
  defaultShiftTypeId: null,
};

export const SHIFT_COLORS: readonly string[] = [] as const;

export const SHIFT_COLOR_CLASSES: Record<string, string> = {};

export const SHIFT_COLOR_DOT: Record<string, string> = {};

export const DAY_LABELS: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun',
};

export const ALL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const WORKING_DAYS_DEFAULT = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const LOCATION_OPTIONS = ['Office', 'Remote', 'Field', 'Warehouse'];

export const STATUS_COLORS: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  cancelled: 'bg-zinc-100 text-zinc-500 border-zinc-200',
};

export const SCHEDULE_TYPE_LABELS: Record<string, string> = {
  alternate_day: 'Alternate Day',
  alternate_week: 'Alternate Week',
  fixed: 'Fixed',
};

export { getBaseUrl };

// ---------------------------------------------------------------------------
// IMAP IDLE
// ---------------------------------------------------------------------------

export interface ImapConfig {
  id: number;
  email: string;
  imap_host: string;
  imap_port: number;
  is_active: boolean;
  last_idle_at: string | null;
  error_message: string | null;
}

export interface ImapStatusResponse {
  running: boolean;
  connected: boolean;
  last_idle_at: string | null;
  last_error: string | null;
  emails_detected_total: number;
  invoices_imported_total: number;
  last_uid: number | null;
}

export interface ImapTestResponse {
  success: boolean;
  message: string;
  email_count: number | null;
}

export async function getImapConfig(token: string): Promise<ImapConfig | null> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/config`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to load IMAP config'));
  }
  return res.json();
}

export async function saveImapConfig(
  token: string,
  body: { email: string; app_password: string; imap_host?: string; imap_port?: number },
): Promise<ImapConfig> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/config`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to save IMAP config'));
  }
  return res.json();
}

export async function disconnectImap(token: string): Promise<void> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/config`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to disconnect IMAP'));
  }
}

export async function getImapStatus(token: string): Promise<ImapStatusResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to load IMAP status'));
  }
  return res.json();
}

export async function resetImapWatermark(token: string): Promise<{ ok: boolean; message: string }> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/reset-watermark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to reset watermark'));
  }
  return res.json();
}

export async function testImapConnection(
  token: string,
  body: { email: string; app_password: string; imap_host?: string; imap_port?: number },
): Promise<ImapTestResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to test IMAP connection'));
  }
  return res.json();
}

export interface ImapSyncResponse {
  success: boolean;
  emails_synced: number;
  invoices_imported: number;
  message: string;
}

export async function syncImap(
  token: string,
  since: string,
): Promise<ImapSyncResponse> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/imap/sync`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ since }),
  });
  if (!res.ok) {
    notifyIfUnauthorized(res, true);
    const err = await res.json().catch(() => ({})) as { detail?: string };
    throw new Error(getApiError(err, res.statusText || 'Failed to sync IMAP emails'));
  }
  return res.json();
}
