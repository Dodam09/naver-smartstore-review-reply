/**
 * 점검 모드 — Railway 환경변수 MAINTENANCE_MESSAGE 에 글을 넣으면 AI 기능(답글 생성·말투 분석·지식 초안)을 막는다.
 * 비우거나 지우면 다시 열린다. 확장은 서버가 보낸 error 글을 그대로 보여 준다.
 */
export function getMaintenanceMessage() {
  return String(process.env.MAINTENANCE_MESSAGE || '').trim();
}

export function maintenanceGate(_req, res, next) {
  const message = getMaintenanceMessage();
  if (!message) {
    next();
    return;
  }
  res.status(503).json({ ok: false, error: message, code: 'MAINTENANCE', retryable: false });
}
