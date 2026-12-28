// 認証API ルート

import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../index';
import { LoginRequest, EventLoginRequest } from '../types';
import { formatCourseLines } from '../utils/formatCourse';
import { isJoinWindowOpen } from '../utils/eventWindow';
import { hasActiveGrant } from '../utils/subscription';
import { requireSession } from '../middleware/auth';

const router = Router();

// ========== 自分のアカウント更新（運営者・本人のみ） ==========

/**
 * PUT /api/auth/me
 * ログイン中のユーザーが自分のメールアドレス/パスワードを変更する。
 * パスワード変更時は現在のパスワード(currentPassword)の確認を必須にする。
 * body: { email?, name?, currentPassword?, newPassword? }
 */
router.put('/me', requireSession, async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId;
    if (!userId) { res.status(403).json({ error: 'ログインが必要です' }); return; }
    // 代理ログイン中は、統括が運営の認証情報を変更できないようブロックする
    if (req.session.impersonatorId) {
      res.status(403).json({ error: '代理ログイン中はアカウント情報を変更できません' });
      return;
    }

    const { email, name, currentPassword, newPassword } = req.body as {
      email?: string; name?: string; currentPassword?: string; newPassword?: string;
    };

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }

    const data: { email?: string; name?: string; passwordHash?: string } = {};

    // 名前
    if (name !== undefined && name.trim()) data.name = name.trim();

    // メール変更（重複チェック）
    if (email !== undefined && email.trim()) {
      const normalized = email.trim().toLowerCase();
      if (normalized !== user.email) {
        const dup = await prisma.user.findUnique({ where: { email: normalized } });
        if (dup) { res.status(409).json({ error: 'このメールアドレスは既に使われています' }); return; }
        data.email = normalized;
      }
    }

    // パスワード変更（現在のパスワード確認が必須）
    if (newPassword) {
      if (newPassword.length < 8) { res.status(400).json({ error: '新しいパスワードは8文字以上にしてください' }); return; }
      if (!user.passwordHash || !currentPassword) {
        res.status(400).json({ error: '現在のパスワードを入力してください' }); return;
      }
      const ok = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!ok) { res.status(400).json({ error: '現在のパスワードが正しくありません' }); return; }
      data.passwordHash = await bcrypt.hash(newPassword, 12);
    }

    if (Object.keys(data).length === 0) {
      res.status(400).json({ error: '変更する項目がありません' }); return;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
      select: { id: true, email: true, name: true, role: true },
    });
    res.json({ user: updated });
  } catch (error) {
    console.error('Update me error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ========== イベントコードログイン（参加者） ==========

/**
 * POST /api/auth/event-login
 * イベントコードでログインし、イベント情報とサーキット情報を取得
 */
router.post('/event-login', async (req: Request, res: Response) => {
  try {
    const { eventCode, driverName, vehicle, zekken } = req.body as EventLoginRequest & { zekken?: string };

    // バリデーション（ゼッケンも必須）
    if (!eventCode || !driverName || !vehicle || !zekken) {
      res.status(400).json({ error: 'Event code, driver name, vehicle, and zekken are required' });
      return;
    }

    // イベント検索（コース情報も含む）
    const event = await prisma.event.findUnique({
      where: { eventCode: eventCode.toUpperCase() },
      include: {
        course: true,
        organizer: { select: { cameraEnabled: true } }
      }
    });

    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    // 参加受付は開催開始の24時間前から（前日準備を可能にしつつ、それより早い/終了後は拒否）。
    // 計測・位置共有は別途 isWithinEventWindow で開催時間内に限定される。
    if (!isJoinWindowOpen(event)) {
      res.status(403).json({ error: 'This event is not open for joining yet (opens 24h before start)' });
      return;
    }

    // セッション作成
    req.session.eventId = event.id;
    req.session.driverName = driverName;
    req.session.vehicle = vehicle;
    req.session.zekken = zekken;

    // レスポンス（コース情報を整形して circuit として返す - フロントエンドとの互換性維持）
    res.json({
      event: {
        id: event.id,
        name: event.name,
        eventCode: event.eventCode,
        eventDate: event.eventDate,
        circuit: {
          id: event.course.id,
          name: event.course.name,
          country: event.course.country,
          state: event.course.state,
          ...formatCourseLines(event.course),
          referenceLapTime: event.course.referenceTime
        },
        // 主催者に車載カメラ機能が許可されているか（ドライバー側の配信ボタン出し分け用）
        cameraEnabled: event.organizer.cameraEnabled
      },
      sessionId: req.sessionID
    });
  } catch (error) {
    console.error('Event login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ========== 運営者ログイン ==========

/**
 * POST /api/auth/login
 * メールアドレスとパスワードで運営者ログイン
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body as LoginRequest;

    // バリデーション
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    // ユーザー検索
    const user = await prisma.user.findUnique({
      where: { email }
    });

    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    // パスワード検証
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    // セッション作成
    req.session.userId = user.id;
    req.session.role = user.role;

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        isPromo: user.isPromo,
        subscriptionPlan: user.subscriptionPlan,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionUntil: user.subscriptionUntil,
        // 個人機能が使えるか。EC連携(SubscriptionGrant)・プロモ・旧手動サブスクを
        // すべて見る hasActiveGrant('PERSONAL') で判定する（旧 canUsePaidFeatures は
        // Grant を見ず、EC経由で権限を得たユーザーが /personal に入れない不整合があった）。
        canUsePaid: await hasActiveGrant(user.id, 'PERSONAL')
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ========== ユーザー登録 ==========

/**
 * POST /api/auth/register
 * 新規ユーザー登録（運営者）
 */
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { email, password, name, role } = req.body;

    // バリデーション
    if (!email || !password || !name) {
      res.status(400).json({ error: 'Email, password, and name are required' });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }

    // 既存ユーザーチェック
    const existing = await prisma.user.findUnique({
      where: { email }
    });

    if (existing) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    // パスワードハッシュ化
    const passwordHash = await bcrypt.hash(password, 12);

    // ユーザー作成
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name,
        role: role || 'ORGANIZER'
      }
    });

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ========== ログアウト ==========

/**
 * POST /api/auth/logout
 * セッション破棄
 */
router.post('/logout', (req: Request, res: Response) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      res.status(500).json({ error: 'Failed to logout' });
      return;
    }
    res.json({ success: true });
  });
});

// ========== セッション確認 ==========

/**
 * GET /api/auth/session
 * 現在のセッション情報を取得
 */
router.get('/session', async (req: Request, res: Response) => {
  try {
    if (req.session.userId) {
      // 運営者セッション
      const user = await prisma.user.findUnique({
        where: { id: req.session.userId }
      });

      if (!user) {
        res.status(401).json({ error: 'User not found' });
        return;
      }

      res.json({
        type: 'organizer',
        // 統括が代理ログイン中かどうか（trueなら「統括に戻る」導線を出す）
        impersonating: !!req.session.impersonatorId,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          // 課金状態（フロントの個人計測ゲート判定に使う）
          isPromo: user.isPromo,
          subscriptionPlan: user.subscriptionPlan,
          subscriptionStatus: user.subscriptionStatus,
          subscriptionUntil: user.subscriptionUntil,
          // 個人機能が使えるか。EC連携(SubscriptionGrant)も見る hasActiveGrant で判定。
          canUsePaid: await hasActiveGrant(user.id, 'PERSONAL')
        }
      });
    } else if (req.session.eventId) {
      // 参加者セッション
      const event = await prisma.event.findUnique({
        where: { id: req.session.eventId },
        include: { course: true, organizer: { select: { cameraEnabled: true } } }
      });

      if (!event) {
        res.status(401).json({ error: 'Event not found' });
        return;
      }

      // コントロールラインをネスト形式に整形（event-loginと同じ形にする）。
      // フロントの計測画面は controlLineA.lat 等を参照するため、生のPrisma形
      // （controlLineALat）のままだと落ちる。
      const shapedCourse = {
        id: event.course.id,
        name: event.course.name,
        country: event.course.country,
        state: event.course.state,
        courseType: event.course.courseType,
        sportCategories: event.course.sportCategories,
        ...formatCourseLines(event.course),
        referenceTime: event.course.referenceTime,
        referenceLapTime: event.course.referenceTime,
      };

      res.json({
        type: 'participant',
        event: {
          id: event.id,
          name: event.name,
          eventCode: event.eventCode,
          courseId: event.courseId,
          circuitId: event.courseId, // 後方互換（フロントのcircuitIdエイリアス）
          circuitName: event.course.name,
          course: shapedCourse,
          circuit: shapedCourse, // 後方互換（フロントのcircuitエイリアス）
          // 車載カメラ機能の許可（リロード後も配信ボタンを出し分けられるように）
          cameraEnabled: event.organizer.cameraEnabled,
        },
        driverName: req.session.driverName,
        vehicle: req.session.vehicle
      });
    } else {
      res.status(401).json({ error: 'No active session' });
    }
  } catch (error) {
    console.error('Session check error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
