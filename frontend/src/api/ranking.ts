// ランキングAPI

import { apiClient } from './client';
import type { RankingEntry, RaceResultEntry, RaceSessionInfo } from '../types';

/**
 * イベント別ランキングを取得
 */
export async function getEventRanking(eventId: string): Promise<RankingEntry[]> {
  return apiClient.get<RankingEntry[]>(`/laps/ranking?eventId=${encodeURIComponent(eventId)}`);
}

/**
 * サーキット別ランキングを取得
 */
export async function getCircuitRanking(circuitId: string): Promise<RankingEntry[]> {
  return apiClient.get<RankingEntry[]>(`/laps/ranking?circuitId=${encodeURIComponent(circuitId)}`);
}

/**
 * 日付別ランキングを取得
 */
export async function getDateRanking(date: string): Promise<RankingEntry[]> {
  return apiClient.get<RankingEntry[]>(`/laps/ranking?date=${encodeURIComponent(date)}`);
}

/**
 * 全体ランキングを取得
 */
export async function getOverallRanking(): Promise<RankingEntry[]> {
  return apiClient.get<RankingEntry[]>('/laps/ranking');
}

// ========== レースリザルト ==========

/**
 * レースリザルト画面のセッション一覧を取得
 */
export async function getRaceSessions(eventId: string): Promise<RaceSessionInfo[]> {
  return apiClient.get<RaceSessionInfo[]>(
    `/laps/race-sessions/${encodeURIComponent(eventId)}`,
  );
}

/**
 * レースの着順リザルトを取得
 */
export async function getRaceResult(
  eventId: string,
  options: { sessionId?: string; targetLaps?: number; fromLapNumber?: number } = {},
): Promise<RaceResultEntry[]> {
  const params = new URLSearchParams();
  if (options.sessionId) params.set('sessionId', options.sessionId);
  if (options.targetLaps !== undefined) params.set('targetLaps', String(options.targetLaps));
  if (options.fromLapNumber !== undefined) {
    params.set('fromLapNumber', String(options.fromLapNumber));
  }
  const query = params.toString();
  return apiClient.get<RaceResultEntry[]>(
    `/laps/race-result/${encodeURIComponent(eventId)}${query ? `?${query}` : ''}`,
  );
}
