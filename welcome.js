/**
 * 설치 직후 환영 페이지.
 * 버튼 하나로 판매자센터 리뷰 화면 + 오른쪽 자동답글 패널을 같이 연다.
 * (패널은 사용자가 누른 순간에만 열 수 있어서, 창 번호를 미리 구해 둔다)
 */
const SELLER_REVIEW_URL = 'https://sell.smartstore.naver.com/#/review/search';
const SELLER_URL_PATTERNS = [
  'https://sell.smartstore.naver.com/*',
  'https://sell.storefarm.naver.com/*',
  'https://sell.shop.naver.com/*',
];

let windowId = null;
chrome.windows.getCurrent((win) => {
  windowId = win?.id ?? null;
});

function setNote(text, isError) {
  const el = document.getElementById('ctaNote');
  el.textContent = text || '';
  el.classList.toggle('err', !!isError);
}

function track(event, meta) {
  if (typeof trackAnalyticsEvent === 'function') trackAnalyticsEvent(event, meta || {});
}

/** 누른 순간 바로 호출해야 크롬이 패널을 열어 준다 */
function openPanelNow() {
  if (windowId == null || !chrome.sidePanel?.open) return Promise.resolve(false);
  return chrome.sidePanel
    .open({ windowId })
    .then(() => true)
    .catch(() => false);
}

async function findSellerTab() {
  const tabs = await chrome.tabs.query({ url: SELLER_URL_PATTERNS, windowId: windowId ?? undefined });
  return tabs[0] || null;
}

document.getElementById('startBtn').addEventListener('click', async () => {
  const panelPromise = openPanelNow();
  track('welcome_start', { mode: 'open' });
  try {
    const existing = await findSellerTab();
    if (existing) {
      await chrome.tabs.update(existing.id, { active: true });
    } else {
      await chrome.tabs.create({ url: SELLER_REVIEW_URL, windowId: windowId ?? undefined });
    }
  } catch (_) {
    window.open(SELLER_REVIEW_URL, '_blank');
  }
  const opened = await panelPromise;
  setNote(
    opened
      ? '열렸어요! 오른쪽 창에서 로그인하면 시작돼요.'
      : "오른쪽 맨 위 퍼즐 조각을 누르고 '스마트스토어 AI'를 눌러 주세요.",
    !opened
  );
});

document.getElementById('pointerClose').addEventListener('click', () => {
  document.getElementById('pointer').remove();
});

track('welcome_view');
