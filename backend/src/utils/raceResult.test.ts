// レースリザルト集計の単体テスト（純粋関数・DB不要）。
//
// 検証内容: アウトラップ除外 / fromLapNumber / 完走者の累積タイム昇順 /
//           未完走者の周回数降順→recordedAt昇順 / gap計算 / targetLaps。

import { describe, it, expect } from 'vitest';
import { computeRaceResult, formatTotalTime, RaceLapInput } from './raceResult';

// テスト用ラップ生成ヘルパー。recordedAt は基準時刻からの経過秒で指定。
const base = new Date('2026-12-29T01:00:00.000Z').getTime();
function lap(
  name: string,
  lapNumber: number,
  lapTimeMs: number,
  recordedAtSec: number,
  extra: Partial<RaceLapInput> = {},
): RaceLapInput {
  return {
    userId: null,
    participantName: name,
    vehicleOrGear: null,
    zekken: null,
    lapNumber,
    lapTimeMs,
    recordedAt: new Date(base + recordedAtSec * 1000),
    ...extra,
  };
}

// アウトラップ(0ms) + 指定本数の正式ラップを連続生成する。
function driverLaps(name: string, lapMsList: number[], startSec = 0): RaceLapInput[] {
  const out: RaceLapInput[] = [lap(name, 1, 0, startSec)]; // アウトラップ=LAP1
  let t = startSec;
  lapMsList.forEach((ms, i) => {
    t += ms / 1000;
    out.push(lap(name, i + 2, ms, t));
  });
  return out;
}

describe('formatTotalTime', () => {
  it('ミリ秒を M:SS.mmm に整形する', () => {
    expect(formatTotalTime(0)).toBe('0:00.000');
    expect(formatTotalTime(1234)).toBe('0:01.234');
    expect(formatTotalTime(61000)).toBe('1:01.000');
    expect(formatTotalTime(754567)).toBe('12:34.567');
  });

  it('小数ms混入時も3桁に丸める', () => {
    expect(formatTotalTime(1234.209)).toBe('0:01.234');
    expect(formatTotalTime(1234.9)).toBe('0:01.235');
  });
});

describe('computeRaceResult', () => {
  it('アウトラップ(0ms)は集計から除外される', () => {
    const laps = driverLaps('A', [60000, 60000]); // アウトラップ + 2正式ラップ
    const result = computeRaceResult(laps, 2);
    expect(result).toHaveLength(1);
    expect(result[0].lapsDone).toBe(2);
    expect(result[0].totalTimeMs).toBe(120000);
    expect(result[0].finished).toBe(true);
  });

  it('完走者は累積タイムの昇順で着順がつく', () => {
    const a = driverLaps('A', [60000, 60000, 60000], 0); // 合計180000
    const b = driverLaps('B', [50000, 50000, 50000], 100); // 合計150000（速い）
    const result = computeRaceResult([...a, ...b], 3);

    expect(result[0].driverName).toBe('B'); // 累積が速いBが1位
    expect(result[0].rank).toBe(1);
    expect(result[0].gapStr).toBe('-');
    expect(result[1].driverName).toBe('A');
    expect(result[1].rank).toBe(2);
    // トップ差 = 180000 - 150000 = 30000ms = 0:30.000
    expect(result[1].gapStr).toBe('+0:30.000');
    expect(result[1].finished).toBe(true);
  });

  it('未完走者は完走者より下位。周回数降順→recordedAt昇順で並ぶ', () => {
    const finisher = driverLaps('Fin', [60000, 60000, 60000], 0); // 3周完走
    const many = driverLaps('Many', [60000, 60000], 10); // 2周（未完走・周回多い）
    const few = driverLaps('Few', [60000], 20); // 1周（未完走・周回少ない）
    const result = computeRaceResult([...few, ...many, ...finisher], 3);

    expect(result.map((r) => r.driverName)).toEqual(['Fin', 'Many', 'Few']);
    expect(result[0].finished).toBe(true);
    expect(result[1].finished).toBe(false);
    expect(result[1].gapStr).toBe('+1ラップ'); // 3-2
    expect(result[2].gapStr).toBe('+2ラップ'); // 3-1
  });

  it('同一周回数の未完走者は最終ラップのrecordedAtが早い方が上位', () => {
    // 両者2周でtargetLaps=3（未完走）。Earlyの方が最終通過が早い。
    const early = driverLaps('Early', [60000, 60000], 0); // 最終 t≈120s
    const late = driverLaps('Late', [60000, 60000], 30); // 最終 t≈150s
    const result = computeRaceResult([...late, ...early], 3);

    expect(result[0].driverName).toBe('Early');
    expect(result[1].driverName).toBe('Late');
  });

  it('fromLapNumber 指定時はその lapNumber 未満の正式ラップを除外する', () => {
    // LAP1=アウトラップ(0), LAP2〜LAP4が正式ラップ。fromLapNumber=3 なら LAP3,LAP4 の2本のみ。
    const laps = driverLaps('A', [60000, 50000, 40000]); // LAP2=60k, LAP3=50k, LAP4=40k
    const result = computeRaceResult(laps, 2, 3);
    expect(result[0].lapsDone).toBe(2); // LAP3,LAP4
    expect(result[0].totalTimeMs).toBe(90000); // 50000 + 40000
    expect(result[0].finished).toBe(true);
  });

  it('targetLaps 未達なら finished=false', () => {
    const laps = driverLaps('A', [60000, 60000]); // 2正式ラップ
    const result = computeRaceResult(laps, 8);
    expect(result[0].finished).toBe(false);
    expect(result[0].lapsDone).toBe(2);
  });

  it('userId が同じなら participantName が違っても同一ドライバーに集約する', () => {
    const laps: RaceLapInput[] = [
      lap('旧名', 2, 60000, 60, { userId: 'u1' }),
      lap('新名', 3, 60000, 120, { userId: 'u1' }),
    ];
    const result = computeRaceResult(laps, 2);
    expect(result).toHaveLength(1);
    expect(result[0].lapsDone).toBe(2);
  });

  it('空配列なら空リザルト', () => {
    expect(computeRaceResult([], 8)).toEqual([]);
  });

  // M-1 回帰: ゴール後のパークフェルメ/クールダウン周回を累積に加算しない
  it('規定周回を超えて走っても累積は最初のtargetLaps周だけで計算する', () => {
    // A: 8周ちょうど（各60s=480s）
    // B: 9周走った（各50s）。9周目まで足すと450sでBが上位になってしまう旧バグを検証。
    //    最初の8周だけなら 50*8=400s でBが正当に1位、8周目以降(パークフェルメ)は無視。
    const a = driverLaps('A', Array(8).fill(60000), 0);
    const b = driverLaps('B', Array(9).fill(50000), 100); // 9周目=パークフェルメ相当
    const result = computeRaceResult([...a, ...b], 8);

    const ra = result.find((r) => r.driverName === 'A')!;
    const rb = result.find((r) => r.driverName === 'B')!;
    expect(rb.lapsDone).toBe(8); // 9周目は数えない
    expect(rb.totalTimeMs).toBe(400000); // 50000 * 8（9周目の50000は含まない）
    expect(ra.totalTimeMs).toBe(480000);
    expect(result[0].driverName).toBe('B'); // 400s < 480s でBが1位
    expect(rb.finished).toBe(true);
  });

  // M-2 回帰: 全員未完走のとき、トップ差はリーダー基準で表示する
  it('全員未完走ならトップ差はリーダーとの周回差で表示する', () => {
    const leader = driverLaps('Leader', Array(5).fill(60000), 0); // 5周
    const second = driverLaps('Second', Array(3).fill(60000), 10); // 3周
    const result = computeRaceResult([...leader, ...second], 8); // 誰も8周未達

    expect(result[0].driverName).toBe('Leader');
    expect(result[0].gapStr).toBe('-');
    expect(result[1].driverName).toBe('Second');
    // リーダー5周 - 2位3周 = 2ラップ（targetLaps基準の "+5ラップ" ではない）
    expect(result[1].gapStr).toBe('+2ラップ');
  });
});
