/** 옆 창: 「문의하기」 버튼 + 새 답이 오면 맨 위에 알림 */
(function () {
  const notice = document.getElementById('supportNotice');
  const open = () => openOrFocusExtensionTab('support.html');
  document.getElementById('openSupportBtn')?.addEventListener('click', open);
  if (!notice) return;
  notice.addEventListener('click', open);

  async function check() {
    try {
      const latest = latestSupportReplyAt(await loadSupportPosts());
      const seen = (await chrome.storage.local.get(SUPPORT_SEEN_KEY))[SUPPORT_SEEN_KEY] || '';
      notice.hidden = !(latest && latest > seen);
    } catch (_) {
      notice.hidden = true;
    }
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[SUPPORT_SEEN_KEY]) notice.hidden = true;
  });
  check();
})();
