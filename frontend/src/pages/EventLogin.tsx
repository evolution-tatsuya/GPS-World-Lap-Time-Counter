// イベントコードログインページ

import { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Container,
  Box,
  TextField,
  Button,
  Typography,
  Alert,
} from '@mui/material';
import { useAuthStore } from '../stores/authStore';
import { apiClient } from '../api/client';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { saveEventCredentials } from '../utils/eventCredentials';
import type { EventLoginResponse } from '../types';

export default function EventLogin() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const setEventSession = useAuthStore((state) => state.setEventSession);
  // 既に参加セッションがある場合（アプリ起動時の自動再ログインが成功した場合を含む）は
  // 計測画面へ自動で進める。PWAは /event-login で起動するため、これが無いと
  // 自動再ログインに成功しても参加フォームに留まってしまう。
  const event = useAuthStore((state) => state.event);
  const restoring = useAuthStore((state) => state.restoring);

  useEffect(() => {
    if (!restoring && event) {
      navigate('/measurement', { replace: true });
    }
  }, [restoring, event, navigate]);

  // イベントコードは uncontrolled（value を渡さず ref から読む）。
  // controlled + onChange の toUpperCase 差し替えは、iOSの予測変換と併さって
  // カーソルが飛び「打ちながら削除できない/累積する」不具合の原因になるため。
  // 大文字表示は CSS(textTransform)、値の大文字化は送信時に行う。
  // QR経由（/event-login?code=XXXXXX）で来た場合はイベントコードを自動入力する。
  // uncontrolled方式(ref)を壊さないよう defaultValue に渡す（再レンダリングでカーソルが飛ばない）。
  const [searchParams] = useSearchParams();
  const prefilledCode = (searchParams.get('code') ?? '').trim().toUpperCase().slice(0, 6);

  const codeRef = useRef<HTMLInputElement>(null);
  const [codeEmpty, setCodeEmpty] = useState(prefilledCode === '');
  const [driverName, setDriverName] = useState('');
  const [zekken, setZekken] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const normalizedCode = (codeRef.current?.value ?? '').trim().toUpperCase();
      const response = await apiClient.post<EventLoginResponse>('/auth/event-login', {
        eventCode: normalizedCode,
        driverName,
        vehicle: vehicle || undefined,
        zekken: zekken.trim(),
      });

      setEventSession(response.event, driverName, vehicle);
      // PWA完全終了でCookieが揮発しても自動再ログインできるよう、参加情報を端末に控える。
      saveEventCredentials({
        eventCode: normalizedCode,
        driverName,
        vehicle,
        zekken: zekken.trim(),
      });
      navigate('/measurement');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('eventLogin.failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container maxWidth="sm" sx={{ mt: 8 }}>
      {/* 言語選択（ログイン前に選ぶ。以降のページに反映される） */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <LanguageSwitcher />
      </Box>

      <Typography variant="h4" component="h1" gutterBottom>
        {t('eventLogin.title')}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t('eventLogin.description')}
      </Typography>

      <Box component="form" onSubmit={handleSubmit} sx={{ mt: 3 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <TextField
          fullWidth
          label={t('eventLogin.eventCode')}
          inputRef={codeRef}
          defaultValue={prefilledCode}
          onChange={(e) => setCodeEmpty(e.target.value.trim() === '')}
          placeholder="ABC123"
          required
          sx={{ mb: 2 }}
          slotProps={{
            htmlInput: {
              maxLength: 6,
              // iOSの予測変換/自動修正で「打ちながら削除できない/累積する」不具合を防ぐ。
              autoCapitalize: 'characters',
              autoComplete: 'one-time-code',
              autoCorrect: 'off',
              spellCheck: false,
              inputMode: 'text',
              // 大文字は表示のみCSSで行う（値の書き換えはしない＝カーソルが飛ばない）。
              style: { textTransform: 'uppercase' }
            }
          }}
          helperText={t('eventLogin.codeHint')}
        />

        <TextField
          fullWidth
          label={t('eventLogin.driverName')}
          value={driverName}
          onChange={(e) => setDriverName(e.target.value)}
          required
          sx={{ mb: 2 }}
        />

        <TextField
          fullWidth
          label={t('eventLogin.vehicle')}
          value={vehicle}
          onChange={(e) => setVehicle(e.target.value)}
          placeholder="例: FD2 CIVIC TYPE R"
          required
          sx={{ mb: 2 }}
        />

        <TextField
          fullWidth
          label="ゼッケン番号"
          value={zekken}
          onChange={(e) => setZekken(e.target.value)}
          placeholder="例: 7"
          required
          sx={{ mb: 3 }}
          slotProps={{
            htmlInput: {
              maxLength: 5,
              inputMode: 'numeric',
              autoComplete: 'off',
              autoCorrect: 'off',
              spellCheck: false,
            },
          }}
        />

        <Button
          type="submit"
          fullWidth
          variant="contained"
          size="large"
          disabled={loading || codeEmpty || !driverName || !vehicle || !zekken.trim()}
        >
          {loading ? t('eventLogin.joining') : t('eventLogin.join')}
        </Button>

        {/* 観戦・運営の導線（PWAはこの画面から起動するため、参加者以外もここから移動できる） */}
        <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
          <Button fullWidth variant="outlined" onClick={() => navigate('/gallery')}>
            観戦する
          </Button>
          <Button fullWidth variant="outlined" onClick={() => navigate('/login')}>
            運営者ログイン
          </Button>
        </Box>

        <Button
          fullWidth
          onClick={() => navigate('/')}
          sx={{ mt: 1 }}
        >
          {t('common.back')}
        </Button>
      </Box>
    </Container>
  );
}
