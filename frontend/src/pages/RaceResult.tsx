// レースリザルト（着順）表示画面
//
// ベストラップ順ランキング(Ranking.tsx)とは別物。
// レース専用セッションのラップから、規定周回を完走したドライバーを
// 累積タイム昇順で着順表示する。セッション選択・目標周回数・開始ラップ番号を指定できる。

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  CircularProgress,
  Alert,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
} from '@mui/material';
import { ArrowBack, SportsScore } from '@mui/icons-material';
import { useAuthStore } from '../stores/authStore';
import { getRaceResult, getRaceSessions } from '../api/ranking';
import type { RaceResultEntry, RaceSessionInfo } from '../types';

export default function RaceResult() {
  const navigate = useNavigate();
  const { event, isAuthenticated } = useAuthStore();

  const [sessions, setSessions] = useState<RaceSessionInfo[]>([]);
  const [sessionId, setSessionId] = useState<string>(''); // 空=イベント全体
  const [targetLaps, setTargetLaps] = useState<number>(8);
  const [fromLap, setFromLap] = useState<string>(''); // 空=アウトラップ除外のみ

  const [result, setResult] = useState<RaceResultEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // セッション一覧を取得（初回のみ）
  useEffect(() => {
    if (!event) return;
    getRaceSessions(event.id)
      .then(setSessions)
      .catch((err) => console.error('Failed to fetch race sessions:', err));
  }, [event]);

  // リザルト取得。isBackground=true の場合はローディングを出さず裏で更新（ポーリング用）。
  const fetchResult = useCallback(
    async (isBackground = false) => {
      if (!event) {
        setError('イベント情報がありません。イベントに参加してから開いてください。');
        return;
      }
      if (!isBackground) {
        setLoading(true);
        setError(null);
      }
      try {
        const fromLapNumber = fromLap.trim() === '' ? undefined : parseInt(fromLap, 10);
        const data = await getRaceResult(event.id, {
          sessionId: sessionId || undefined,
          targetLaps,
          fromLapNumber:
            fromLapNumber !== undefined && Number.isFinite(fromLapNumber)
              ? fromLapNumber
              : undefined,
        });
        setResult(data);
        if (isBackground) setError(null);
      } catch (err) {
        console.error('Failed to fetch race result:', err);
        if (!isBackground) setError('リザルトの取得に失敗しました。');
      } finally {
        if (!isBackground) setLoading(false);
      }
    },
    [event, sessionId, targetLaps, fromLap],
  );

  // 条件変更時に取得＋5秒ごとの自動更新（ポーリング）
  useEffect(() => {
    fetchResult();
    const intervalId = setInterval(() => fetchResult(true), 5000);
    return () => clearInterval(intervalId);
  }, [fetchResult]);

  const getRankMedal = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `${rank}位`;
  };

  return (
    <Container maxWidth="md" sx={{ mt: 2, pb: 4 }}>
      {/* ヘッダー */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
        <Button startIcon={<ArrowBack />} onClick={() => navigate(-1)} sx={{ mr: 2 }}>
          戻る
        </Button>
        <SportsScore sx={{ mr: 1, color: 'primary.main' }} />
        <Typography variant="h5" component="h1">
          レースリザルト（着順）
        </Typography>
        <Box
          sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary' }}
        >
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: 'success.main',
              animation: 'pulse 1.5s ease-in-out infinite',
              '@keyframes pulse': {
                '0%, 100%': { opacity: 1 },
                '50%': { opacity: 0.3 },
              },
            }}
          />
          <Typography variant="caption">自動更新中</Typography>
        </Box>
      </Box>

      {/* 参加中のイベント */}
      {event && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="caption" color="text.secondary">
            対象イベント
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
            <Typography variant="h6">{event.name}</Typography>
            {event.eventCode && <Chip label={event.eventCode} size="small" color="primary" />}
          </Box>
        </Paper>
      )}

      {/* 集計条件 */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 200, flex: 1 }}>
            <InputLabel id="session-label">セッション</InputLabel>
            <Select
              labelId="session-label"
              label="セッション"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
            >
              <MenuItem value="">イベント全体（全セッション）</MenuItem>
              {sessions.map((s) => (
                <MenuItem key={s.sessionId} value={s.sessionId}>
                  {s.sessionName || '(名称なし)'}（{s.lapCount}ラップ）
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField
            size="small"
            type="number"
            label="目標周回数"
            value={targetLaps}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              setTargetLaps(Number.isFinite(v) && v >= 1 ? v : 1);
            }}
            sx={{ width: 120 }}
            slotProps={{ htmlInput: { min: 1 } }}
          />
          <TextField
            size="small"
            type="number"
            label="開始ラップ番号"
            placeholder="任意"
            value={fromLap}
            onChange={(e) => setFromLap(e.target.value)}
            sx={{ width: 140 }}
            slotProps={{ htmlInput: { min: 1 } }}
            helperText="空欄=自動"
          />
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
          ※ 累積タイム＝正式ラップ（アウトラップ除外）の合計。開始ラップ番号を指定すると、その周以降のみ集計します（試走・フォーメーションを含めて計測した場合の除外用）。
        </Typography>
      </Paper>

      {/* ローディング */}
      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {/* エラー */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* リザルトテーブル */}
      {!loading && !error && (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell width="70px">順位</TableCell>
                <TableCell width="70px">ゼッケン</TableCell>
                <TableCell>ドライバー</TableCell>
                <TableCell align="center" width="80px">周回</TableCell>
                <TableCell align="right">累積タイム</TableCell>
                <TableCell align="right" width="110px">トップ差</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {result.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                      記録がありません
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                result.map((entry, index) => (
                  <TableRow
                    key={`${entry.driverName}-${entry.rank}`}
                    sx={{
                      backgroundColor: index < 3 ? 'action.hover' : 'inherit',
                      '&:hover': { backgroundColor: 'action.selected' },
                      opacity: entry.finished ? 1 : 0.75,
                    }}
                  >
                    <TableCell>
                      <Typography
                        variant="h6"
                        sx={{
                          fontWeight: index < 3 ? 'bold' : 'normal',
                          fontSize: index < 3 ? '1.5rem' : '1.25rem',
                        }}
                      >
                        {getRankMedal(entry.rank)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {entry.zekken || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                        {entry.driverName}
                      </Typography>
                      {entry.vehicle && (
                        <Typography variant="caption" color="text.secondary">
                          {entry.vehicle}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        label={`${entry.lapsDone}/${entry.targetLaps}`}
                        size="small"
                        color={entry.finished ? 'success' : 'default'}
                        variant={entry.finished ? 'filled' : 'outlined'}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Typography
                        variant="h6"
                        sx={{
                          fontFamily: 'monospace',
                          fontWeight: index < 3 ? 'bold' : 'normal',
                          color: index === 0 ? 'primary.main' : 'inherit',
                        }}
                      >
                        {entry.finished ? entry.totalTimeStr : '—'}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                        {entry.gapStr}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* 計測画面へ戻るボタン */}
      {isAuthenticated() && (
        <Button
          fullWidth
          variant="contained"
          size="large"
          sx={{ mt: 3 }}
          onClick={() => navigate('/measurement')}
        >
          計測画面へ戻る
        </Button>
      )}
    </Container>
  );
}
