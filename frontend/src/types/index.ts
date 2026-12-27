// GPS World Lap Time Counter - Frontend Type Definitions
// Version: 2.2 (Multi-Sport Support)

// ========== ユーザー関連 ==========

export type UserRole = 'DRIVER' | 'ORGANIZER' | 'ADMIN';

export interface User {
  id: string;
  email: string | null;
  name: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
  // 課金状態（/auth/login・/auth/session が返す。有料機能ゲートの判定に使う）
  isPromo?: boolean;
  subscriptionPlan?: 'NONE' | 'PERSONAL' | 'ORGANIZER';
  subscriptionStatus?: 'INACTIVE' | 'ACTIVE' | 'EXPIRED';
  subscriptionUntil?: string | null;
  canUsePaid?: boolean;
}

// ========== コース関連（マルチスポーツ対応） ==========

export type CourseType =
  | 'CLOSED_CIRCUIT' // クローズドサーキット（専用コース）
  | 'PUBLIC_ROAD'    // 一般道・公道
  | 'FARM_ROAD'      // 農道・林道
  | 'TRAIL'          // トレイル・山道
  | 'WATER'          // 水上（海・湖・川）
  | 'OTHER';         // その他

export type SportCategory =
  | 'CAR'                // 車（四輪）
  | 'MOTORCYCLE'         // バイク（二輪）
  | 'KART'               // カート
  | 'BICYCLE_ROAD'       // ロードバイク
  | 'BICYCLE_MTB'        // MTB
  | 'BICYCLE_CYCLOCROSS' // シクロクロス
  | 'RUNNING'            // ランニング
  | 'RUNNING_MARATHON'   // マラソン
  | 'RUNNING_TRAIL'      // トレイルランニング
  | 'SKIING'             // スキー
  | 'SNOWBOARDING'       // スノーボード
  | 'BOAT'               // ボート
  | 'CANOE'              // カヌー
  | 'OTHER';             // その他

export interface Course {
  id: string;
  country: string;
  state: string | null;
  name: string;
  courseType: CourseType;
  sportCategories: SportCategory[];
  controlLineA: {
    lat: number;
    lng: number;
  };
  controlLineB: {
    lat: number;
    lng: number;
  };
  // 計測タイプと片道モードのゴールライン（片道のときのみ値あり）
  measureType?: 'LAP' | 'ONE_WAY';
  goalLineA?: { lat: number; lng: number } | null;
  goalLineB?: { lat: number; lng: number } | null;
  referenceTime: number | null;
  referenceLapTime: number | null; // 後方互換性のため（referenceTimeのエイリアス）
  courseLength: number | null;
  elevationGain: number | null;
  description: string | null;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CourseCreateInput {
  country: string;
  state?: string;
  name: string;
  courseType: CourseType;
  sportCategories: SportCategory[];
  controlLineA: {
    lat: number;
    lng: number;
  };
  controlLineB: {
    lat: number;
    lng: number;
  };
  referenceTime?: number;
  courseLength?: number;
  elevationGain?: number;
  description?: string;
  isPublic?: boolean;
}

export interface CourseUpdateInput {
  country?: string;
  state?: string;
  name?: string;
  courseType?: CourseType;
  sportCategories?: SportCategory[];
  controlLineA?: {
    lat: number;
    lng: number;
  };
  controlLineB?: {
    lat: number;
    lng: number;
  };
  referenceTime?: number;
  courseLength?: number;
  elevationGain?: number;
  description?: string;
  isPublic?: boolean;
}

// ========== イベント関連（マルチスポーツ対応） ==========

export interface Event {
  id: string;
  name: string;
  courseId: string;
  circuitId: string; // 後方互換性のため（courseIdのエイリアス）
  sportCategory: SportCategory;
  eventDate: Date;
  startAt: Date | null;
  endAt: Date | null;
  eventCode: string;
  maxParticipants: number | null;
  isPublic: boolean;
  organizerId: string;
  createdAt: Date;
  updatedAt: Date;
  // 一覧/詳細レスポンスに含まれるコース情報（任意）
  course?: { id: string; name: string };
  circuit?: { id: string; name: string }; // 後方互換エイリアス
  // 主催者に車載カメラ機能が許可されているか（event-loginレスポンスに含まれる）
  cameraEnabled?: boolean;
}

export interface EventWithCourse extends Event {
  course: Course;
  circuit: Course; // 後方互換性のためcircuitも追加（courseのエイリアス）
}

export interface EventCreateInput {
  name: string;
  courseId: string;
  sportCategory: SportCategory;
  eventDate: string | Date;
  maxParticipants?: number;
  isPublic?: boolean;
}

export interface EventUpdateInput {
  name?: string;
  sportCategory?: SportCategory;
  eventDate?: string | Date;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  maxParticipants?: number | null;
  isPublic?: boolean;
}

// ========== ラップ記録関連（マルチスポーツ対応） ==========

export interface Lap {
  id: string;
  eventId: string;
  userId: string | null;
  participantName: string;
  driverName: string; // 後方互換性のため（participantNameのエイリアス）
  sportCategory: SportCategory;
  vehicleOrGear: string | null;
  vehicle: string | null; // 後方互換性のため（vehicleOrGearのエイリアス）
  lapNumber: number;
  lapTimeMs: number;
  lapTimeStr: string;
  sessionName?: string | null;
  zekken?: string | null;
  klass?: string | null;
  recordedAt: Date;
  createdAt: Date; // 後方互換性のため（recordedAtのエイリアス）
}

export interface LapCreateInput {
  lapNumber: number;
  lapTimeMs: number;
  lapTimeStr: string;
  sessionId?: string;
  sessionName?: string;
  zekken?: string;
  klass?: string;
  tire?: string;
  note?: string;
}

export interface RankingEntry {
  rank: number;
  driverName: string;
  vehicle: string | null;
  bestTime: string;
  bestTimeMs: number;
  eventName: string;
  circuitName: string;
  recordedAt: Date;
}

// ========== レースリザルト（着順＝規定周回完走＋累積タイム順） ==========
// backend の RaceResultEntry / RaceSessionInfo とミラー。

export interface RaceResultEntry {
  rank: number;
  driverName: string;
  vehicle: string | null;
  zekken: string | null;
  lapsDone: number;
  targetLaps: number;
  finished: boolean;
  totalTimeMs: number;
  totalTimeStr: string;
  gapStr: string;
  lastRecordedAt: string;
}

export interface RaceSessionInfo {
  sessionId: string;
  sessionName: string | null;
  lapCount: number;
}

// ========== 認証関連 ==========

export interface LoginRequest {
  email: string;
  password: string;
}

export interface EventLoginRequest {
  eventCode: string;
  driverName: string;
  vehicle?: string;
}

export interface EventLoginResponse {
  event: EventWithCourse;
  sessionId: string;
}

// ========== GPS計測関連 ==========

export interface GPSPosition {
  lat: number;
  lng: number;
  timestamp: number;
  accuracy: number;
}

export interface LapData {
  lapNumber: number;
  lapTimeMs: number;
  lapTimeStr: string;
  timestamp: Date;
  sessionId?: string;    // 計測スタート毎のセッションID
  sessionName?: string;  // 任意のセッション名
  isOutlap?: boolean;    // アウトラップ（1周目の通過・タイムなし）か
}

// ========== 後方互換性のための型エイリアス ==========
// フロントエンドの既存コードとの互換性のため、旧型名を維持

export type Circuit = Course;
export type CircuitCreateInput = CourseCreateInput;
export type CircuitUpdateInput = CourseUpdateInput;
export type EventWithCircuit = EventWithCourse;

// ========== ユーティリティ型 ==========

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface ErrorResponse {
  error: string;
  code?: string;
}

// ========== ライブダッシュボード（feature/live-dashboard） ==========

// ダッシュボードに並べるパネルの識別子
export type PanelKey = 'multiview' | 'ranking' | 'laptime' | 'coursemap';

// ダッシュボードのモード（入口）。gallery=観客（公開視聴）, driver=ドライバー（配信継続）
export type DashboardMode = 'gallery' | 'driver';

// ライブ映像の1フィード（LiveKit remote track + 表示メタ）
// RemoteVideoTrack 等の track 本体は liveStore 内で保持し、型は livekit-client のものを使う。
export interface LiveFeed {
  participantId: string; // LiveKit participant identity
  zekken?: string | null; // ゼッケン（選択の正準キー）
  driverName?: string | null;
  vehicle?: string | null;
}
