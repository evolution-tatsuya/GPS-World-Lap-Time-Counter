// タイム整形の単体テスト。1000分の1秒(ms3桁)に統一されることを検証する。

import { describe, it, expect } from 'vitest';
import { formatLapTime, parseLapTime } from './formatTime';

describe('formatLapTime', () => {
  it('整数msを M:SS.mmm（3桁）で整形する', () => {
    expect(formatLapTime(83456)).toBe('1:23.456');
    expect(formatLapTime(71376)).toBe('1:11.376');
    expect(formatLapTime(61000)).toBe('1:01.000');
  });

  it('1分未満は SS.mmm 形式', () => {
    expect(formatLapTime(23456)).toBe('23.456');
    expect(formatLapTime(500)).toBe('0.500');
  });

  it('小数ms（交差補間由来）でも必ず3桁に丸める', () => {
    // 旧バグ: 71376.209... が "1:11.376.209..." になっていた
    expect(formatLapTime(71376.209)).toBe('1:11.376');
    expect(formatLapTime(71376.9)).toBe('1:11.377'); // 四捨五入
    expect(formatLapTime(999.4)).toBe('0.999');
    expect(formatLapTime(999.6)).toBe('1.000'); // 繰り上がり
  });

  it('ミリ秒は常に3桁ゼロ埋め', () => {
    expect(formatLapTime(60005)).toBe('1:00.005');
    expect(formatLapTime(60050)).toBe('1:00.050');
  });
});

describe('parseLapTime', () => {
  it('M:SS.mmm をミリ秒に戻す', () => {
    expect(parseLapTime('1:23.456')).toBe(83456);
    expect(parseLapTime('23.456')).toBe(23456);
  });
});
