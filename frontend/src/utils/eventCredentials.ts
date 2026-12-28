// イベント参加情報の端末保存（PWA完全終了でCookieが揮発しても自動再ログインするため）。
//
// iOSのホーム画面PWAは、アプリを完全終了するとCookieやWebストレージが揮発することがある。
// 認証がCookie(connect.sid)1本に依存しているため、Cookieが消えると参加者は再登録フォームに
// 戻されてしまう。これを防ぐため、参加成功時にイベントコード/名前/車両/ゼッケンを localStorage に
// 控え、起動時にセッション復元が失敗したら保存値で透過的に再ログインする。
//
// セキュリティ: 保存するのは参加者が入力した公開情報（運営配布のイベントコード＋自分の名前等）のみ。
// パスワード等の機微情報は保存しない。運営ログインはこの仕組みの対象外。

const KEY = 'gps_event_credentials_v1';

export interface EventCredentials {
  eventCode: string;
  driverName: string;
  vehicle: string;
  zekken: string;
}

export function saveEventCredentials(c: EventCredentials): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // localStorage が使えない環境(プライベートブラウズ等)でも致命的にしない。
  }
}

export function loadEventCredentials(): EventCredentials | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<EventCredentials>;
    if (!c.eventCode || !c.driverName) return null;
    return {
      eventCode: c.eventCode,
      driverName: c.driverName,
      vehicle: c.vehicle ?? '',
      zekken: c.zekken ?? '',
    };
  } catch {
    return null;
  }
}

export function clearEventCredentials(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // noop
  }
}
