// レースリザルト集計（着順＝規定周回完走＋累積タイム順）
//
// ベストラップ順ランキングとは別物。レース専用セッションのラップ列から、
// 規定周回を完走したドライバーを累積タイムの昇順で着順に並べる。
// DBに依存しない純粋関数として実装し、単体テスト可能にしている。

import { RaceResultEntry } from '../types';

// 集計入力として必要なラップの最小形（Prisma.Lapのサブセット）
export interface RaceLapInput {
  userId: string | null;
  participantName: string;
  vehicleOrGear: string | null;
  zekken: string | null;
  lapNumber: number;
  lapTimeMs: number;
  recordedAt: Date;
}

/**
 * ミリ秒を "M:SS.mmm" 形式に整形する（累積タイム表示用）。
 * 既存の lapTimeStr は区間タイムの表示用で累積には使えないため、合算msから自前で整形する。
 */
export function formatTotalTime(ms: number): string {
  if (ms <= 0) return '0:00.000';
  // ミリ秒は必ず整数に丸めてから整形する（1000分の1秒=3桁で固定。小数ms混入時の余計な桁を防ぐ）。
  const roundedMs = Math.round(ms);
  const totalSeconds = Math.floor(roundedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const millis = roundedMs % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * ラップ列からレースリザルト（着順）を算出する。
 *
 * ソート規則:
 *   1. 完走者(lapsDone >= targetLaps)を未完走者より上位
 *   2. 完走者同士: 累積タイム(totalTimeMs)昇順
 *   3. 未完走者同士: 周回数(lapsDone)降順 → 同数なら最終ラップのrecordedAt昇順
 *
 * @param laps      対象ラップ列（呼び出し側で eventId / sessionId による絞り込み済みを想定）
 * @param targetLaps 規定周回数（既定8）
 * @param fromLapNumber 指定時、この lapNumber 以上の正式ラップのみ集計対象にする（フォーメーション/試走の現場除外用）。
 *                      未指定時はアウトラップ(lapTimeMs=0)除外のみ。
 */
export function computeRaceResult(
  laps: RaceLapInput[],
  targetLaps: number,
  fromLapNumber?: number,
): RaceResultEntry[] {
  // ドライバーごとに正式ラップを集約する。
  // 正式ラップ = lapTimeMs>0（アウトラップ除外）かつ、fromLapNumber指定時は lapNumber>=fromLapNumber。
  interface Acc {
    driverName: string;
    vehicle: string | null;
    zekken: string | null;
    lapsDone: number;
    totalTimeMs: number;
    lastRecordedAt: Date;
  }

  // まずドライバーごとに正式ラップを集める（合算は後で、規定周回ぶんだけ行う）。
  const lapsByDriver = new Map<
    string,
    { driverName: string; vehicle: string | null; zekken: string | null; laps: RaceLapInput[] }
  >();

  for (const lap of laps) {
    if (lap.lapTimeMs <= 0) continue; // アウトラップ除外
    if (fromLapNumber !== undefined && lap.lapNumber < fromLapNumber) continue;

    // ユーザーIDがあればそれをキーに、なければドライバー名をキーに（既存ランキングと同じ規則）
    const key = lap.userId || lap.participantName;
    const current = lapsByDriver.get(key);
    if (!current) {
      lapsByDriver.set(key, {
        driverName: lap.participantName,
        vehicle: lap.vehicleOrGear,
        zekken: lap.zekken,
        laps: [lap],
      });
    } else {
      current.laps.push(lap);
    }
  }

  const byDriver = new Map<string, Acc>();

  for (const [key, d] of lapsByDriver.entries()) {
    // lapNumber昇順に並べ、完走者は「最初のtargetLaps周」だけを採用する。
    // （8周レースでゴール後にパークフェルメ/クールダウンでラインを横切った9周目以降を
    //   累積タイムに加算しないため。未完走者は走った全正式ラップを採用する）
    const ordered = [...d.laps].sort((a, b) => a.lapNumber - b.lapNumber);
    const counted = ordered.length >= targetLaps ? ordered.slice(0, targetLaps) : ordered;

    const totalTimeMs = counted.reduce((sum, l) => sum + l.lapTimeMs, 0);
    const lastRecordedAt = counted.reduce(
      (latest, l) => (l.recordedAt > latest ? l.recordedAt : latest),
      counted[0].recordedAt,
    );

    byDriver.set(key, {
      driverName: d.driverName,
      vehicle: d.vehicle,
      zekken: d.zekken,
      lapsDone: counted.length,
      totalTimeMs,
      lastRecordedAt,
    });
  }

  // 着順ソート
  const sorted = Array.from(byDriver.values()).sort((a, b) => {
    const aFinished = a.lapsDone >= targetLaps;
    const bFinished = b.lapsDone >= targetLaps;

    // 1. 完走者を上位に
    if (aFinished !== bFinished) return aFinished ? -1 : 1;

    if (aFinished && bFinished) {
      // 2. 完走者同士は累積タイム昇順
      return a.totalTimeMs - b.totalTimeMs;
    }

    // 3. 未完走者同士は周回数降順 → 同数なら最終通過時刻昇順
    if (a.lapsDone !== b.lapsDone) return b.lapsDone - a.lapsDone;
    return a.lastRecordedAt.getTime() - b.lastRecordedAt.getTime();
  });

  // トップの累積タイム（完走者がいればその最速、いなければ undefined）
  const topFinished = sorted.find((d) => d.lapsDone >= targetLaps);
  const topTotalMs = topFinished ? topFinished.totalTimeMs : undefined;
  // トップ（先頭エントリ）の周回数。未完走者のトップ差はこれを基準にする。
  const leaderLaps = sorted.length > 0 ? sorted[0].lapsDone : 0;

  return sorted.map((d, index) => {
    const finished = d.lapsDone >= targetLaps;
    let gapStr: string;

    if (index === 0) {
      gapStr = '-';
    } else if (finished && topTotalMs !== undefined) {
      gapStr = `+${formatTotalTime(d.totalTimeMs - topTotalMs)}`;
    } else {
      // 未完走者はトップ（リーダー）との周回差で表現する。
      // リーダー自身が未完走でも、列見出し「トップ差」に合わせてリーダー基準にする。
      const lapsBehind = leaderLaps - d.lapsDone;
      gapStr = lapsBehind > 0 ? `+${lapsBehind}ラップ` : '-';
    }

    return {
      rank: index + 1,
      driverName: d.driverName,
      vehicle: d.vehicle,
      zekken: d.zekken,
      lapsDone: d.lapsDone,
      targetLaps,
      finished,
      totalTimeMs: d.totalTimeMs,
      totalTimeStr: formatTotalTime(d.totalTimeMs),
      gapStr,
      lastRecordedAt: d.lastRecordedAt,
    };
  });
}
