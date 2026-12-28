// 認証状態管理 (Zustand)

import { create } from 'zustand';
import type { User, EventWithCircuit } from '../types';
import { apiClient } from '../api/client';
import { loadEventCredentials, clearEventCredentials } from '../utils/eventCredentials';

interface AuthState {
  // 運営者認証
  user: User | null;
  setUser: (user: User | null) => void;

  // 統括が代理ログイン中か（trueなら「統括に戻る」バナーを出す）
  impersonating: boolean;
  setImpersonating: (v: boolean) => void;

  // イベント参加者認証
  event: EventWithCircuit | null;
  driverName: string | null;
  vehicle: string | null;
  setEventSession: (event: EventWithCircuit, driverName: string, vehicle?: string) => void;

  // セッション復元（リロード対策）
  restoring: boolean;
  restoreSession: () => Promise<void>;

  // ログアウト
  logout: () => void;

  // 認証状態確認
  isAuthenticated: () => boolean;
  isOrganizer: () => boolean;
  isAdmin: () => boolean;
  isParticipant: () => boolean;
  canUsePaid: () => boolean;
}

// /api/auth/session のレスポンス型
interface SessionResponse {
  type: 'organizer' | 'participant';
  impersonating?: boolean;
  user?: User;
  event?: EventWithCircuit;
  driverName?: string;
  vehicle?: string;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  event: null,
  driverName: null,
  vehicle: null,
  restoring: true,
  impersonating: false,

  setUser: (user) => set({ user }),
  setImpersonating: (v) => set({ impersonating: v }),

  setEventSession: (event, driverName, vehicle) =>
    set({ event, driverName, vehicle: vehicle || null }),

  // アプリ起動時にサーバーのセッションから状態を復元する。
  // これによりページをリロードしてもログイン状態が維持される。
  restoreSession: async () => {
    try {
      const data = await apiClient.get<SessionResponse>('/auth/session');
      if (data.type === 'organizer' && data.user) {
        set({ user: data.user, impersonating: !!data.impersonating });
      } else if (data.type === 'participant' && data.event) {
        set({
          event: data.event,
          driverName: data.driverName || null,
          vehicle: data.vehicle || null,
        });
      }
    } catch {
      // サーバーにセッションが無い（Cookie失効/未ログイン）。
      // iOS PWAの完全終了でCookieが揮発したケースを想定し、端末に控えた参加情報があれば
      // 透過的に再ログインを試みる（ドライバーが名前等を入れ直さずに計測を再開できる）。
      const creds = loadEventCredentials();
      // 別イベントのQR/URL(?code=)で開かれた場合は、古い控えで自動再ログインしない。
      // （前回イベントの名前等が新イベントに復元されるのを防ぐ。URLの新コードを優先する）
      const urlCode = new URLSearchParams(window.location.search)
        .get('code')?.trim().toUpperCase().slice(0, 6);
      const codeMismatch = !!urlCode && !!creds && creds.eventCode.toUpperCase() !== urlCode;
      if (creds && !codeMismatch) {
        try {
          const res = await apiClient.post<{ event: EventWithCircuit }>('/auth/event-login', {
            eventCode: creds.eventCode,
            driverName: creds.driverName,
            vehicle: creds.vehicle || undefined,
            zekken: creds.zekken || undefined,
          });
          set({
            event: res.event,
            driverName: creds.driverName,
            vehicle: creds.vehicle || null,
          });
        } catch {
          // 再ログイン不可（受付時間外・イベント終了・コード無効等）。
          // 古い控えは無効なのでクリアし、通常の未ログイン状態に戻す。
          clearEventCredentials();
        }
      }
    } finally {
      set({ restoring: false });
    }
  },

  logout: () => {
    // 意図的なログアウトでは自動再ログインの控えも消す（次回起動で勝手に復帰しないように）。
    clearEventCredentials();
    set({ user: null, event: null, driverName: null, vehicle: null, impersonating: false });
  },

  isAuthenticated: () => {
    const state = get();
    return !!(state.user || state.event);
  },

  isOrganizer: () => {
    const state = get();
    return !!state.user;
  },

  isAdmin: () => {
    const state = get();
    return state.user?.role === 'ADMIN';
  },

  isParticipant: () => {
    const state = get();
    return !!state.event;
  },

  // 有料機能（個人計測など）を使えるか。バックエンドの canUsePaidFeatures と同義の
  // 判定結果 canUsePaid をサーバーが返すので、それをそのまま使う。
  canUsePaid: () => {
    const state = get();
    return state.user?.canUsePaid === true;
  },
}));
