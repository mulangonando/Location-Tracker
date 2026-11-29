export interface User {
  id: string;
  full_name: string;
  email: string;
  role: 'sales_rep' | 'admin';
  is_active: boolean;
}

export interface AuthTokens {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface LocationPoint {
  client_uuid: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  captured_at: string; // ISO 8601
}

export interface LocationConfig {
  location_interval_minutes: number;
  sync_interval_minutes: number;
}

export interface PauseState {
  is_paused: boolean;
  paused_until: string | null; // ISO 8601
  reason: string | null;
}
