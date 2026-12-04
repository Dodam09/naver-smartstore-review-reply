const COLUMN_ALIASES = {
  id: ['리뷰글번호', '글번호', '리뷰 글번호', '리뷰번호', 'review_id', 'reviewid', 'review no'],
  content: ['리뷰상세내용', '리뷰내용', '구매평', '리뷰', '리뷰 본문', 'review', 'review_content', 'comment'],
  rating: ['구매자평점', '평점', '별점', 'rating', 'score'],
  product: ['상품명', '상품', 'product', 'product_name'],
  reviewType: ['리뷰구분', 'review_type'],
  replyStatus: ['답글여부', '답글 여부', 'reply_status'],
  option: ['옵션', 'option'],
  writer: ['등록자', '작성자', '구매자id', '구매자', 'writer', 'user'],
};


const INQUIRY_DRAFT_KEY = CONFIG.INQUIRY_DRAFT_KEY || 'smartstoreInquiryDraft';
const INQUIRY_PARSE_CACHE_KEY = CONFIG.INQUIRY_PARSE_CACHE_KEY || 'smartstoreInquiryParseCache';
const INQUIRY_STORAGE_KEY = CONFIG.INQUIRY_STORAGE_KEY || 'smartstoreInquiryReplies';
const INQUIRY_APPLY_ENABLED_KEY = CONFIG.INQUIRY_APPLY_ENABLED_KEY || 'smartstoreInquiryApplyEnabled';
const INQUIRY_PROGRESS_KEY = CONFIG.INQUIRY_PROGRESS_KEY || 'smartstoreInquiryJobProgress';
const INQUIRY_REFERENCE_CACHE_KEY = CONFIG.INQUIRY_REFERENCE_CACHE_KEY || 'smartstoreInquiryReferenceCache';
const INQUIRY_TEST_DRAFT_KEY = CONFIG.INQUIRY_TEST_DRAFT_KEY || 'smartstoreInquiryTestDraft';

const els = {
  tabs: document.querySelectorAll('.tab'),
  panelWork: document.getElementById('panelWork'),
  panelInquiry: document.getElementById('panelInquiry'),
  panelSettings: document.getElementById('panelSettings'),
  apiKey: document.getElementById('apiKey'),
  tonePreset: document.getElementById('tonePreset'),
  presetNote: document.getElementById('presetNote'),
  systemPrompt: document.getElementById('systemPrompt'),
  sampleReplies: document.getElementById('sampleReplies'),
  sampleCount: document.getElementById('sampleCount'),
  sampleFlowStatus: document.getElementById('sampleFlowStatus'),
  sampleStepLoad: document.getElementById('sampleStepLoad'),
  sampleStepAnalyze: document.getElementById('sampleStepAnalyze'),
  sampleStepApply: document.getElementById('sampleStepApply'),
  sampleFile: document.getElementById('sampleFile'),
  downloadSampleXlsxBtn: document.getElementById('downloadSampleXlsxBtn'),
  downloadSampleTxtBtn: document.getElementById('downloadSampleTxtBtn'),
  openStylePickBtn: document.getElementById('openStylePickBtn'),
  openInquiryStylePickBtn: document.getElementById('openInquiryStylePickBtn'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  inquiryTonePreset: document.getElementById('inquiryTonePreset'),
  inquiryPresetNote: document.getElementById('inquiryPresetNote'),
  inquirySystemPrompt: document.getElementById('inquirySystemPrompt'),
  inquirySampleReplies: document.getElementById('inquirySampleReplies'),
  inquirySampleCount: document.getElementById('inquirySampleCount'),
  inquirySampleFlowStatus: document.getElementById('inquirySampleFlowStatus'),
  inquirySampleStepLoad: document.getElementById('inquirySampleStepLoad'),
  inquirySampleStepAnalyze: document.getElementById('inquirySampleStepAnalyze'),
  inquirySampleStepApply: document.getElementById('inquirySampleStepApply'),
  inquirySampleFile: document.getElementById('inquirySampleFile'),
  inquiryDownloadSampleXlsxBtn: document.getElementById('inquiryDownloadSampleXlsxBtn'),
  inquiryDownloadSampleTxtBtn: document.getElementById('inquiryDownloadSampleTxtBtn'),
  inquiryAnalyzeBtn: document.getElementById('inquiryAnalyzeBtn'),
  fetchDays: document.getElementById('fetchDays'),
  fetchBtn: document.getElementById('fetchBtn'),
  xlsxFile: document.getElementById('xlsxFile'),
  selectBtn: document.getElementById('selectBtn'),
  clearBtn: document.getElementById('clearBtn'),
  headerTourBtn: document.getElementById('headerTourBtn'),
  status: document.getElementById('status'),
  fileSummary: document.getElementById('fileSummary'),
  inquiryFetchDays: document.getElementById('inquiryFetchDays'),
  inquiryFetchBtn: document.getElementById('inquiryFetchBtn'),
  reviewFetchNotice: document.getElementById('reviewFetchNotice'),
  inquiryFetchNotice: document.getElementById('inquiryFetchNotice'),
  openReviewCenterBtn: document.getElementById('openReviewCenterBtn'),
  openInquiryCenterBtn: document.getElementById('openInquiryCenterBtn'),
  inquirySelectBtn: document.getElementById('inquirySelectBtn'),
  inquiryApplyHint: document.getElementById('inquiryApplyHint'),
  inquiryStatus: document.getElementById('inquiryStatus'),
  inquirySummary: document.getElementById('inquirySummary'),
  reviewFlow1: document.getElementById('reviewFlow1'),
  reviewFlow2: document.getElementById('reviewFlow2'),
  reviewModeWork: document.getElementById('reviewModeWork'),
  reviewModeStyle: document.getElementById('reviewModeStyle'),
  reviewActiveStyleBanner: document.getElementById('reviewActiveStyleBanner'),
  reviewActiveStylePrompt: document.getElementById('reviewActiveStylePrompt'),
  reviewActiveStyleChangeBtn: document.getElementById('reviewActiveStyleChangeBtn'),
  reviewWorkPanel: document.getElementById('reviewWorkPanel'),
  reviewStylePanel: document.getElementById('reviewStylePanel'),
  reviewStyleModeList: document.getElementById('reviewStyleModeList'),
  reviewLearnedPromptEditor: document.getElementById('reviewLearnedPromptEditor'),
  reviewLearnedSystemPrompt: document.getElementById('reviewLearnedSystemPrompt'),
  reviewLearnedSystemPromptPaste: document.getElementById('reviewLearnedSystemPromptPaste'),
  reviewLearnedPromptEditorPaste: document.getElementById('reviewLearnedPromptEditorPaste'),
  reviewLearnedPromptHostPick: document.getElementById('reviewLearnedPromptHostPick'),
  reviewLearnedPromptHostPaste: document.getElementById('reviewLearnedPromptHostPaste'),
  reviewStepFetch: document.getElementById('reviewStepFetch'),
  reviewStepCompose: document.getElementById('reviewStepCompose'),
  reviewGoComposeBtn: document.getElementById('reviewGoComposeBtn'),
  reviewBackFetchBtn: document.getElementById('reviewBackFetchBtn'),
  inquiryFlow1: document.getElementById('inquiryFlow1'),
  inquiryFlow2: document.getElementById('inquiryFlow2'),
  inquiryModeWork: document.getElementById('inquiryModeWork'),
  inquiryModeStyle: document.getElementById('inquiryModeStyle'),
  inquiryModeTest: document.getElementById('inquiryModeTest'),
  inquiryModeKnowledge: document.getElementById('inquiryModeKnowledge'),
  inquiryActiveStyleBanner: document.getElementById('inquiryActiveStyleBanner'),
  inquiryActiveStylePrompt: document.getElementById('inquiryActiveStylePrompt'),
  inquiryActiveStyleChangeBtn: document.getElementById('inquiryActiveStyleChangeBtn'),
  inquiryWorkPanel: document.getElementById('inquiryWorkPanel'),
  inquiryStylePanel: document.getElementById('inquiryStylePanel'),
  inquiryTestPanel: document.getElementById('inquiryTestPanel'),
  inquiryKnowledgePanel: document.getElementById('inquiryKnowledgePanel'),
  inquiryTestProduct: document.getElementById('inquiryTestProduct'),
  inquiryTestProductName: document.getElementById('inquiryTestProductName'),
  inquiryTestProductHint: document.getElementById('inquiryTestProductHint'),
  inquiryTestQuestion: document.getElementById('inquiryTestQuestion'),
  inquiryTestResult: document.getElementById('inquiryTestResult'),
  inquiryTestResultBlock: document.getElementById('inquiryTestResultBlock'),
  inquiryTestBanner: document.getElementById('inquiryTestBanner'),
  inquiryTestBannerTitle: document.getElementById('inquiryTestBannerTitle'),
  inquiryTestBannerDetail: document.getElementById('inquiryTestBannerDetail'),
  inquiryTestMeta: document.getElementById('inquiryTestMeta'),
  inquiryTestBtn: document.getElementById('inquiryTestBtn'),
  inquiryTestStatus: document.getElementById('inquiryTestStatus'),
  inquiryTestUsageHint: document.getElementById('inquiryTestUsageHint'),
  inquiryStyleModeList: document.getElementById('inquiryStyleModeList'),
  inquiryLearnedPromptEditor: document.getElementById('inquiryLearnedPromptEditor'),
  inquiryLearnedSystemPrompt: document.getElementById('inquiryLearnedSystemPrompt'),
  inquiryLearnedSystemPromptPaste: document.getElementById('inquiryLearnedSystemPromptPaste'),
  inquiryLearnedPromptEditorPaste: document.getElementById('inquiryLearnedPromptEditorPaste'),
  inquiryLearnedPromptHostPick: document.getElementById('inquiryLearnedPromptHostPick'),
  inquiryLearnedPromptHostPaste: document.getElementById('inquiryLearnedPromptHostPaste'),
  inquiryStepFetch: document.getElementById('inquiryStepFetch'),
  inquiryStepCompose: document.getElementById('inquiryStepCompose'),
  inquiryGoComposeBtn: document.getElementById('inquiryGoComposeBtn'),
  inquiryBackFetchBtn: document.getElementById('inquiryBackFetchBtn'),
  accountCard: document.getElementById('accountCard'),
  accountCardDesc: document.getElementById('accountCardDesc'),
  accountTrialPerk: document.getElementById('accountTrialPerk'),
  accountLoggedOut: document.getElementById('accountLoggedOut'),
  accountLoggedIn: document.getElementById('accountLoggedIn'),
  reviewLoginPromo: document.getElementById('reviewLoginPromo'),
  inquiryLoginPromo: document.getElementById('inquiryLoginPromo'),
  googleLoginBtn: document.getElementById('googleLoginBtn'),
  kakaoLoginBtn: document.getElementById('kakaoLoginBtn'),
  naverLoginBtn: document.getElementById('naverLoginBtn'),
  logoutBtn: document.getElementById('logoutBtn'),
  refreshUsageBtn: document.getElementById('refreshUsageBtn'),
  openBillingBtn: document.getElementById('openBillingBtn'),
  billingModeHint: document.getElementById('billingModeHint'),
  openBillingManageBtn: document.getElementById('openBillingManageBtn'),
  paymentHistorySection: document.getElementById('paymentHistorySection'),
  paymentHistoryList: document.getElementById('paymentHistoryList'),
  undoCancelBtn: document.getElementById('undoCancelBtn'),
  cancelSubscriptionBtn: document.getElementById('cancelSubscriptionBtn'),
  cancelConfirmBox: document.getElementById('cancelConfirmBox'),
  cancelConfirmOk: document.getElementById('cancelConfirmOk'),
  cancelConfirmBack: document.getElementById('cancelConfirmBack'),
  cancelConfirmStatus: document.getElementById('cancelConfirmStatus'),
  accountActionStatus: document.getElementById('accountActionStatus'),
  accountStatus: document.getElementById('accountStatus'),
  accountSummary: document.getElementById('accountSummary'),
  apiKeyCard: document.getElementById('apiKeyCard'),
  apiKeyHint: document.getElementById('apiKeyHint'),
  headerSub: document.getElementById('headerSub'),
  accountCardDesc: document.getElementById('accountCardDesc'),
};

let parsedRows = [];
let columnMap = {};
let parseMeta = null;
let selectedIds = new Set();
let jobPollTimer = null;
let settingsSaveTimer = null;
let inquiryRows = [];
let inquiryJobPollTimer = null;
let reviewStyle;
let inquiryStyle;
let googleLoginEnabled = false;
let kakaoLoginEnabled = false;
let naverLoginEnabled = false;
let authGateActive = false;
let reviewPanelStep = 'fetch';
let inquiryPanelStep = 'fetch';
let reviewPanelMode = 'work';
let inquiryPanelMode = 'work';
let inquiryTestProducts = [];
let inquiryTestSaveTimer = null;

init();

async function init() {
  if (typeof trackAnalyticsOpen === 'function') {
    trackAnalyticsOpen();
  }
  initTabs();
  initWorkPanelSteps();

  reviewStyle = createStyleChannel({
    channelId: 'review',
    label: '리뷰',
    builtinPresets: BUILTIN_TONE_PRESETS,
    learnedPresetId: REVIEW_LEARNED_PRESET_ID,
    storageKeys: {
      systemPrompt: 'systemPrompt',
      tonePresetId: 'tonePresetId',
      customPresets: 'customPresets',
      sampleReplies: 'sampleReplies',
      sampleFlow: 'sampleFlow',
      activeStyleMode: 'styleActiveMode',
      savedCustomPrompt: 'savedCustomPrompt',
      savedPresetId: 'savedPresetId',
    },
    els: {
      tonePreset: els.tonePreset,
      presetNote: els.presetNote,
      systemPrompt: els.systemPrompt,
      sampleReplies: els.sampleReplies,
      sampleCount: els.sampleCount,
      sampleFlowStatus: els.sampleFlowStatus,
      sampleStepLoad: els.sampleStepLoad,
      sampleStepAnalyze: els.sampleStepAnalyze,
      sampleStepApply: els.sampleStepApply,
      sampleFile: els.sampleFile,
      downloadSampleXlsxBtn: els.downloadSampleXlsxBtn,
      downloadSampleTxtBtn: els.downloadSampleTxtBtn,
      openStylePickBtn: els.openStylePickBtn,
      analyzeBtn: els.analyzeBtn,
      activeStyleBanner: els.reviewActiveStyleBanner,
      activeStylePrompt: els.reviewActiveStylePrompt,
      learnedPromptEditor: els.reviewLearnedPromptEditor,
      learnedSystemPrompt: els.reviewLearnedSystemPrompt,
      learnedSystemPromptPaste: els.reviewLearnedSystemPromptPaste,
      learnedPromptEditorPaste: els.reviewLearnedPromptEditorPaste,
      styleModeList: els.reviewStyleModeList,
    },
    getApiKey: () => (els.apiKey ? els.apiKey.value.trim() : ''),
    getModel: () => CONFIG.GEMINI_MODEL,
    onSettingsDirty: scheduleSaveSettings,
    features: { stylePick: true },
  });

  inquiryStyle = createStyleChannel({
    channelId: 'inquiry',
    label: '문의',
    builtinPresets: BUILTIN_INQUIRY_TONE_PRESETS,
    learnedPresetId: INQUIRY_LEARNED_PRESET_ID,
    storageKeys: {
      systemPrompt: 'inquirySystemPrompt',
      tonePresetId: 'inquiryTonePresetId',
      customPresets: 'inquiryCustomPresets',
      sampleReplies: 'inquirySampleReplies',
      sampleFlow: 'inquirySampleFlow',
      activeStyleMode: 'inquiryStyleActiveMode',
      savedCustomPrompt: 'inquirySavedCustomPrompt',
      savedPresetId: 'inquirySavedPresetId',
    },
    els: {
      tonePreset: els.inquiryTonePreset,
      presetNote: els.inquiryPresetNote,
      systemPrompt: els.inquirySystemPrompt,
      sampleReplies: els.inquirySampleReplies,
      sampleCount: els.inquirySampleCount,
      sampleFlowStatus: els.inquirySampleFlowStatus,
      sampleStepLoad: els.inquirySampleStepLoad,
      sampleStepAnalyze: els.inquirySampleStepAnalyze,
      sampleStepApply: els.inquirySampleStepApply,
      sampleFile: els.inquirySampleFile,
      downloadSampleXlsxBtn: els.inquiryDownloadSampleXlsxBtn,
      downloadSampleTxtBtn: els.inquiryDownloadSampleTxtBtn,
      openStylePickBtn: els.openInquiryStylePickBtn,
      analyzeBtn: els.inquiryAnalyzeBtn,
      activeStyleBanner: els.inquiryActiveStyleBanner,
      activeStylePrompt: els.inquiryActiveStylePrompt,
      learnedPromptEditor: els.inquiryLearnedPromptEditor,
      learnedSystemPrompt: els.inquiryLearnedSystemPrompt,
      learnedSystemPromptPaste: els.inquiryLearnedSystemPromptPaste,
      learnedPromptEditorPaste: els.inquiryLearnedPromptEditorPaste,
      styleModeList: els.inquiryStyleModeList,
    },
    getApiKey: () => (els.apiKey ? els.apiKey.value.trim() : ''),
    getModel: () => CONFIG.GEMINI_MODEL,
    onSettingsDirty: scheduleSaveSettings,
    features: { stylePick: true },
  });

  reviewStyle.bindEvents();
  inquiryStyle.bindEvents();

  els.xlsxFile.addEventListener('change', onFileSelected);
  els.fetchBtn.addEventListener('click', onFetchFromSeller);
  els.inquiryFetchBtn.addEventListener('click', onFetchInquiries);
  els.openReviewCenterBtn?.addEventListener('click', () => openSellerCenter('review'));
  els.openInquiryCenterBtn?.addEventListener('click', () => openSellerCenter('inquiry'));
  els.inquirySelectBtn.addEventListener('click', async () => {
    // 응대 지침을 자동으로 만드는 중에는 버튼이 막혀 있다
    if (autoToneRuns.inquiry) return;
    await maybeAutoTone('inquiry').catch(() => false);
    const ok = await ensureStyleOrFocus('inquiry');
    if (ok) openInquiryWorkPage();
  });
  els.selectBtn.addEventListener('click', async () => {
    // 자동 말투를 만드는 중에는 버튼이 막혀 있다(여러 번 눌러 작업 화면이 여러 개 열리지 않게)
    if (autoToneRuns.review) return;
    // 말투가 아직 없으면 예전 답글로 자동으로 만든 뒤 진행
    await maybeAutoTone().catch(() => false);
    const ok = await ensureStyleOrFocus('review');
    if (ok) openWorkPage();
  });
  els.clearBtn.addEventListener('click', onClearStorage);
  document.querySelectorAll('[data-style-reset-btn]').forEach((btn) => {
    btn.addEventListener('click', () => onResetStyle(btn.dataset.styleResetBtn));
  });
  storageGet(CONFIG.SETTINGS_KEY).then((d) => updateStyleResetRows(d[CONFIG.SETTINGS_KEY] || {}));
  els.headerTourBtn?.addEventListener('click', async () => {
    try {
      await startOnboardingTour({ force: true });
    } catch (err) {
      console.warn('튜토리얼 열기 실패:', err);
    }
  });
  els.openStylePickBtn.addEventListener('click', openStylePickPage);
  els.openInquiryStylePickBtn.addEventListener('click', openInquiryStylePickPage);
  els.apiKey.addEventListener('input', scheduleSaveSettings);
  els.fetchDays.addEventListener('change', scheduleSaveSettings);
  els.inquiryFetchDays.addEventListener('change', scheduleSaveSettings);
  els.googleLoginBtn?.addEventListener('click', onGoogleLogin);
  els.kakaoLoginBtn?.addEventListener('click', onKakaoLogin);
  els.naverLoginBtn?.addEventListener('click', onNaverLogin);
  document.getElementById('emailLoginBtn')?.addEventListener('click', () => onEmailAuth('login'));
  document.getElementById('emailRegisterBtn')?.addEventListener('click', () => onEmailAuth('register'));
  document.querySelectorAll('[data-login-promo]').forEach((btn) => {
    btn.addEventListener('click', onKakaoLogin);
  });
  document.querySelectorAll('[data-login-promo-naver]').forEach((btn) => {
    btn.addEventListener('click', onNaverLogin);
  });
  document.querySelectorAll('[data-login-promo-google]').forEach((btn) => {
    btn.addEventListener('click', onGoogleLogin);
  });
  document.querySelectorAll('[data-dismiss-promo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (els.reviewLoginPromo) els.reviewLoginPromo.hidden = true;
      if (els.inquiryLoginPromo) els.inquiryLoginPromo.hidden = true;
    });
  });
  els.logoutBtn?.addEventListener('click', onLogoutAccount);
  els.refreshUsageBtn?.addEventListener('click', onRefreshAccountUsage);
  els.openBillingBtn?.addEventListener('click', onOpenBillingPage);
  els.openBillingManageBtn?.addEventListener('click', onOpenBillingManagePage);
  els.undoCancelBtn?.addEventListener('click', onUndoCancelSubscription);
  els.cancelSubscriptionBtn?.addEventListener('click', onShowCancelSubscriptionConfirm);
  els.cancelConfirmOk?.addEventListener('click', onConfirmCancelSubscription);
  els.cancelConfirmBack?.addEventListener('click', onHideCancelSubscriptionConfirm);

  chrome.storage.onChanged.addListener(onStorageChanged);

  const data = await storageGet([
    CONFIG.SETTINGS_KEY,
    CONFIG.PARSE_CACHE_KEY,
    CONFIG.PROGRESS_KEY,
    CONFIG.DRAFT_KEY,
    CONFIG.APPLY_ENABLED_KEY,
    INQUIRY_PARSE_CACHE_KEY,
    INQUIRY_STORAGE_KEY,
    INQUIRY_APPLY_ENABLED_KEY,
    INQUIRY_DRAFT_KEY,
    INQUIRY_PROGRESS_KEY,
  ]);

  const settings = data[CONFIG.SETTINGS_KEY] || {};
  if (els.apiKey) els.apiKey.value = settings.apiKey || '';
  renderLookupDayOptions(els.fetchDays, {
    includeLong: true,
    selected: settings.reviewLookupDays ?? 7,
  });
  renderLookupDayOptions(els.inquiryFetchDays, {
    includeLong: true,
    selected: settings.inquiryLookupDays ?? 7,
  });
  reviewStyle.initFromSettings(settings);
  inquiryStyle.initFromSettings(settings);

  restoreParseCache(data[CONFIG.PARSE_CACHE_KEY]);
  restoreInquiryCache(data[INQUIRY_PARSE_CACHE_KEY]);
  updateWorkButton(data[CONFIG.DRAFT_KEY]);
  updateInquiryWorkButton(data[INQUIRY_DRAFT_KEY]);
  refreshInquiryApplyHint();
  refreshJobStatus();
  refreshInquiryJobStatus();
  updateReviewFlowBar();
  updateInquiryFlowBar();
  chrome.storage.local.get([CONFIG.DRAFT_KEY, INQUIRY_DRAFT_KEY], (data) => {
    if (parsedRows.length || (data[CONFIG.DRAFT_KEY]?.items?.length || 0) > 0) {
      setReviewPanelStep('compose');
    } else {
      setReviewPanelStep('fetch');
    }
    if (inquiryRows.length || (data[INQUIRY_DRAFT_KEY]?.items?.length || 0) > 0) {
      setInquiryPanelStep('compose');
    } else {
      setInquiryPanelStep('fetch');
    }
  });
  await initAccountUi();
  await consumeUxFlags();
  setTimeout(() => {
    startOnboardingTourIfNeeded().catch(() => {});
  }, 400);
  let accountFocusSyncTimer = null;
  function scheduleAccountResync() {
    if (!useAiProxy()) return;
    clearTimeout(accountFocusSyncTimer);
    accountFocusSyncTimer = setTimeout(() => {
      syncAccountUi({ force: true }).catch(() => {});
    }, 250);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushInquiryTestDraft();
    else scheduleAccountResync();
  });
  window.addEventListener('focus', scheduleAccountResync);
  window.addEventListener('pagehide', flushInquiryTestDraft);
}

function initWorkPanelSteps() {
  els.reviewModeWork?.addEventListener('click', () => setReviewPanelMode('work'));
  els.reviewModeStyle?.addEventListener('click', () => setReviewPanelMode('style'));
  els.reviewActiveStyleChangeBtn?.addEventListener('click', () => setReviewPanelMode('style'));
  els.inquiryModeWork?.addEventListener('click', () => setInquiryPanelMode('work'));
  els.inquiryModeStyle?.addEventListener('click', () => setInquiryPanelMode('style'));
  els.inquiryModeTest?.addEventListener('click', () => setInquiryPanelMode('test'));
  els.inquiryModeKnowledge?.addEventListener('click', () => setInquiryPanelMode('knowledge'));
  els.inquiryTestBtn?.addEventListener('click', onInquiryTestGenerate);
  document.getElementById('openKnowledgeManageBtn')?.addEventListener('click', () => {
    if (typeof openOrFocusExtensionTab === 'function') {
      openOrFocusExtensionTab('knowledge-manage.html');
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL('knowledge-manage.html') });
    }
  });
  document.getElementById('inquiryApproveFactBtn')?.addEventListener('click', approveInquiryFactToKb);
  els.inquiryTestProduct?.addEventListener('change', onInquiryTestProductChange);
  els.inquiryTestProductName?.addEventListener('input', scheduleSaveInquiryTestDraft);
  els.inquiryTestQuestion?.addEventListener('input', scheduleSaveInquiryTestDraft);
  els.inquiryTestResult?.addEventListener('input', scheduleSaveInquiryTestDraft);
  els.inquiryActiveStyleChangeBtn?.addEventListener('click', () => setInquiryPanelMode('style'));

  els.reviewFlow1?.addEventListener('click', () => setReviewPanelStep('fetch'));
  els.reviewFlow2?.addEventListener('click', () => {
    if (!parsedRows.length) return;
    setReviewPanelStep('compose');
  });
  els.reviewGoComposeBtn?.addEventListener('click', () => setReviewPanelStep('compose'));
  els.reviewBackFetchBtn?.addEventListener('click', () => setReviewPanelStep('fetch'));

  els.inquiryFlow1?.addEventListener('click', () => setInquiryPanelStep('fetch'));
  els.inquiryFlow2?.addEventListener('click', () => {
    if (!canEnterInquiryCompose()) return;
    setInquiryPanelStep('compose');
  });
  els.inquiryGoComposeBtn?.addEventListener('click', () => setInquiryPanelStep('compose'));
  els.inquiryBackFetchBtn?.addEventListener('click', () => setInquiryPanelStep('fetch'));
}

function canEnterInquiryCompose() {
  return inquiryRows.length > 0 || !els.inquirySelectBtn?.disabled;
}

function setReviewPanelMode(mode) {
  reviewPanelMode = mode;
  els.reviewModeWork?.classList.toggle('active', mode === 'work');
  els.reviewModeStyle?.classList.toggle('active', mode === 'style');
  els.reviewWorkPanel?.classList.toggle('active', mode === 'work');
  els.reviewStylePanel?.classList.toggle('active', mode === 'style');
  if (mode === 'style') {
    reviewStyle?.updateSampleFlowUI();
    setStatus('판매자센터 답글을 분석해 내 말투로 설정합니다.');
  } else {
    refreshReviewWorkStatus();
  }
}

function setInquiryPanelMode(mode) {
  // 답글 테스트·지식관리 UI는 스토어 비노출 — 진입 시 작업 모드로 돌림
  if (mode === 'test' || mode === 'knowledge') mode = 'work';
  inquiryPanelMode = mode;
  els.inquiryModeWork?.classList.toggle('active', mode === 'work');
  els.inquiryModeStyle?.classList.toggle('active', mode === 'style');
  els.inquiryModeTest?.classList.toggle('active', false);
  els.inquiryModeKnowledge?.classList.toggle('active', false);
  els.inquiryWorkPanel?.classList.toggle('active', mode === 'work');
  els.inquiryStylePanel?.classList.toggle('active', mode === 'style');
  els.inquiryTestPanel?.classList.toggle('active', false);
  els.inquiryKnowledgePanel?.classList.toggle('active', false);
  if (els.inquiryTestPanel) {
    els.inquiryTestPanel.hidden = true;
    els.inquiryTestPanel.setAttribute('aria-hidden', 'true');
  }
  if (els.inquiryKnowledgePanel) {
    els.inquiryKnowledgePanel.hidden = true;
    els.inquiryKnowledgePanel.setAttribute('aria-hidden', 'true');
  }
  if (els.inquiryActiveStyleBanner) {
    els.inquiryActiveStyleBanner.hidden = false;
  }
  if (mode === 'style') {
    inquiryStyle?.updateSampleFlowUI();
    setInquiryStatus('판매자센터 문의 답글을 분석해 내 말투로 설정합니다.');
  } else {
    flushInquiryTestDraft();
    refreshInquiryWorkStatus();
  }
}

function scheduleSaveInquiryTestDraft() {
  clearTimeout(inquiryTestSaveTimer);
  inquiryTestSaveTimer = setTimeout(() => {
    saveInquiryTestDraft().catch(() => {});
  }, 150);
}

function flushInquiryTestDraft() {
  clearTimeout(inquiryTestSaveTimer);
  inquiryTestSaveTimer = null;
  void saveInquiryTestDraft();
}

async function saveInquiryTestDraft(extra = {}) {
  if (!els.inquiryTestQuestion && !els.inquiryTestProduct && !els.inquiryTestProductName) return;
  const selected = getSelectedInquiryTestProduct();
  const existing = (await storageGet([INQUIRY_TEST_DRAFT_KEY]))[INQUIRY_TEST_DRAFT_KEY] || {};
  await storageSet({
    [INQUIRY_TEST_DRAFT_KEY]: {
      ...existing,
      productName: selected?.name || String(els.inquiryTestProductName?.value || '').trim() || existing.productName || '',
      productNo: selected?.productNo || existing.productNo || '',
      question: String(els.inquiryTestQuestion?.value || ''),
      result: String(els.inquiryTestResult?.value || ''),
      statusText: String(els.inquiryTestBannerTitle?.textContent || els.inquiryTestStatus?.textContent || ''),
      statusDetail: String(els.inquiryTestBannerDetail?.textContent || ''),
      statusKind: String(els.inquiryTestBanner?.className || '').replace('test-banner', '').trim() || '',
      statusColor: els.inquiryTestStatus?.style?.color || '',
      metaChips: [...(els.inquiryTestMeta?.querySelectorAll('.test-meta-chip') || [])].map(
        (chip) => chip.textContent || ''
      ),
      panelMode: inquiryPanelMode,
      mainTab: 'inquiry',
      updatedAt: Date.now(),
      ...extra,
    },
  });
}

async function restoreInquiryTestDraft() {
  const draft = (await storageGet([INQUIRY_TEST_DRAFT_KEY]))[INQUIRY_TEST_DRAFT_KEY];
  if (!draft) return;

  if (els.inquiryTestQuestion && draft.question != null) {
    els.inquiryTestQuestion.value = String(draft.question);
  }
  if (els.inquiryTestResult && draft.result != null) {
    els.inquiryTestResult.value = String(draft.result);
    els.inquiryTestResult.readOnly = !String(draft.result).trim();
  }

  const hasResult = !!String(draft.result || '').trim() || !!String(draft.statusText || '').trim();
  if (hasResult && els.inquiryTestResultBlock) {
    els.inquiryTestResultBlock.hidden = false;
    if (draft.statusText) {
      setInquiryTestFeedback(
        draft.statusKind || (draft.statusColor?.includes('b91c') ? 'error' : draft.statusColor?.includes('9a67') ? 'warn' : 'ok'),
        String(draft.statusText),
        String(draft.statusDetail || ''),
        Array.isArray(draft.metaChips) ? draft.metaChips : []
      );
    }
  }

  applyInquiryTestProductSelection(draft.productName, draft.productNo);
  if (els.inquiryTestProductName && draft.productName) {
    els.inquiryTestProductName.value = String(draft.productName);
  }
}

function applyInquiryTestProductSelection(productName, productNo = '') {
  if (els.inquiryTestProductName && productName) {
    els.inquiryTestProductName.value = String(productName).trim();
  }
  if (!els.inquiryTestProduct || !inquiryTestProducts.length) return;
  const name = String(productName || '').trim().toLowerCase();
  const no = String(productNo || '').replace(/[^\d]/g, '');
  if (!name) return;

  let index = inquiryTestProducts.findIndex(
    (item) => item.name.toLowerCase() === name && (!no || item.productNo === no)
  );
  if (index < 0) {
    index = inquiryTestProducts.findIndex((item) => item.name.toLowerCase() === name);
  }
  if (index >= 0) els.inquiryTestProduct.value = String(index);
}

function onInquiryTestProductChange() {
  const selected = getSelectedInquiryTestProductFromSelect();
  if (selected?.name && els.inquiryTestProductName) {
    els.inquiryTestProductName.value = selected.name;
  }
  scheduleSaveInquiryTestDraft();
}

async function refreshInquiryTestProductOptions() {
  if (!els.inquiryTestProduct) return;

  const map = new Map();
  const addProduct = (name, productNo = '') => {
    const product = String(name || '').trim();
    if (!product) return;
    const key = product.toLowerCase();
    const no = String(productNo || '').replace(/[^\d]/g, '');
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { name: product, productNo: no });
      return;
    }
    if (no && !prev.productNo) prev.productNo = no;
  };

  for (const row of inquiryRows) addProduct(row.product, row.productNo);
  for (const row of parsedRows) addProduct(row.product, row.productNo);

  let savedDraft = null;
  try {
    const data = await storageGet([
      CONFIG.PARSE_CACHE_KEY,
      INQUIRY_PARSE_CACHE_KEY,
      INQUIRY_DRAFT_KEY,
      CONFIG.DRAFT_KEY,
      INQUIRY_REFERENCE_CACHE_KEY,
      INQUIRY_TEST_DRAFT_KEY,
    ]);
    savedDraft = data[INQUIRY_TEST_DRAFT_KEY] || null;
    const reviewCache = data[CONFIG.PARSE_CACHE_KEY];
    const inquiryCache = data[INQUIRY_PARSE_CACHE_KEY];
    const refCache = data[INQUIRY_REFERENCE_CACHE_KEY];

    for (const row of reviewCache?.parsedRows || []) addProduct(row.product || row.productName, row.productNo);
    for (const row of inquiryCache?.inquiryRows || []) addProduct(row.product || row.productName, row.productNo);
    for (const item of data[INQUIRY_DRAFT_KEY]?.items || []) addProduct(item.product || item.productName, item.productNo);
    for (const item of data[CONFIG.DRAFT_KEY]?.items || []) addProduct(item.product || item.productName, item.productNo);
    for (const item of refCache?.catalog || []) addProduct(item.product || item.productName, item.productNo);
  } catch (_) {}

  const typedName = String(els.inquiryTestProductName?.value || '').trim();
  if (typedName) addProduct(typedName, '');
  if (savedDraft?.productName) addProduct(savedDraft.productName, savedDraft.productNo);

  inquiryTestProducts = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  if (!inquiryTestProducts.length) {
    els.inquiryTestProduct.innerHTML =
      '<option value="">직접 입력 또는 아래 목록에서 선택</option>';
    els.inquiryTestProduct.disabled = false;
    if (els.inquiryTestProductHint) {
      els.inquiryTestProductHint.textContent =
        '아직 목록이 비어 있습니다. 상품명을 직접 입력하거나, 문의/리뷰를 먼저 가져오세요.';
    }
    return;
  }

  els.inquiryTestProduct.disabled = false;
  els.inquiryTestProduct.innerHTML =
    '<option value="">직접 입력 또는 아래 목록에서 선택</option>' +
    inquiryTestProducts
      .map(
        (item, index) =>
          `<option value="${index}">${escapeHtml(item.name)}${
            item.productNo ? ` (#${escapeHtml(item.productNo)})` : ''
          }</option>`
      )
      .join('');

  applyInquiryTestProductSelection(
    typedName || savedDraft?.productName,
    savedDraft?.productNo
  );

  if (els.inquiryTestProductHint) {
    els.inquiryTestProductHint.textContent = `등록된 상품 ${inquiryTestProducts.length}개 · 문의/리뷰에서 모은 목록입니다. 직접 입력도 가능합니다.`;
  }
}

function getSelectedInquiryTestProductFromSelect() {
  const index = Number(els.inquiryTestProduct?.value);
  if (!Number.isInteger(index) || index < 0 || index >= inquiryTestProducts.length) {
    return null;
  }
  return inquiryTestProducts[index];
}

function getSelectedInquiryTestProduct() {
  const typed = String(els.inquiryTestProductName?.value || '').trim();
  if (typed) {
    const fromList = inquiryTestProducts.find((item) => item.name.toLowerCase() === typed.toLowerCase());
    return {
      name: typed,
      productNo: fromList?.productNo || '',
    };
  }
  return getSelectedInquiryTestProductFromSelect();
}

async function refreshInquiryTestUsageHint() {
  if (!els.inquiryTestUsageHint) return;
  if (!useAiProxy()) {
    els.inquiryTestUsageHint.textContent = '직접 API 키 모드 · 서버 사용량 차감 없음';
    return;
  }
  try {
    await refreshAccountUsage();
    const session = await loadAuthSession();
    const summary = formatUsageSummary(session?.usage);
    const remaining = getReplyRemaining(session?.usage);
    els.inquiryTestUsageHint.textContent = summary
      ? `${summary}${remaining != null ? ` · 테스트 시 1건 차감` : ''}`
      : '로그인 후 사용량을 확인할 수 있습니다.';
  } catch (_) {
    els.inquiryTestUsageHint.textContent = '사용량을 불러오지 못했습니다.';
  }
}

function setInquiryTestFeedback(kind, title, detail = '', metaChips = []) {
  const block = els.inquiryTestResultBlock;
  const banner = els.inquiryTestBanner;
  const titleEl = els.inquiryTestBannerTitle;
  const detailEl = els.inquiryTestBannerDetail;
  const meta = els.inquiryTestMeta;
  const legacy = els.inquiryTestStatus;

  if (block) block.hidden = false;
  if (banner) {
    banner.hidden = !title;
    banner.className = `test-banner ${kind || 'info'}`;
  }
  if (titleEl) titleEl.textContent = title || '';
  if (detailEl) {
    detailEl.textContent = detail || '';
    detailEl.hidden = !detail;
  }
  if (meta) {
    const chips = (metaChips || []).filter(Boolean);
    meta.hidden = !chips.length;
    meta.innerHTML = chips
      .map(
        (chip, index) =>
          `<span class="test-meta-chip${index === 0 ? ' accent' : ''}">${escapeHtml(String(chip))}</span>`
      )
      .join('');
  }
  if (legacy) {
    legacy.hidden = true;
    legacy.textContent = [title, detail].filter(Boolean).join(' · ');
    legacy.style.color = '';
  }
}

function clearInquiryTestFeedback() {
  if (els.inquiryTestBanner) {
    els.inquiryTestBanner.hidden = true;
    els.inquiryTestBanner.className = 'test-banner info';
  }
  if (els.inquiryTestBannerTitle) els.inquiryTestBannerTitle.textContent = '';
  if (els.inquiryTestBannerDetail) els.inquiryTestBannerDetail.textContent = '';
  if (els.inquiryTestMeta) {
    els.inquiryTestMeta.hidden = true;
    els.inquiryTestMeta.innerHTML = '';
  }
  if (els.inquiryTestStatus) {
    els.inquiryTestStatus.hidden = true;
    els.inquiryTestStatus.textContent = '';
  }
}

async function onInquiryTestGenerate() {
  const question = String(els.inquiryTestQuestion?.value || '').trim();
  const selected = getSelectedInquiryTestProduct();
  if (!selected?.name) {
    setInquiryTestFeedback('error', '상품을 선택해 주세요', '목록에서 고르거나 상품명을 직접 입력해 주세요.');
    if (els.inquiryTestResultBlock) els.inquiryTestResultBlock.hidden = false;
    return;
  }
  if (!question) {
    setInquiryTestFeedback('error', '테스트 문의를 입력해 주세요');
    if (els.inquiryTestResultBlock) els.inquiryTestResultBlock.hidden = false;
    return;
  }

  const settingsData = await storageGet(CONFIG.SETTINGS_KEY);
  const settings = settingsData[CONFIG.SETTINGS_KEY] || {};
  const apiKey = settings.apiKey || '';
  if (!(await hasAiCredentialsAsync(apiKey))) {
    setInquiryTestFeedback('error', 'AI 연결이 필요해요', '[계정]에서 로그인해 주세요.');
    return;
  }

  const systemPrompt = String(settings.inquirySystemPrompt || '').trim();
  if (!systemPrompt || (typeof isLegacyBuiltinPrompt === 'function' && isLegacyBuiltinPrompt(systemPrompt))) {
    promptMissingStyle('inquiry');
    return;
  }

  if (els.inquiryTestBtn) els.inquiryTestBtn.disabled = true;
  if (els.inquiryTestResult) els.inquiryTestResult.value = '';
  if (els.inquiryTestResultBlock) els.inquiryTestResultBlock.hidden = false;
  setInquiryTestFeedback('info', '답글 만드는 중…', '성공하면 답글 1건이 차감됩니다.');

  chrome.runtime.sendMessage(
    {
      type: 'TEST_GENERATE_INQUIRY',
      payload: {
        apiKey,
        systemPrompt,
        model: CONFIG.GEMINI_MODEL,
        product: selected.name,
        productNo: selected.productNo || '',
        content: question,
      },
    },
    async (response) => {
      if (els.inquiryTestBtn) els.inquiryTestBtn.disabled = false;
      if (chrome.runtime.lastError || !response?.ok) {
        setInquiryTestFeedback(
          'error',
          '테스트 실패',
          response?.error || chrome.runtime.lastError?.message || '다시 시도해 주세요.'
        );
        await refreshInquiryTestUsageHint();
        await saveInquiryTestDraft();
        return;
      }

      if (els.inquiryTestResult) {
        els.inquiryTestResult.value = response.text || '';
        els.inquiryTestResult.readOnly = false;
      }

      const usageText = formatUsageSummary(response.usage);
      const refCount = Number(response.referenceCount) || 0;
      const meta = [
        refCount ? `참고 ${refCount}건` : '참고 없음',
        usageText || '',
      ].filter(Boolean);

      if (response.needsManual || response.deferred) {
        setInquiryTestFeedback(
          'error',
          '직접 작성으로 넘김',
          response.reason ||
            '참고 답변이 없어 테스트할 수 없습니다. 기존 문의 답변을 먼저 불러와 주세요.',
          meta
        );
      } else if (response.needsConfirm) {
        const missing = (response.evidence?.missingFields || []).join(', ');
        const judgment = response.judgment || response.evidence?.judgment || '';
        setInquiryTestFeedback(
          'warn',
          judgment === 'REALTIME_REQUIRED' ? '실시간 조회 필요' : '확인 필요',
          [
            judgment ? `판정: ${judgment}` : '',
            response.reason || response.evidence?.confirmReason || '초안을 검토한 뒤 사용하세요.',
            missing ? `부족한 정보: ${missing}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          meta
        );
        showInquiryConfirmEvidence(response);
      } else {
        setInquiryTestFeedback(
          'ok',
          '테스트 완료',
          [
            response.judgment ? `판정: ${response.judgment}` : '',
            '1건 차감됨 · 미리보기 초안입니다.',
          ]
            .filter(Boolean)
            .join(' · '),
          meta
        );
        if (typeof showUxToast === 'function') {
          showUxToast({
            title: '테스트 답글이 완성됐어요',
            body: '아래 초안을 확인하세요. 실제 문의는 작업 화면에서 이 지침으로 만들 수 있어요.',
            actionLabel: '문의 답글 만들러 가기',
            onAction: () => {
              setInquiryPanelMode('work');
              setInquiryPanelStep(canEnterInquiryCompose() ? 'compose' : 'fetch');
              openInquiryWorkPage();
            },
            ms: 8000,
          });
        }
      }

      if (window.KnowledgeManage?.showUsedKnowledge) {
        window.KnowledgeManage.showUsedKnowledge(
          response.usedKnowledge || response.evidence?.usedKnowledge || [],
          response.judgment || response.evidence?.judgment || ''
        );
      }
      if (!response.needsConfirm) hideInquiryConfirmEvidence();
      await refreshInquiryTestUsageHint();
      await saveInquiryTestDraft();
    }
  );
}

function showInquiryConfirmEvidence(response) {
  const card = document.getElementById('inquiryConfirmEvidence');
  if (!card) return;
  card.hidden = false;
  const q = document.getElementById('inquiryConfirmQuestion');
  const m = document.getElementById('inquiryConfirmMissing');
  const r = document.getElementById('inquiryConfirmReason');
  if (q) {
    q.textContent = `고객 질문: ${(
      response.confirmation?.question ||
      els.inquiryTestQuestion?.value ||
      ''
    ).slice(0, 200)}`;
  }
  if (m) {
    m.textContent = `부족한 상품정보: ${(response.evidence?.missingFields || []).join(', ') || '(없음)'}`;
  }
  if (r) {
    r.textContent = `확인되지 않은 이유: ${
      response.reason || response.evidence?.confirmReason || response.confirmation?.reason || ''
    }`;
  }
  const idEl = document.getElementById('inquiryConfirmId');
  const noEl = document.getElementById('inquiryConfirmProductNo');
  if (idEl) idEl.value = String(response.confirmation?.id || '');
  if (noEl) noEl.value = String(response.confirmation?.productNo || '');
}

function hideInquiryConfirmEvidence() {
  const card = document.getElementById('inquiryConfirmEvidence');
  if (card) card.hidden = true;
}

function hideInquiryUsedKnowledge() {
  if (window.KnowledgeManage?.hideUsedKnowledge) window.KnowledgeManage.hideUsedKnowledge();
}

/** 지식 폼·지식 관리 화면이 공유하는 store_id (커머스 자동수집과 무관) */
function knowledgeUiStoreId() {
  return String(
    document.getElementById('commerceStoreId')?.value ||
      document.getElementById('knowledgeStoreId')?.value ||
      ''
  ).trim();
}

function knowledgeUiStoreScope() {
  const storeId = knowledgeUiStoreId();
  return storeId ? { storeId } : {};
}

function knowledgeUiStoreQuery() {
  const storeId = knowledgeUiStoreId();
  return storeId ? `?storeId=${encodeURIComponent(storeId)}` : '';
}

/** 공개 보도·자사몰 기준 예시 (효능 단정 문구 제외). 상품번호는 스토어 실번호로 교체 가능 */
function fillAmilyExampleKnowledgeForm() {
  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.value = value;
  };
  // 과거에 판매자센터 문의에 보이던 채널 상품번호 (다르면 폼에서 수정)
  set('kbProductNo', '9373097375');
  set('kbProductName', '아밀리 락토프리 프로바이오틱스');
  set(
    'kbDetail',
    '반려동물(강아지·고양이) 전용 락토프리 프로바이오틱스. Lactobacillus crispatus KT-11 유산균과 프리바이오틱스·브로멜라인 소화효소를 포함한 제품으로 안내됩니다. (출처: 아밀리 출시 보도·자사몰 상품 안내)'
  );
  set(
    'kbSpecs',
    '균주: Lactobacillus crispatus KT-11. 유당·포도당·솔비톨·자일리톨 및 인공감미료·인공색소·글루텐 등 배제 안내(출시 보도 기준).'
  );
  set(
    'kbUsage',
    '하루 1회, 사료나 간식에 직접 뿌리거나 물에 녹여 급여. 기호에 따라 단독 급여 가능.'
  );
  set('kbOptions', '단품 / 2개 묶음 등 구성으로 판매(스토어 옵션 기준).');
  set(
    'kbCautions',
    '반려동물 전용. 사람 섭취 금지. 이상 증상이 있으면 급여를 중단하고 수의사와 상담하세요.'
  );
  set('kbExtra', '공식몰 배송비 안내: 3,000원 (5만원 이상 구매 시 무료) — 스토어 설정과 다를 수 있음.');
  set('policyShipping', '기본 배송비 3,000원, 50,000원 이상 구매 시 무료배송(자사몰 기준·스토어 설정 확인).');
  set('policyExchange', '단순 변심 교환·반품은 수령 후 7일 이내, 상품 미개봉·재판매 가능 상태일 때 가능(스토어 정책에 따름).');
  set('policyRefund', '환불은 결제 수단에 따라 영업일 기준 처리됩니다. 주문별 진행 상황은 판매자센터에서 확인합니다.');
  set('policyCs', '평일 고객센터 응대(스토어 공지 시간 기준). 주문·송장·재고는 실시간 확인 후 안내.');
}

async function seedAmilyExampleKnowledge() {
  const status = document.getElementById('kbStatus');
  const btn = document.getElementById('kbSeedAmilyBtn');
  if (btn?.disabled) return;
  try {
    if (btn) btn.disabled = true;
    fillAmilyExampleKnowledgeForm();
    if (status) status.textContent = '예시 내용 채움 → 저장 중…';
    await saveProductKnowledgeFromForm();
    await saveStorePoliciesFromForm();
    if (status) status.textContent = '아밀리 예시 상품·정책을 저장했습니다. 아래 목록을 새로고침하세요.';
    if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function saveProductKnowledgeFromForm() {
  const status = document.getElementById('kbStatus');
  const btn = document.getElementById('kbSaveBtn');
  if (btn?.disabled) return;
  try {
    if (typeof fetchAuthApi !== 'function') throw new Error('로그인이 필요합니다.');
    const productNo = String(document.getElementById('kbProductNo')?.value || '').trim();
    if (!productNo) throw new Error('상품번호를 입력하세요.');
    if (btn) btn.disabled = true;
    if (status) status.textContent = '저장 중…';
    const data = await fetchAuthApi('/api/product-knowledge', {
      method: 'POST',
      body: {
        ...knowledgeUiStoreScope(),
        productNo,
        productName: document.getElementById('kbProductName')?.value || '',
        detailDescription: document.getElementById('kbDetail')?.value || '',
        specs: document.getElementById('kbSpecs')?.value || '',
        usage: document.getElementById('kbUsage')?.value || '',
        optionsCompat: document.getElementById('kbOptions')?.value || '',
        cautions: document.getElementById('kbCautions')?.value || '',
        extra: document.getElementById('kbExtra')?.value || '',
        source: 'manual',
        trustStatus: 'approved',
      },
    });
    if (status) {
      status.textContent = `저장됨 · ${data.item?.productNo || productNo}${
        knowledgeUiStoreId() ? ` · store ${knowledgeUiStoreId()}` : ''
      }`;
    }
    if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
    throw err;
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function loadProductKnowledgeToForm() {
  const status = document.getElementById('kbStatus');
  try {
    const productNo = String(document.getElementById('kbProductNo')?.value || '').trim();
    if (!productNo) throw new Error('상품번호를 입력하세요.');
    const data = await fetchAuthApi(
      `/api/product-knowledge/${encodeURIComponent(productNo)}${knowledgeUiStoreQuery()}`
    );
    const item = data.item;
    if (document.getElementById('kbProductName')) document.getElementById('kbProductName').value = item.productName || '';
    if (document.getElementById('kbDetail')) document.getElementById('kbDetail').value = item.detailDescription || '';
    if (document.getElementById('kbSpecs')) document.getElementById('kbSpecs').value = item.specs || '';
    if (document.getElementById('kbUsage')) document.getElementById('kbUsage').value = item.usage || '';
    if (document.getElementById('kbOptions')) document.getElementById('kbOptions').value = item.optionsCompat || '';
    if (document.getElementById('kbCautions')) document.getElementById('kbCautions').value = item.cautions || '';
    if (document.getElementById('kbExtra')) document.getElementById('kbExtra').value = item.extra || '';
    if (status) {
      status.textContent = `불러옴 · 출처 ${item.source || 'manual'} · 상태 ${item.trustStatus || '-'} · 확인 ${item.verifiedAt || '-'}`;
    }
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
  }
}

async function deleteProductKnowledgeFromForm() {
  const status = document.getElementById('kbStatus');
  try {
    const productNo = String(document.getElementById('kbProductNo')?.value || '').trim();
    if (!productNo) throw new Error('상품번호를 입력하세요.');
    if (!window.confirm(`상품 #${productNo} 지식을 삭제할까요?`)) return;
    const data = await fetchAuthApi(
      `/api/product-knowledge/${encodeURIComponent(productNo)}${knowledgeUiStoreQuery()}`,
      {
        method: 'DELETE',
        body: knowledgeUiStoreScope(),
      }
    );
    if (!data?.deleted) throw new Error('삭제할 상품정보가 없습니다.');
    ['kbProductName', 'kbDetail', 'kbSpecs', 'kbUsage', 'kbOptions', 'kbCautions', 'kbExtra'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (status) status.textContent = `삭제됨 · ${productNo}`;
    if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
  }
}

async function saveStorePoliciesFromForm() {
  const status = document.getElementById('kbStatus');
  const btn = document.getElementById('policySaveBtn');
  if (btn?.disabled) return;
  try {
    if (btn) btn.disabled = true;
    if (status) status.textContent = '정책 저장 중…';
    await fetchAuthApi('/api/store-policies', {
      method: 'PUT',
      body: {
        ...knowledgeUiStoreScope(),
        shipping: document.getElementById('policyShipping')?.value || '',
        exchangeReturn: document.getElementById('policyExchange')?.value || '',
        refund: document.getElementById('policyRefund')?.value || '',
        customerService: document.getElementById('policyCs')?.value || '',
        source: 'manual',
        trustStatus: 'approved',
      },
    });
    if (status) {
      status.textContent = `스토어 정책을 저장했습니다.${
        knowledgeUiStoreId() ? ` · store ${knowledgeUiStoreId()}` : ''
      }`;
    }
    if (window.KnowledgeManage?.refresh) void window.KnowledgeManage.refresh();
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function approveInquiryFactToKb() {
  const status = document.getElementById('inquiryApproveFactStatus');
  try {
    const id = String(document.getElementById('inquiryConfirmId')?.value || '').trim();
    const productNo = String(document.getElementById('inquiryConfirmProductNo')?.value || '').trim();
    const value = String(document.getElementById('inquiryConfirmFactInput')?.value || '').trim();
    if (!id || !productNo || !value) throw new Error('상품번호·확인 사실을 입력하세요.');
    await fetchAuthApi(`/api/inquiry-confirmations/${encodeURIComponent(id)}/approve-fact`, {
      method: 'POST',
      body: {
        productNo,
        field: 'extra',
        value,
        productName: document.getElementById('kbProductName')?.value || '',
      },
    });
    if (status) status.textContent = 'Knowledge Base에 저장했습니다.';
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
  }
}

function refreshReviewWorkStatus() {
  if (reviewPanelStep === 'compose') {
    setStatus('답글 만들기를 시작하세요. 말투는 「말투 설정」에서 바꿀 수 있습니다.');
    return;
  }
  if (parsedRows.length > 0) {
    setStatus('가져오기 완료. 「다음」으로 답글 만들기로 이동하세요.');
    return;
  }
  setStatus('리뷰를 가져온 다음 「다음」으로 이동하세요.');
}

function refreshInquiryWorkStatus() {
  if (inquiryPanelStep === 'compose') {
    setInquiryStatus('답글 만들기를 시작하세요. 말투는 「말투 설정」에서 바꿀 수 있습니다.');
    return;
  }
  if (inquiryRows.length > 0) {
    setInquiryStatus('가져오기 완료. 「다음」으로 답글 만들기로 이동하세요.');
    return;
  }
  setInquiryStatus('문의를 가져온 다음 「다음」으로 이동하세요.');
}

function setReviewPanelStep(step) {
  if (step === 'compose' && !parsedRows.length) return;
  reviewPanelStep = step;
  els.reviewStepFetch?.classList.toggle('active', step === 'fetch');
  els.reviewStepCompose?.classList.toggle('active', step === 'compose');
  updateReviewFlowBar();
  if (reviewPanelMode === 'work') refreshReviewWorkStatus();
}

function setInquiryPanelStep(step) {
  if (step === 'compose' && !canEnterInquiryCompose()) return;
  inquiryPanelStep = step;
  els.inquiryStepFetch?.classList.toggle('active', step === 'fetch');
  els.inquiryStepCompose?.classList.toggle('active', step === 'compose');
  updateInquiryFlowBar();
  if (inquiryPanelMode === 'work') refreshInquiryWorkStatus();
}

function updateReviewFlowBar() {
  const hasData = parsedRows.length > 0;
  els.reviewFlow1?.classList.toggle('active', reviewPanelStep === 'fetch');
  els.reviewFlow1?.classList.toggle('done', hasData && reviewPanelStep === 'compose');
  els.reviewFlow2?.classList.toggle('active', reviewPanelStep === 'compose');
  if (els.reviewFlow2) els.reviewFlow2.disabled = !hasData;
  if (els.reviewGoComposeBtn) els.reviewGoComposeBtn.hidden = !(hasData && reviewPanelStep === 'fetch');
}

function updateInquiryFlowBar() {
  const hasData = canEnterInquiryCompose();
  els.inquiryFlow1?.classList.toggle('active', inquiryPanelStep === 'fetch');
  els.inquiryFlow1?.classList.toggle('done', hasData && inquiryPanelStep === 'compose');
  els.inquiryFlow2?.classList.toggle('active', inquiryPanelStep === 'compose');
  if (els.inquiryFlow2) els.inquiryFlow2.disabled = !canEnterInquiryCompose();
  if (els.inquiryGoComposeBtn) {
    els.inquiryGoComposeBtn.hidden = !(inquiryRows.length > 0 && inquiryPanelStep === 'fetch');
  }
}

function initTabs() {
  els.tabs.forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
}

function switchTab(name) {
  const panels = {
    work: els.panelWork,
    inquiry: els.panelInquiry,
    settings: els.panelSettings,
  };

  els.tabs.forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('active', active);
  });

  Object.entries(panels).forEach(([key, panel]) => {
    panel?.classList.toggle('active', key === name);
  });

  if (name === 'settings') {
    void syncAccountUi();
  }
  if (inquiryPanelMode === 'test') flushInquiryTestDraft();
}

function openStylePickPage() {
  openOrFocusExtensionTab('style-pick.html');
}

function isStyleConfigured(settings, channel) {
  const snapshot = getConfiguredStyleSnapshot(settings || {}, channel === 'inquiry' ? 'inquiry' : 'review');
  return !!snapshot.configured;
}

function focusStyleSetup(channel) {
  const isInquiry = channel === 'inquiry';
  if (isInquiry) {
    switchTab('inquiry');
    setInquiryPanelMode('style');
    inquiryStyle?.selectStyleMode?.('pick', false);
  } else {
    switchTab('work');
    setReviewPanelMode('style');
    reviewStyle?.selectStyleMode?.('pick', false);
  }
  const btn = isInquiry ? els.openInquiryStylePickBtn : els.openStylePickBtn;
  const tab = isInquiry ? els.inquiryModeStyle : els.reviewModeStyle;
  requestAnimationFrame(() => {
    tab?.classList.add('style-hero-pulse');
    btn?.classList.add('style-hero-pulse');
    btn?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    btn?.focus();
    setTimeout(() => {
      btn?.classList.remove('style-hero-pulse');
      tab?.classList.remove('style-hero-pulse');
    }, 3600);
  });
}

function promptMissingStyle(channel) {
  const isInquiry = channel === 'inquiry';
  focusStyleSetup(channel);
  if (typeof showUxToast === 'function') {
    showUxToast({
      title: '먼저 말투를 만들어 주세요',
      body: isInquiry
        ? '문의 답글을 만들려면 응대 지침이 필요해요. 이 버튼을 누르면 기존 답변을 고를 수 있어요.'
        : '예전 답글이 부족해 말투를 자동으로 만들지 못했어요. 이 버튼으로 답글을 고르거나, 「말투 설정」에서 답글을 붙여넣어 만들 수 있어요.',
      actionLabel: isInquiry ? '기존 답변으로 만들기' : '기존 답글로 만들기',
      onAction: () => (isInquiry ? openInquiryStylePickPage() : openStylePickPage()),
      ms: 12000,
    });
  }
}

/* ---------- 자동 말투: 첫 가져오기 때 예전 답글(문의는 문의+답변)로 말투·응대 지침을 만든다 ---------- */
const AUTO_TONE_STATE_KEY = 'smartstoreAutoToneV1'; // 리뷰 (예전 이름 유지)
const AUTO_TONE_RETRY_MS = 10 * 60 * 1000; // 일시 오류 뒤 다시 시도까지
const AUTO_TONE_FEW_RETRY_MS = 7 * 24 * 60 * 60 * 1000; // 예전 답글이 부족했을 때
const AUTO_TONE_DAYS = 730; // 답글이 드문 스토어도 있어 최대 2년까지 찾는다

/** 채널별 설정: 리뷰는 말투, 상품문의는 응대 지침 */
const AUTO_TONE_CHANNELS = {
  review: {
    stateKey: AUTO_TONE_STATE_KEY,
    job: 'AUTO_TONE_FROM_SELLER_JOB',
    flowKey: 'sampleFlow',
    busyClass: 'auto-tone-busy',
    progressId: 'autoToneProgress',
    noun: '말투',
    nounObj: '말투를',
    itemNoun: '답글',
    sourceNoun: '예전에 단 답글',
    tab: 'work',
    btn: () => els.selectBtn,
    banner: () => els.reviewActiveStyleBanner,
    status: (msg) => setStatus(msg),
    setMode: (mode) => setReviewPanelMode(mode),
    hasRows: () => parsedRows.length > 0,
    draftKey: () => CONFIG.DRAFT_KEY,
    restoreButton: (draft) => updateWorkButton(draft),
    style: () => reviewStyle,
  },
  inquiry: {
    stateKey: 'smartstoreAutoInquiryToneV1',
    job: 'AUTO_INQUIRY_TONE_FROM_SELLER_JOB',
    flowKey: 'inquirySampleFlow',
    busyClass: 'auto-tone-busy-inquiry',
    progressId: 'autoToneProgressInquiry',
    noun: '응대 지침',
    nounObj: '응대 지침을',
    itemNoun: '답변',
    sourceNoun: '예전 문의 답변',
    tab: 'inquiry',
    btn: () => els.inquirySelectBtn,
    banner: () => els.inquiryActiveStyleBanner,
    status: (msg) => setInquiryStatus(msg),
    setMode: (mode) => setInquiryPanelMode(mode),
    hasRows: () => canEnterInquiryCompose(),
    draftKey: () => INQUIRY_DRAFT_KEY,
    restoreButton: (draft) => updateInquiryWorkButton(draft),
    style: () => inquiryStyle,
  },
};

const autoToneRuns = { review: null, inquiry: null };
const autoToneProgresses = { review: null, inquiry: null };
const autoToneStartedAt = { review: 0, inquiry: 0 };

function isFewSamplesError(msg) {
  return /말투에 쓸 예전 답|2개 미만|2건 미만|답글 등록 리뷰가 없|본문을 읽지 못/.test(String(msg || ''));
}

function sendRuntimeJob(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!response?.ok) {
        reject(new Error(response?.error || '요청 실패'));
        return;
      }
      resolve(response);
    });
  });
}

/**
 * 말투(문의는 응대 지침)가 없고 로그인돼 있으면 한 번 자동으로 만든다.
 * 이미 만드는 중이면 그 작업을 돌려주고, 할 필요가 없으면 false.
 */
async function maybeAutoTone(channel = 'review') {
  const ch = AUTO_TONE_CHANNELS[channel] ? channel : 'review';
  const cfg = AUTO_TONE_CHANNELS[ch];
  if (autoToneRuns[ch]) return autoToneRuns[ch];
  const data = await storageGet([CONFIG.SETTINGS_KEY, cfg.stateKey]);
  const settings = data[CONFIG.SETTINGS_KEY] || {};
  if (isStyleConfigured(settings, ch)) return false;
  const session = typeof loadAuthSession === 'function' ? await loadAuthSession().catch(() => null) : null;
  if (!session?.token) return false;
  const last = data[cfg.stateKey] || {};
  const waitMs = last.reason === 'few' ? AUTO_TONE_FEW_RETRY_MS : AUTO_TONE_RETRY_MS;
  // 찾는 기간이 바뀌었으면(예: 180일 → 2년) 예전 실패 기록과 상관없이 다시 시도
  const sameRange = Number(last.days || 180) === AUTO_TONE_DAYS;
  if (last.at && !last.ok && sameRange && Date.now() - last.at < waitMs) return false;

  autoToneRuns[ch] = (async () => {
    cfg.status(`${cfg.sourceNoun}으로 ${ch === 'review' ? '내 말투를' : '응대 지침을'} 만드는 중이에요… (30초~1분쯤 걸려요)`);
    paintAutoToneBusy(ch);
    try {
      const res = await sendRuntimeJob({
        type: cfg.job,
        payload: { days: AUTO_TONE_DAYS, apiKey: settings.apiKey || '', model: CONFIG.GEMINI_MODEL },
      });
      const count = Number(res.sampleCount) || 0;
      // 마지막 단계(저장)까지 체크되는 모습을 잠깐 보여 준 뒤 마무리
      setAutoTonePhase(3, count, ch);
      await new Promise((resolve) => setTimeout(resolve, 900));
      await storageSet({ [cfg.stateKey]: { at: Date.now(), ok: true, count, days: AUTO_TONE_DAYS } });
      cfg.status(
        ch === 'review'
          ? `최근 답글 ${count}개로 내 말투를 만들었어요. 「말투 설정」에서 보고 바꿀 수 있어요.`
          : `최근 문의 답변 ${count}개로 응대 지침을 만들었어요. 「말투 설정」에서 보고 바꿀 수 있어요.`
      );
      if (typeof trackAnalyticsEvent === 'function') {
        trackAnalyticsEvent('auto_tone_success', { channel: ch, count, free: !!res.autoFree });
      }
      if (typeof showUxToast === 'function') {
        showUxToast({
          title: ch === 'review' ? '내 말투를 만들었어요' : '응대 지침을 만들었어요',
          body:
            ch === 'review'
              ? `예전에 단 답글 ${count}개를 보고 배운 말투로 답글을 만들어요.`
              : `예전 문의 답변 ${count}개를 보고 배운 방식으로 답변을 만들어요. 배송비·사양 같은 정보는 「상품·정책 정보」에 적어 두면 더 정확해요.`,
          actionLabel: ch === 'review' ? '말투 보기' : '지침 보기',
          onAction: () => {
            switchTab(cfg.tab);
            cfg.setMode('style');
          },
          ms: 9000,
        });
      }
      return true;
    } catch (err) {
      const msg = err?.message || String(err);
      const few = isFewSamplesError(msg);
      await storageSet({
        [cfg.stateKey]: { at: Date.now(), ok: false, reason: few ? 'few' : 'error', days: AUTO_TONE_DAYS },
      });
      cfg.status(
        few
          ? msg.split(/\r?\n/)[0] + ' 「말투 설정」에서 직접 만들 수 있어요.'
          : `${cfg.nounObj} 자동으로 만들지 못했어요. 「말투 설정」에서 직접 만들 수 있어요. (${msg})`
      );
      if (typeof trackAnalyticsEvent === 'function') {
        trackAnalyticsEvent('auto_tone_fail', { channel: ch, reason: few ? 'few' : 'error', error: msg.slice(0, 120) });
      }
      return false;
    }
  })().finally(() => {
    autoToneRuns[ch] = null;
    clearAutoToneBusy(ch);
  });
  return autoToneRuns[ch];
}

/** phase: 1 찾기 · 2 분석 · 3 저장(완료). count 는 찾은 답글 수 */
function setAutoTonePhase(phase, count = 0, channel = 'review') {
  const progress = autoToneProgresses[channel];
  if (!progress) return;
  if (phase === 3) progress.finish(channel === 'review' ? '다 됐어요! 내 말투를 저장했어요' : '다 됐어요! 응대 지침을 저장했어요');
  else progress.setPhase(phase, count);
}

/** 백그라운드가 저장하는 sampleFlow 로 지금 단계를 알아낸다 */
function syncAutoTonePhaseFromSettings(settings) {
  for (const ch of Object.keys(AUTO_TONE_CHANNELS)) {
    if (!autoToneRuns[ch]) continue;
    const flow = settings?.[AUTO_TONE_CHANNELS[ch].flowKey] || {};
    if (flow.analyzing) setAutoTonePhase(2, Number(flow.loadedCount) || 0, ch);
    else if (flow.fetching) setAutoTonePhase(1, 0, ch);
    else if (Number(flow.loadedCount) > 0 && Number(flow.loadedAt) >= autoToneStartedAt[ch]) {
      setAutoTonePhase(2, Number(flow.loadedCount), ch);
    }
  }
}

/** 자동으로 만드는 동안: 시작 버튼을 막고 말투 카드에 진행 표시를 보여 준다 */
function paintAutoToneBusy(channel = 'review') {
  const cfg = AUTO_TONE_CHANNELS[channel];
  document.body.classList.add(cfg.busyClass);
  const btn = cfg.btn();
  if (btn) {
    btn.disabled = true;
    btn.textContent = channel === 'review' ? '내 말투 만드는 중…' : '응대 지침 만드는 중…';
  }
  const banner = cfg.banner();
  const sub = banner?.querySelector('.active-style-sub');
  if (sub) {
    sub.hidden = false;
    sub.textContent = `${channel === 'review' ? '예전 답글' : '예전 문의 답변'}으로 만드는 중… 30초~1분`;
  }
  if (!autoToneProgresses[channel] && banner && typeof createAutoToneProgress === 'function') {
    autoToneStartedAt[channel] = Date.now();
    autoToneProgresses[channel] = createAutoToneProgress(banner, {
      id: cfg.progressId,
      itemNoun: channel === 'review' ? '답글' : '답변',
      analyzeLabel: channel === 'review' ? '말투 분석' : '지침 분석',
      tips:
        channel === 'review'
          ? undefined
          : [
              '최근 문의부터 거슬러 올라가며 예전 답변을 찾고 있어요',
              '질문마다 어떻게 답했는지 응대 방식을 살펴보고 있어요',
              '인사, 사과, 안내 문장의 습관도 같이 배워요',
              '끝나면 바로 이 방식으로 문의 답변을 만들 수 있어요',
            ],
    });
  }
}

function clearAutoToneBusy(channel = 'review') {
  const cfg = AUTO_TONE_CHANNELS[channel];
  autoToneProgresses[channel]?.destroy();
  autoToneProgresses[channel] = null;
  document.body.classList.remove(cfg.busyClass);
  const btn = cfg.btn();
  if (btn) btn.disabled = !cfg.hasRows();
  chrome.storage.local.get([cfg.draftKey(), CONFIG.SETTINGS_KEY], (r) => {
    cfg.restoreButton(r[cfg.draftKey()]);
    cfg.style()?.syncFromSettings?.(r[CONFIG.SETTINGS_KEY] || {});
  });
}

/* ---------- 말투 지우고 다시 만들기 (말투 설정 화면 맨 아래) ---------- */
function updateStyleResetRows(settings) {
  document.querySelectorAll('[data-style-reset]').forEach((row) => {
    row.hidden = !isStyleConfigured(settings || {}, row.dataset.styleReset);
  });
}

async function onResetStyle(channel) {
  const isInquiry = channel === 'inquiry';
  const name = isInquiry ? '상품문의 응대 지침' : '리뷰 말투';
  const nameObj = isInquiry ? name + '을' : name + '를'; // 받침에 맞는 조사
  const ok = window.confirm(
    [
      `${nameObj} 지우고 처음부터 다시 만들까요?`,
      '',
      '지워지는 항목',
      `· 지금 쓰는 ${name}(직접 고친 지침 포함)`,
      '',
      '그대로 남는 항목',
      '· 가져온 리뷰·문의, 만든 답글',
      '· 로그인·구독',
      '',
      isInquiry
        ? '지운 뒤 문의를 가져오면 예전 문의 답변으로 응대 지침을 다시 자동으로 만들어요.'
        : '지운 뒤 리뷰를 가져오면 예전 답글로 말투를 다시 자동으로 만들어요.',
    ].join('\n')
  );
  if (!ok) return;

  const data = await storageGet([CONFIG.SETTINGS_KEY]);
  const settings = data[CONFIG.SETTINGS_KEY] || {};
  const flowKey = isInquiry ? 'inquirySampleFlow' : 'sampleFlow';
  const toneProfileKey = isInquiry ? 'inquiryToneProfile' : 'toneProfile';
  const patch = clearLearnedStyleSettingsPatch(settings, isInquiry ? 'inquiry' : 'review');
  patch[toneProfileKey] = null;
  patch[flowKey] = {
    ...(patch[flowKey] || {}),
    source: '',
    sourceLabel: '',
    loadedAt: null,
    loadedCount: 0,
    fetching: false,
    analyzing: false,
    lastError: '',
    lastErrorAt: null,
  };
  await storageSet({ [CONFIG.SETTINGS_KEY]: patch });
  // 자동 말투 기록도 지워서, 다음 가져오기 때 다시 자동으로 만든다
  await storageRemove(AUTO_TONE_CHANNELS[isInquiry ? 'inquiry' : 'review'].stateKey);

  const done = `${nameObj} 지웠어요.`;
  if (isInquiry) setInquiryStatus(`${done} 문의를 가져오면 예전 답변으로 다시 자동으로 만들어요.`);
  else setStatus(`${done} 리뷰를 가져오면 예전 답글로 다시 자동으로 만들어요.`);
  if (typeof showUxToast === 'function') {
    showUxToast({
      title: `${nameObj} 지웠어요`,
      body: isInquiry
        ? '지금 바로 예전 문의 답변으로 다시 만들 수 있어요. 판매자센터 상품문의 화면이 열려 있어야 해요.'
        : '지금 바로 예전 답글로 다시 만들 수 있어요. 판매자센터 리뷰 관리 화면이 열려 있어야 해요.',
      actionLabel: '지금 다시 만들기',
      onAction: () => {
        const ch = isInquiry ? 'inquiry' : 'review';
        switchTab(AUTO_TONE_CHANNELS[ch].tab);
        AUTO_TONE_CHANNELS[ch].setMode('work');
        void maybeAutoTone(ch).catch(() => {});
      },
      ms: 10000,
    });
  }
}

async function ensureStyleOrFocus(channel) {
  const data = await storageGet(CONFIG.SETTINGS_KEY);
  const settings = data[CONFIG.SETTINGS_KEY] || {};
  if (isStyleConfigured(settings, channel)) return true;
  promptMissingStyle(channel);
  return false;
}

function goWorkAfterStyle(channel) {
  const isInquiry = channel === 'inquiry';
  if (isInquiry) {
    switchTab('inquiry');
    setInquiryPanelMode('work');
    setInquiryPanelStep(canEnterInquiryCompose() ? 'compose' : 'fetch');
    openInquiryWorkPage();
  } else {
    switchTab('work');
    setReviewPanelMode('work');
    setReviewPanelStep(parsedRows.length ? 'compose' : 'fetch');
    openWorkPage();
  }
  if (typeof showUxToast === 'function') {
    showUxToast({
      title: '이 지침으로 답글을 만들 수 있어요',
      body: isInquiry
        ? '작업 화면에서 문의를 고르고 초안을 만드세요.'
        : '작업 화면에서 리뷰를 고르고 초안을 만드세요.',
      ms: 7000,
    });
  }
}

async function consumeUxFlags() {
  const data = await storageGet(['uxFocusStyle', 'uxAfterStyle']);
  const focus = data.uxFocusStyle;
  const after = data.uxAfterStyle;
  const now = Date.now();
  const fresh = (flag) => flag?.at && now - Number(flag.at) < 120000;
  if (fresh(focus)) {
    await storageRemove(['uxFocusStyle']);
    promptMissingStyle(focus.channel === 'inquiry' ? 'inquiry' : 'review');
    return;
  }
  if (fresh(after)) {
    await storageRemove(['uxAfterStyle']);
    goWorkAfterStyle(after.channel === 'inquiry' ? 'inquiry' : 'review');
  }
}

function openInquiryStylePickPage() {
  openOrFocusExtensionTab('inquiry-style-pick.html');
}

function openInquiryWorkPage() {
  chrome.storage.local.get([INQUIRY_DRAFT_KEY], (result) => {
    const hasDraft = (result[INQUIRY_DRAFT_KEY]?.items?.length || 0) > 0;
    const hash = hasDraft ? '#review' : '';
    openOrFocusExtensionTab('inquiry-select.html', hash);
  });
}

function openWorkPage() {
  chrome.storage.local.get([CONFIG.DRAFT_KEY], (result) => {
    const hasDraft = (result[CONFIG.DRAFT_KEY]?.items?.length || 0) > 0;
    const hash = hasDraft ? '#review' : '';
    openOrFocusExtensionTab('select.html', hash);
  });
}

function updateWorkButton(draft) {
  const count = draft?.items?.length || 0;
  if (parsedRows.length) {
    els.selectBtn.textContent = count
      ? `이어서 답글 만들기 (확인 ${count}건) →`
      : `답글 만들기 시작 (${parsedRows.length}건) →`;
  } else {
    els.selectBtn.textContent = count
      ? `이어서 답글 만들기 (확인 ${count}건) →`
      : '답글 만들기 시작 →';
  }
  updateReviewFlowBar();
}


function restoreParseCache(cache) {
  if (!cache?.parsedRows?.length) {
    updateFileSummary();
    return;
  }

  parsedRows = cache.parsedRows;
  columnMap = cache.columnMap || {};
  parseMeta = {
    headers: cache.headers || [],
    skippedReplied: cache.skippedReplied || 0,
    fileName: cache.fileName || '',
  };
  selectedIds = new Set(cache.selectedIds || []);

  updateFileSummary();
  if (cache.statusMessage) {
    setStatus(cache.statusMessage);
  }
  setReviewPanelStep('compose');
  if (inquiryPanelMode === 'test') refreshInquiryTestProductOptions();
}

function updateFileSummary() {
  if (!parsedRows.length) {
    els.fileSummary.classList.remove('visible');
    els.selectBtn.disabled = true;
    els.selectBtn.textContent = '답글 만들기 시작 →';
    setReviewPanelStep('fetch');
    updateReviewFlowBar();
    return;
  }

  els.fileSummary.classList.add('visible');
  els.fileSummary.innerHTML = `
    <div><strong>${parsedRows.length}</strong>건 준비됨</div>
    <div>${escapeHtml(parseMeta?.fileName || '판매자센터')}</div>
  `;
  els.selectBtn.disabled = false;
  chrome.storage.local.get([CONFIG.DRAFT_KEY], (r) => updateWorkButton(r[CONFIG.DRAFT_KEY]));
  updateReviewFlowBar();
}

function highlightSelectButton() {
  els.selectBtn.classList.remove('highlight');
  void els.selectBtn.offsetWidth;
  els.selectBtn.classList.add('highlight');
  setTimeout(() => els.selectBtn.classList.remove('highlight'), 3000);
}

async function saveParseCache(statusMessage) {
  if (!parsedRows.length) {
    await storageRemove(CONFIG.PARSE_CACHE_KEY);
    return;
  }

  await storageSet({
    [CONFIG.PARSE_CACHE_KEY]: {
      parsedRows,
      columnMap,
      headers: parseMeta?.headers || [],
      skippedReplied: parseMeta?.skippedReplied || 0,
      fileName: parseMeta?.fileName || '',
      lookupDays: parseMeta?.lookupDays ?? 7,
      selectedIds: [...selectedIds],
      statusMessage: statusMessage || '',
      savedAt: Date.now(),
    },
  });
}

function scheduleSaveSettings() {
  clearTimeout(settingsSaveTimer);
  settingsSaveTimer = setTimeout(saveSettings, 300);
}

async function saveSettings() {
  const existing = (await storageGet([CONFIG.SETTINGS_KEY]))[CONFIG.SETTINGS_KEY] || {};
  await storageSet({
    [CONFIG.SETTINGS_KEY]: {
      ...existing,
      apiKey: els.apiKey.value.trim(),
      reviewLookupDays: clampLookupDays(els.fetchDays.value, { min: 0, max: 90, fallback: 7 }),
      inquiryLookupDays: clampLookupDays(els.inquiryFetchDays.value, { min: 0, max: 365, fallback: 7 }),
      ...reviewStyle.patchSettings(existing),
      ...inquiryStyle.patchSettings(existing),
    },
  });
}

function normalizeHeader(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function detectColumns(headers) {
  const map = {};
  const normalized = headers.map((h) => normalizeHeader(h));

  for (const [key, aliases] of Object.entries(COLUMN_ALIASES)) {
    const aliasNorm = aliases.map(normalizeHeader);
    const idx = normalized.findIndex((h) => aliasNorm.includes(h));
    if (idx >= 0) map[key] = idx;
  }

  return map;
}

function parseWorkbook(arrayBuffer) {
  const data = new Uint8Array(arrayBuffer);
  const readOptions = {
    type: 'array',
    dense: true,
    cellStyles: false,
    cellNF: false,
    cellHTML: false,
    bookVBA: false,
    bookDeps: false,
  };

  const workbook = readWorkbookSilently(data, readOptions);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (!rows.length) {
    throw new Error('시트가 비어 있습니다.');
  }

  const headers = rows[0].map((h) => String(h).trim());
  const columnMap = detectColumns(headers);

  if (columnMap.id === undefined) {
    throw new Error(`리뷰글번호 컬럼을 찾지 못했습니다. 헤더: ${headers.join(', ')}`);
  }
  if (columnMap.content === undefined) {
    throw new Error(`리뷰상세내용 컬럼을 찾지 못했습니다. 헤더: ${headers.join(', ')}`);
  }

  const dataRows = [];
  let skippedReplied = 0;
  let skippedEmpty = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => String(cell).trim() === '')) continue;

    const id = String(row[columnMap.id] ?? '').trim();
    const content = normalizeReviewContent(String(row[columnMap.content] ?? '').trim());
    if (!id || !content) {
      skippedEmpty++;
      continue;
    }

    const replyStatus =
      columnMap.replyStatus !== undefined
        ? String(row[columnMap.replyStatus] ?? '').trim().toUpperCase()
        : '';
    if (replyStatus === 'Y' || replyStatus === '예' || replyStatus === '있음') {
      skippedReplied++;
      continue;
    }

    dataRows.push({
      id,
      content,
      rating: columnMap.rating !== undefined ? String(row[columnMap.rating] ?? '').trim() : '',
      product: columnMap.product !== undefined ? String(row[columnMap.product] ?? '').trim() : '',
      reviewType:
        columnMap.reviewType !== undefined ? String(row[columnMap.reviewType] ?? '').trim() : '',
      option: columnMap.option !== undefined ? String(row[columnMap.option] ?? '').trim() : '',
      writer: columnMap.writer !== undefined ? String(row[columnMap.writer] ?? '').trim() : '',
    });
  }

  if (!dataRows.length) {
    throw new Error(
      `답글 대상 리뷰가 없습니다. (답글완료 ${skippedReplied}건 제외, 내용없음 ${skippedEmpty}건)`
    );
  }

  return { headers, columnMap, dataRows, skippedReplied, skippedEmpty };
}

function readWorkbookSilently(data, options) {
  const prevError = console.error;
  console.error = (...args) => {
    const msg = String(args[0] ?? '');
    if (
      msg.includes('Bad uncompressed size') ||
      msg.includes('Bad compressed size')
    ) {
      return;
    }
    prevError.apply(console, args);
  };

  try {
    return XLSX.read(data, options);
  } finally {
    console.error = prevError;
  }
}

async function onFetchFromSeller() {
  const days = clampLookupDays(els.fetchDays.value, { min: 0, max: 90, fallback: 7 });
  els.fetchBtn.disabled = true;
  hideSellerPageNotice('review');
  setStatus(`판매자센터에서 ${formatLookupDaysLabel(days)} 리뷰를 가져오는 중...`);

  try {
    const response = await sendTabMessage(null, {
      type: 'FETCH_REVIEWS',
      payload: { days, onlyUnreplied: true },
    });

    if (!response?.ok) {
      throw new Error(response?.error || '가져오기 실패');
    }

    await applyImportedRows(
      response,
      response.sourceLabel || `판매자센터 (${formatLookupDaysLabel(days)})`,
      days
    );
    if (typeof trackAnalyticsEvent === 'function') {
      trackAnalyticsEvent('fetch_success', { channel: 'review', count: Number(response?.rows?.length || response?.count || 0) });
    }
    // 첫 가져오기: 말투가 없으면 예전 답글로 바로 만들어 둔다 (기다리지 않음)
    void maybeAutoTone().catch(() => {});
  } catch (err) {
    const msg = err.message || String(err);
    if (typeof trackAnalyticsEvent === 'function') {
      trackAnalyticsEvent('fetch_fail', { channel: 'review', error: String(msg).slice(0, 120) });
    }
    if (isMissingSellerTab(msg)) {
      showSellerPageNotice('review');
    } else if (/Receiving end does not exist|Could not establish connection/i.test(msg)) {
      showFetchNotice('review', {
        title: '판매자센터와 연결되지 않았어요',
        body: '리뷰 관리 페이지에서 새로고침(F5)한 뒤, 확장 프로그램을 새로고침하고 다시 가져오기를 누르세요.',
        showOpen: true,
      });
    } else {
      showFetchNotice('review', {
        title: '가져올 리뷰가 없어요',
        body: msg,
      });
    }
    setStatus('리뷰를 가져온 다음 「다음」으로 이동하세요.');
  } finally {
    els.fetchBtn.disabled = false;
  }
}

function sendTabMessage(_tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type: 'RELAY_SELLER_TAB',
        payload: {
          messageType: message.type,
          payload: message.payload || {},
        },
      },
      (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response?.ok) {
          reject(new Error(response?.error || '요청 실패'));
          return;
        }
        resolve(response);
      }
    );
  });
}

async function applyImportedRows(result, sourceLabel, lookupDays) {
  parsedRows = result.parsedRows;
  columnMap = {
    id: 0,
    content: 1,
    rating: 2,
    product: 3,
    reviewType: 4,
    replyStatus: 5,
  };
  parseMeta = {
    headers: ['리뷰글번호', '리뷰상세내용', '구매자평점', '상품명', '리뷰구분', '답글여부'],
    skippedReplied: result.skippedReplied || 0,
    fileName: sourceLabel,
    lookupDays: Number.isFinite(Number(lookupDays)) ? Number(lookupDays) : 7,
  };
  selectedIds = new Set();

  const skipMsg = parseMeta.skippedReplied
    ? ` (답글완료 ${parseMeta.skippedReplied}건 제외)`
    : '';
  const statusMessage = `${parsedRows.length}건 가져왔어요.\n「다음」으로 이동해 답글을 만들어 보세요.`;
  setStatus(statusMessage);
  updateFileSummary();
  setReviewPanelStep('compose');
  highlightSelectButton();
  await saveParseCache(statusMessage);
  await saveSettings();
}

function restoreInquiryCache(cache) {
  if (!cache?.inquiryRows?.length) {
    updateInquirySummary();
    return;
  }

  inquiryRows = cache.inquiryRows;
  if (cache.statusMessage) setInquiryStatus(cache.statusMessage);
  updateInquirySummary(Object.keys(cache.replies || {}).length);
  chrome.storage.local.get([INQUIRY_DRAFT_KEY], (r) => updateInquiryWorkButton(r[INQUIRY_DRAFT_KEY]));
  if (inquiryRows.length) setInquiryPanelStep('compose');
  if (inquiryPanelMode === 'test') refreshInquiryTestProductOptions();
}

function updateInquirySummary(replyCount = 0) {
  if (!inquiryRows.length) {
    els.inquirySummary.classList.remove('visible');
    els.inquirySelectBtn.disabled = true;
    els.inquirySelectBtn.textContent = '답글 만들기 시작 →';
    setInquiryPanelStep('fetch');
    updateInquiryFlowBar();
    return;
  }

  els.inquirySummary.classList.add('visible');
  const replyHint = replyCount > 0 ? `<div>만든 답글 ${replyCount}건</div>` : '';
  els.inquirySummary.innerHTML = `
    <div><strong>${inquiryRows.length}</strong>건 준비됨</div>
    ${replyHint}
  `;
  els.inquirySelectBtn.disabled = false;
  chrome.storage.local.get([INQUIRY_DRAFT_KEY], (r) => updateInquiryWorkButton(r[INQUIRY_DRAFT_KEY]));
  updateInquiryFlowBar();
}

function updateInquiryApplyHint(applyEnabled, draftCount = 0) {
  if (!els.inquiryApplyHint) return;
  if (applyEnabled && draftCount > 0) {
    els.inquiryApplyHint.textContent =
      '✓ 판매자센터에서 직접 올리기 준비됨 — 상품문의에서 [답글]만 누르면 답변란에 자동으로 채워집니다.';
    els.inquiryApplyHint.style.color = '#0a7a3f';
    els.inquiryApplyHint.style.fontWeight = '600';
    return;
  }
  els.inquiryApplyHint.textContent =
    '답글을 만든 뒤, 작업 화면에서 「판매자센터에서 직접 올리기」를 누르면 [답글] 클릭 시 답변란에 자동으로 채워집니다.';
  els.inquiryApplyHint.style.color = '';
  els.inquiryApplyHint.style.fontWeight = '';
}

function refreshInquiryApplyHint() {
  chrome.storage.local.get([INQUIRY_APPLY_ENABLED_KEY, INQUIRY_DRAFT_KEY], (data) => {
    updateInquiryApplyHint(
      !!data[INQUIRY_APPLY_ENABLED_KEY],
      data[INQUIRY_DRAFT_KEY]?.items?.length || 0
    );
  });
}

function updateInquiryWorkButton(draft) {
  const draftCount = draft?.items?.length || 0;
  if (inquiryRows.length) {
    els.inquirySelectBtn.textContent = draftCount
      ? `이어서 답글 만들기 (확인 ${draftCount}건) →`
      : `답글 만들기 시작 (${inquiryRows.length}건) →`;
  } else {
    els.inquirySelectBtn.textContent = draftCount
      ? `이어서 답글 만들기 (확인 ${draftCount}건) →`
      : '답글 만들기 시작 →';
  }
  els.inquirySelectBtn.disabled = !inquiryRows.length && !draftCount;
  updateInquiryFlowBar();
  if (draftCount && !inquiryRows.length) setInquiryPanelStep('compose');
}

async function saveInquiryCache(statusMessage, replies, sourceLabel) {
  if (!inquiryRows.length) {
    await storageRemove(INQUIRY_PARSE_CACHE_KEY);
    return;
  }

  await storageSet({
    [INQUIRY_PARSE_CACHE_KEY]: {
      inquiryRows,
      selectedIds: inquiryRows.map((row) => row.id),
      sourceLabel: sourceLabel || '',
      statusMessage: statusMessage || '',
      replies: replies || {},
      savedAt: Date.now(),
    },
  });
}

async function onFetchInquiries() {
  const days = clampLookupDays(els.inquiryFetchDays.value, { min: 0, max: 365, fallback: 7 });
  els.inquiryFetchBtn.disabled = true;
  hideSellerPageNotice('inquiry');
  setInquiryStatus(`판매자센터에서 ${formatLookupDaysLabel(days)} 미답변 상품문의를 가져오는 중...`);

  try {
    const response = await sendTabMessage(null, {
      type: 'FETCH_INQUIRIES',
      payload: { days, onlyUnanswered: true, maxItems: 100 },
    });

    if (!response?.ok) {
      throw new Error(response?.error || '가져오기 실패');
    }

    inquiryRows = response.parsedRows || [];
    const sourceLabel = response.sourceLabel || `판매자센터 (${formatLookupDaysLabel(days)})`;
    const statusMessage = `${inquiryRows.length}건 미답변 문의를 가져왔습니다.\n「다음」으로 이동해 답글을 만들어 보세요.`;
    setInquiryStatus(statusMessage);
    updateInquirySummary();
    setInquiryPanelStep('compose');
    await saveInquiryCache(statusMessage, {}, sourceLabel);
    if (typeof trackAnalyticsEvent === 'function') {
      trackAnalyticsEvent('fetch_success', { channel: 'inquiry', count: inquiryRows.length });
    }
    // 첫 가져오기: 응대 지침이 없으면 예전 문의 답변으로 바로 만들어 둔다 (기다리지 않음)
    void maybeAutoTone('inquiry').catch(() => {});
  } catch (err) {
    const msg = err.message || String(err);
    if (typeof trackAnalyticsEvent === 'function') {
      trackAnalyticsEvent('fetch_fail', { channel: 'inquiry', error: String(msg).slice(0, 120) });
    }
    if (isMissingSellerTab(msg)) {
      showSellerPageNotice('inquiry');
    } else if (/Receiving end does not exist|Could not establish connection/i.test(msg)) {
      showFetchNotice('inquiry', {
        title: '판매자센터와 연결되지 않았어요',
        body: '상품문의 페이지에서 새로고침(F5)한 뒤, 확장 프로그램을 새로고침하고 다시 가져오기를 누르세요.',
        showOpen: true,
      });
    } else {
      showFetchNotice('inquiry', {
        title: '가져올 문의가 없어요',
        body: msg,
      });
    }
    setInquiryStatus('문의를 가져온 다음 「다음」으로 이동하세요.');
  } finally {
    els.inquiryFetchBtn.disabled = false;
  }
}

function refreshInquiryJobStatus() {
  chrome.runtime.sendMessage({ type: 'GET_INQUIRY_JOB_STATUS' }, async (response) => {
    if (chrome.runtime.lastError) return;
    await applyInquiryJobUi(response?.job, response?.isRunning);
  });
}

async function applyInquiryJobUi(job, running) {
  if (running) {
    if (job?.message) setInquiryStatus(job.message);
    if (!inquiryJobPollTimer) {
      inquiryJobPollTimer = setInterval(refreshInquiryJobStatus, 1500);
    }
    return;
  }

  if (!job) {
    if (inquiryJobPollTimer) {
      clearInterval(inquiryJobPollTimer);
      inquiryJobPollTimer = null;
    }
    updateInquirySummary();
    return;
  }

  if (job.status === 'running' && !running) {
    if (inquiryJobPollTimer) {
      clearInterval(inquiryJobPollTimer);
      inquiryJobPollTimer = null;
    }
    updateInquirySummary();
    if (job.message) {
      setInquiryStatus(`${job.message}\n(중간에 멈췄어요. 작업 화면에서 다시 만들기를 누르세요.)`);
    }
    return;
  }

  if (inquiryJobPollTimer) {
    clearInterval(inquiryJobPollTimer);
    inquiryJobPollTimer = null;
  }

  updateInquirySummary();

  if (job.message) setInquiryStatus(job.message);

  if (job.status === 'done' || job.status === 'stopped') {
    const data = await storageGet([INQUIRY_STORAGE_KEY, INQUIRY_DRAFT_KEY]);
    const replyCount = Object.keys(data[INQUIRY_STORAGE_KEY] || {}).length;
    updateInquiryWorkButton(data[INQUIRY_DRAFT_KEY]);
    refreshInquiryApplyHint();
    updateInquirySummary(replyCount);
    await saveInquiryCache(job.message, data[INQUIRY_STORAGE_KEY] || {});
    const justFinished = job.status === 'done' && job.finishedAt && Date.now() - Number(job.finishedAt) < 20000;
    if (justFinished && typeof showUxToast === 'function' && job.finishedAt !== applyInquiryJobUi._toastAt) {
      applyInquiryJobUi._toastAt = job.finishedAt;
      showUxToast({
        title: `답글 ${job.success || 0}건 완성`,
        body: '작업 화면에서 확인한 뒤 「판매자센터에서 직접 올리기」를 누르면 올리는 방법을 보여 드려요.',
        actionLabel: '작업 화면 열기',
        onAction: openInquiryWorkPage,
        ms: 7000,
      });
    }
  }
}

function setInquiryStatus(message) {
  els.inquiryStatus.textContent = message;
}

function isMissingSellerTab(message) {
  return /NO_SELLER_TAB|판매자센터 탭이 없습니다/.test(String(message || ''));
}

function showSellerPageNotice(channel) {
  if (channel === 'inquiry') {
    showFetchNotice('inquiry', {
      title: '상품문의 페이지가 안 열려 있어요',
      body: '가져오기는 판매자센터의 상품문의 화면이 열려 있어야 합니다. 아래 버튼으로 연 다음, 다시 가져오기를 누르세요.',
      showOpen: true,
    });
    return;
  }
  showFetchNotice('review', {
    title: '리뷰 관리 페이지가 안 열려 있어요',
    body: '가져오기는 판매자센터의 리뷰 관리 화면이 열려 있어야 합니다. 아래 버튼으로 연 다음, 다시 가져오기를 누르세요.',
    showOpen: true,
  });
}

function showFetchNotice(channel, { title, body, showOpen = false }) {
  const notice = channel === 'inquiry' ? els.inquiryFetchNotice : els.reviewFetchNotice;
  if (!notice) return;
  const titleEl = notice.querySelector('strong');
  const bodyEl = notice.querySelector('p');
  const button = channel === 'inquiry' ? els.openInquiryCenterBtn : els.openReviewCenterBtn;
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.textContent = body;
  if (button) button.hidden = !showOpen;
  notice.hidden = false;
  notice.scrollIntoView({ block: 'nearest' });
}

function hideSellerPageNotice(channel) {
  const notice = channel === 'inquiry' ? els.inquiryFetchNotice : els.reviewFetchNotice;
  if (notice) notice.hidden = true;
}

function openSellerCenter(channel) {
  const url =
    channel === 'inquiry'
      ? 'https://sell.smartstore.naver.com/#/comment'
      : 'https://sell.smartstore.naver.com/#/review/search';
  // 이미 열린 판매자센터 탭이 있으면 그 탭을 다시 쓴다(누를 때마다 새 탭 방지).
  chrome.tabs.query({ url: 'https://sell.smartstore.naver.com/*' }, (tabs) => {
    if (chrome.runtime.lastError) {
      chrome.tabs.create({ url });
      return;
    }
    const needle = channel === 'inquiry' ? /comment|inquiry/i : /review/i;
    const match = (tabs || []).find((t) => needle.test(t.url || '')) || (tabs || [])[0];
    if (match?.id) {
      const patch = { active: true };
      if (!needle.test(match.url || '')) patch.url = url;
      chrome.tabs.update(match.id, patch);
      if (match.windowId != null) chrome.windows.update(match.windowId, { focused: true });
      return;
    }
    chrome.tabs.create({ url });
  });
}


async function onFileSelected(event) {
  const file = event.target.files?.[0];
  parsedRows = [];
  columnMap = {};
  selectedIds.clear();
  els.selectBtn.disabled = true;

  if (!file) {
    setStatus('판매자센터에서 가져오거나 엑셀 파일을 선택하세요.');
    updateFileSummary();
    return;
  }

  try {
    setStatus(`파싱 중: ${file.name}`);
    const buffer = await file.arrayBuffer();
    const result = parseWorkbook(buffer);
    parsedRows = result.dataRows;
    columnMap = result.columnMap;
    parseMeta = {
      headers: result.headers,
      skippedReplied: result.skippedReplied,
      fileName: file.name,
    };
    selectedIds = new Set();

    const skipMsg = result.skippedReplied
      ? ` (답글완료 ${result.skippedReplied}건 제외)`
      : '';
    const statusMessage = `${parsedRows.length}건 파싱 완료${skipMsg}.\n「다음」으로 이동해 답글을 만들어 보세요.`;
    setStatus(statusMessage);
    updateFileSummary();
    setReviewPanelStep('compose');
    highlightSelectButton();
    await saveParseCache(statusMessage);
    await saveSettings();
  } catch (err) {
    setStatus(`오류: ${err.message}`);
    updateFileSummary();
  }
}

function onStorageChanged(changes, area) {
  if (area !== 'local') return;
  const authKey = CONFIG.AUTH_STORAGE_KEY || 'smartstoreAuthSession';
  if (changes[authKey]) {
    renderAccountUi();
  }
  if (changes[CONFIG.SETTINGS_KEY]) {
    const settings = changes[CONFIG.SETTINGS_KEY].newValue || {};
    reviewStyle.syncFromSettings(settings);
    inquiryStyle.syncFromSettings(settings);
    updateStyleResetRows(settings);
  }
  if (changes[CONFIG.PROGRESS_KEY]) {
    chrome.runtime.sendMessage({ type: 'GET_JOB_STATUS' }, (response) => {
      if (chrome.runtime.lastError) return;
      applyJobUi(response?.job ?? changes[CONFIG.PROGRESS_KEY].newValue, response?.isRunning);
    });
  }
  if (changes[CONFIG.DRAFT_KEY]) {
    updateWorkButton(changes[CONFIG.DRAFT_KEY].newValue);
  }
  if (changes[CONFIG.PARSE_CACHE_KEY]) {
    const cache = changes[CONFIG.PARSE_CACHE_KEY].newValue;
    if (cache?.selectedIds) {
      selectedIds = new Set(cache.selectedIds);
      updateFileSummary();
    }
  }
  if (changes[INQUIRY_PROGRESS_KEY]) {
    chrome.runtime.sendMessage({ type: 'GET_INQUIRY_JOB_STATUS' }, (response) => {
      if (chrome.runtime.lastError) return;
      applyInquiryJobUi(response?.job ?? changes[INQUIRY_PROGRESS_KEY].newValue, response?.isRunning);
    });
  }
  if (changes[INQUIRY_APPLY_ENABLED_KEY] || changes[INQUIRY_DRAFT_KEY]) {
    refreshInquiryApplyHint();
  }
  if (changes[INQUIRY_DRAFT_KEY]) {
    updateInquiryWorkButton(changes[INQUIRY_DRAFT_KEY].newValue);
  }
  if (changes[INQUIRY_STORAGE_KEY]) {
    const count = Object.keys(changes[INQUIRY_STORAGE_KEY].newValue || {}).length;
    if (count) updateInquirySummary(count);
  }
  if (changes[INQUIRY_PARSE_CACHE_KEY]) {
    restoreInquiryCache(changes[INQUIRY_PARSE_CACHE_KEY].newValue);
  }
  if (changes.uxFocusStyle || changes.uxAfterStyle) {
    consumeUxFlags().catch(() => {});
  }
  // 위 갱신들이 시작 버튼·말투 카드를 원래 문구로 되돌려도, 자동 말투 중이면 다시 "만드는 중"으로
  if (autoToneRuns.review && (changes[CONFIG.SETTINGS_KEY] || changes[CONFIG.DRAFT_KEY] || changes[CONFIG.PARSE_CACHE_KEY])) {
    paintAutoToneBusy('review');
  }
  if (autoToneRuns.inquiry && (changes[CONFIG.SETTINGS_KEY] || changes[INQUIRY_DRAFT_KEY] || changes[INQUIRY_PARSE_CACHE_KEY])) {
    paintAutoToneBusy('inquiry');
  }
  if (changes[CONFIG.SETTINGS_KEY]) syncAutoTonePhaseFromSettings(changes[CONFIG.SETTINGS_KEY].newValue || {});
}

function refreshJobStatus() {
  chrome.runtime.sendMessage({ type: 'GET_JOB_STATUS' }, (response) => {
    if (chrome.runtime.lastError) return;
    applyJobUi(response?.job, response?.isRunning);
  });
}

function applyJobUi(job, activelyRunning) {
  if (!job) {
    if (parsedRows.length) return;
    chrome.storage.local.get([CONFIG.DRAFT_KEY, CONFIG.PARSE_CACHE_KEY, CONFIG.APPLY_ENABLED_KEY], (data) => {
      if (data[CONFIG.PARSE_CACHE_KEY]?.statusMessage) {
        setStatus(data[CONFIG.PARSE_CACHE_KEY].statusMessage);
        return;
      }
      const count = data[CONFIG.DRAFT_KEY]?.items?.length || 0;
      if (count > 0) {
        const apply = data[CONFIG.APPLY_ENABLED_KEY] ? ' (적용 활성화됨)' : ' (검토 필요)';
        setStatus(`만든 답글 ${count}건. 작업 화면 「확인하고 올리기」에서 이어서 하세요.`);
      }
    });
    return;
  }

  if (job.message) setStatus(job.message);

  if (job.status === 'running' && activelyRunning) {
    els.selectBtn.disabled = true;
    els.selectBtn.textContent = `생성 중 (${job.current || 0}/${job.total || '?'})`;
    if (!jobPollTimer) {
      jobPollTimer = setInterval(refreshJobStatus, 1500);
    }
    return;
  }

  if (job.status === 'running' && !activelyRunning) {
    if (jobPollTimer) {
      clearInterval(jobPollTimer);
      jobPollTimer = null;
    }
    updateFileSummary();
    return;
  }

  updateFileSummary();
  if (jobPollTimer) {
    clearInterval(jobPollTimer);
    jobPollTimer = null;
  }

  if (job.status === 'done') {
    setStatus(`${job.message}\n\n작업 화면 「확인하고 올리기」에서 답글을 확인하세요.`);
    const justFinished = job.finishedAt && Date.now() - Number(job.finishedAt) < 20000;
    if (justFinished && typeof showUxToast === 'function' && job.finishedAt !== applyJobUi._toastAt) {
      applyJobUi._toastAt = job.finishedAt;
      showUxToast({
        title: `답글 ${job.success || 0}건 완성`,
        body: '작업 화면에서 확인한 뒤 「판매자센터에서 직접 올리기」를 누르면 올리는 방법을 보여 드려요. 「한 번에 올리기」는 확인한 뒤에만 쓰세요.',
        actionLabel: '작업 화면 열기',
        onAction: openWorkPage,
        ms: 7000,
      });
    }
  } else if (job.status === 'stopped') {
    setStatus(`${job.message}\n\n작업 화면 「확인하고 올리기」에서 이어서 확인하세요.`);
  }
}

async function onClearStorage() {
  const [reviewJob, inquiryJob] = await Promise.all([
    new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_JOB_STATUS' }, (r) => resolve(r?.job));
    }),
    new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_INQUIRY_JOB_STATUS' }, (r) => resolve(r?.job));
    }),
  ]);
  if (reviewJob?.status === 'running') {
    setStatus('답변 생성이 진행 중입니다. 완료 후 삭제하세요.');
    return;
  }
  if (inquiryJob?.status === 'running') {
    setInquiryStatus('문의 답변 생성이 진행 중입니다. 완료 후 삭제하세요.');
    return;
  }

  const ok = window.confirm(
    [
      '아래 저장된 작업을 모두 지울까요?',
      '',
      '지워지는 항목',
      '· 가져온 리뷰·문의 목록',
      '· 만든 답글·임시 저장',
      '· 진행 중 작업·답변란 자동 채우기 상태',
      '',
      '그대로 남는 항목',
      '· 로그인·구독',
      '· 답변 스타일(말투)·지침',
      '',
      '지우면 되돌릴 수 없습니다.',
    ].join('\n')
  );
  if (!ok) return;

  await storageRemove([
    CONFIG.STORAGE_KEY,
    CONFIG.DRAFT_KEY,
    CONFIG.APPLY_ENABLED_KEY,
    CONFIG.PROGRESS_KEY,
    CONFIG.PARSE_CACHE_KEY,
    INQUIRY_STORAGE_KEY,
    INQUIRY_APPLY_ENABLED_KEY,
    INQUIRY_PROGRESS_KEY,
    INQUIRY_PARSE_CACHE_KEY,
    INQUIRY_DRAFT_KEY,
    INQUIRY_REFERENCE_CACHE_KEY,
    INQUIRY_TEST_DRAFT_KEY,
  ]);
  if (els.inquiryTestQuestion) els.inquiryTestQuestion.value = '';
  if (els.inquiryTestProductName) els.inquiryTestProductName.value = '';
  if (els.inquiryTestResult) els.inquiryTestResult.value = '';
  if (els.inquiryTestStatus) {
    els.inquiryTestStatus.textContent = '';
    els.inquiryTestStatus.style.color = '';
  }

  parsedRows = [];
  columnMap = {};
  parseMeta = null;
  selectedIds.clear();
  inquiryRows = [];
  els.xlsxFile.value = '';
  refreshInquiryApplyHint();
  updateFileSummary();
  updateInquirySummary();
  setReviewPanelStep('fetch');
  setInquiryPanelStep('fetch');
  setReviewPanelMode('work');
  setInquiryPanelMode('work');
  setStatus('저장된 내용을 모두 지웠어요.\n다시 가져오기부터 시작하세요.');
  setInquiryStatus('저장된 내용을 모두 지웠어요.\n다시 가져오기부터 시작하세요.');
}

function normalizeReviewContent(text) {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned || /^https?:\/\//i.test(cleaned)) return '';
  return cleaned;
}

function setStatus(message) {
  els.status.textContent = message;
}

function requiresAuthGate() {
  // Hard login wall disabled — browsing is open; AI still requires login server-side.
  return false;
}

function updateLoginPromos(loggedIn) {
  const show = useAiProxy() && !loggedIn && !String(CONFIG.API_DEV_SECRET || '').trim();
  if (els.reviewLoginPromo) els.reviewLoginPromo.hidden = !show;
  if (els.inquiryLoginPromo) els.inquiryLoginPromo.hidden = !show;
  if (els.accountTrialPerk) els.accountTrialPerk.hidden = loggedIn;
}

function loginProviderText() {
  const names = [];
  if (googleLoginEnabled) names.push('구글');
  if (naverLoginEnabled) names.push('네이버');
  if (kakaoLoginEnabled || !names.length) names.push('카카오');
  return names.length > 1 ? `${names.slice(0, -1).join('·')}나 ${names[names.length - 1]}` : names[0];
}

function applyNaverLoginVisibility() {
  if (els.googleLoginBtn) els.googleLoginBtn.hidden = !googleLoginEnabled;
  document.querySelectorAll('[data-login-promo-google]').forEach((btn) => {
    btn.hidden = !googleLoginEnabled;
  });
  if (els.naverLoginBtn) els.naverLoginBtn.hidden = !naverLoginEnabled;
  document.querySelectorAll('[data-login-promo-naver]').forEach((btn) => {
    btn.hidden = !naverLoginEnabled;
  });
  document.querySelectorAll('[data-login-promo]').forEach((btn) => {
    btn.hidden = !kakaoLoginEnabled;
  });
  document.querySelectorAll('[data-login-promo-desc]').forEach((el) => {
    el.textContent = `말투 분석 1회 포함 · ${loginProviderText()}로 바로 시작하세요. 마음에 들면 구독으로 이어갈 수 있어요.`;
  });
}

function applyAuthGate(loggedIn) {
  authGateActive = false;
  document.body.classList.remove('auth-gate');

  // 핵심 3단계 흐름 문구는 인증 상태와 무관하게 유지
  if (els.headerSub) {
    els.headerSub.textContent = '가져오기 → 말투 지침 → 답글 초안';
  }

  if (els.accountCardDesc) {
    els.accountCardDesc.textContent = loggedIn
      ? '사용량·구독·결제를 관리합니다.'
      : `${loginProviderText()}로 시작하면 무료 체험이 바로 열려요.`;
  }

  updateLoginPromos(loggedIn);
}

async function syncAccountUi(options = {}) {
  if (!useAiProxy()) {
    await renderAccountUi();
    return;
  }
  const session = await loadAuthSession();
  if (!session?.token) {
    await renderAccountUi();
    return;
  }
  try {
    await refreshAccountUsage(options);
  } catch (err) {
    if (err?.code === 'AUTH_EXPIRED' || !(await loadAuthSession())?.token) {
      await renderAccountUi();
      if (els.accountStatus) {
        els.accountStatus.textContent =
          '로그인이 풀렸습니다. 다시 로그인해 주세요.';
      }
      return;
    }
    // 네트워크 오류 시 캐시된 세션으로 표시
  }
  await renderAccountUi();
}

async function initAccountUi() {
  const proxyMode = useAiProxy();
  const devBypass = !!String(CONFIG.API_DEV_SECRET || '').trim();

  if (els.accountCard) {
    els.accountCard.hidden = !proxyMode || devBypass;
  }
  if (els.apiKeyCard) {
    els.apiKeyCard.hidden = proxyMode && !devBypass;
  }
  if (els.apiKeyHint && proxyMode && devBypass) {
    els.apiKeyHint.textContent = '개발 모드: 서버 DEV_API_SECRET 으로 연결 중입니다.';
  }

  if (!proxyMode || devBypass) return;

  try {
    const health = await fetchServerHealth();
    googleLoginEnabled = health?.googleLoginEnabled === true;
    kakaoLoginEnabled = health?.kakaoLoginEnabled !== false;
    naverLoginEnabled = health?.naverLoginEnabled === true;
  } catch (_) {
    googleLoginEnabled = false;
    kakaoLoginEnabled = true;
    naverLoginEnabled = false;
  }
  applyNaverLoginVisibility();

  if (els.kakaoLoginBtn) {
    els.kakaoLoginBtn.hidden = !kakaoLoginEnabled;
  }
  if (els.accountStatus && !kakaoLoginEnabled && !googleLoginEnabled && !naverLoginEnabled) {
    els.accountStatus.textContent = '로그인을 잠시 사용할 수 없습니다. 잠시 뒤 다시 열어 주세요.';
  }

  await refreshEmailAuthAvailability();
  updateApiBaseHint();
  await syncAccountUi({ force: true });
}

function updateApiBaseHint() {
  const el = document.getElementById('apiBaseHint');
  if (!el) return;
  const base = String(CONFIG.API_BASE_URL || '').replace(/\/$/, '');
  const local = CONFIG.__LOCAL_API_OVERRIDE__ === true || /127\.0\.0\.1|localhost/.test(base);
  // 서버 주소는 개발용(로컬 서버)일 때만 보여 준다. 고객 화면에는 숨김.
  el.hidden = !local;
  el.textContent = local ? `API: ${base} (로컬 오버레이)` : '';
}

async function refreshEmailAuthAvailability() {
  const box = document.getElementById('emailAuthBox');
  if (!box) return;
  // 이메일 가입·로그인은 고객에게 보이지 않는다(카카오·네이버만). 로컬 개발 서버에서만 표시.
  const base = String(CONFIG.API_BASE_URL || '');
  const localApi = CONFIG.__LOCAL_API_OVERRIDE__ === true || /127\.0\.0\.1|localhost/.test(base);
  box.hidden = !localApi;
}

async function onEmailAuth(mode) {
  const status = document.getElementById('emailAuthStatus');
  const email = String(document.getElementById('emailAuthEmail')?.value || '').trim();
  const password = String(document.getElementById('emailAuthPassword')?.value || '');
  if (!email || password.length < 8) {
    if (status) status.textContent = '이메일과 8자 이상 비밀번호를 입력하세요.';
    return;
  }
  if (status) status.textContent = mode === 'register' ? '가입 중…' : '로그인 중…';
  try {
    if (mode === 'register') {
      await registerWithPassword(email, password);
    } else {
      await loginWithPassword(email, password);
    }
    if (status) status.textContent = '로그인되었습니다.';
    await syncAccountUi({ force: true });
  } catch (err) {
    if (status) status.textContent = err.message || String(err);
  }
}

async function renderAccountUi() {
  const session = await loadAuthSession();
  const loggedIn = !!session?.token;

  applyAuthGate(loggedIn);

  if (els.accountLoggedOut) els.accountLoggedOut.hidden = loggedIn;
  if (els.accountLoggedIn) els.accountLoggedIn.hidden = !loggedIn;

  updateApiBaseHint();

  if (!loggedIn) {
    updateLoginPromos(false);
    return;
  }

  updateLoginPromos(true);

  if (els.accountSummary) {
    const usageHtml = session.usage
      ? renderUsageMeterHtml(session.usage, 0, { compact: true }).html
      : '사용량 정보 없음';
    const subText = formatSubscriptionSummary(session.subscription);
    const planLabel = session.subscription?.active
      ? session.planName || session.planId || '플랜'
      : session.planName || session.usage?.planName || '무료 체험';
    const accountLabel = session.displayName || session.email || '계정';
    const providerLabel =
      { google: '구글', kakao: '카카오', naver: '네이버' }[session.authProvider] || '이메일';
    els.accountSummary.innerHTML = `
      <div><strong>${escapeHtml(accountLabel)}</strong> <span class="muted-sm">(${providerLabel})</span></div>
      <div>${escapeHtml(planLabel)}</div>
      <div>${escapeHtml(subText || '구독 정보 없음')}</div>
      <div>${usageHtml}</div>
    `;
  }

  const sub = session.subscription;
  const isCancelled = !!(sub?.cancelled || sub?.status === 'cancelled');
  const planRank = { basic: 1, standard: 2, pro: 3 };
  const currentRank = planRank[sub?.planId] || 0;
  const canSubscribe = !sub?.active;
  const canUpgrade = sub?.active && sub?.status === 'active' && !isCancelled && currentRank < 3;
  const canUndoCancel = isCancelled && sub?.active;
  const canCancel = sub?.active && sub?.status === 'active' && !sub?.cancelled;
  if (els.openBillingBtn) {
    els.openBillingBtn.hidden = !canSubscribe && !canUpgrade;
    if (canUpgrade) {
      els.openBillingBtn.textContent = '플랜 업그레이드';
    } else {
      els.openBillingBtn.textContent = '구독하기';
    }
  }
  await refreshBillingModeHint();
  if (els.undoCancelBtn) els.undoCancelBtn.hidden = !canUndoCancel;
  if (els.cancelSubscriptionBtn) els.cancelSubscriptionBtn.hidden = !canCancel;
  if (els.openBillingManageBtn) els.openBillingManageBtn.hidden = false;
  if (!canCancel && els.cancelConfirmBox) els.cancelConfirmBox.hidden = true;
  await renderPaymentHistory();
}

async function refreshBillingModeHint() {
  if (!els.billingModeHint || !useAiProxy()) {
    if (els.billingModeHint) els.billingModeHint.hidden = true;
    return;
  }
  try {
    const base = String(CONFIG.API_BASE_URL || '').replace(/\/$/, '');
    if (!base) {
      els.billingModeHint.hidden = true;
      return;
    }
    const res = await fetch(`${base}/api/billing/config`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      els.billingModeHint.hidden = true;
      return;
    }
    if (data.productionReady) {
      els.billingModeHint.hidden = false;
      els.billingModeHint.textContent = data.liveMode
        ? '결제: 토스페이먼츠 실결제(라이브) · 카드 자동결제'
        : data.testModeKeys
          ? '결제: 토스 테스트 키 사용 중(실제 청구 없음). Railway에 live 키로 교체하세요.'
          : '결제: 토스페이먼츠 카드 자동결제 · 업그레이드 차액 · 다운그레이드 예약 지원';
    } else if (data.mockMode) {
      els.billingModeHint.hidden = false;
      els.billingModeHint.textContent =
        '결제: 테스트 모드(실제 카드 청구 없음). 운영 연결 전입니다.';
    } else {
      els.billingModeHint.hidden = true;
    }
  } catch (_) {
    els.billingModeHint.hidden = true;
  }
}

async function renderPaymentHistory() {
  if (!els.paymentHistorySection || !els.paymentHistoryList) return;
  if (!useAiProxy()) {
    els.paymentHistorySection.hidden = true;
    return;
  }
  try {
    const rows = await fetchPaymentHistory();
    els.paymentHistorySection.hidden = false;
    if (!rows.length) {
      els.paymentHistoryList.innerHTML =
        '<div class="hint">결제 내역이 없습니다. [구독하기]에서 시작하세요.</div>';
      return;
    }
    els.paymentHistoryList.innerHTML = rows
      .slice(0, 8)
      .map((row) => {
        const refunded = row.status === 'refunded';
        return `<div class="payment-row">
          <div><strong>${escapeHtml(row.kindLabel || row.kind || '')}</strong> · ${escapeHtml(row.planName || row.planId || '')}${refunded ? ' · <span class="payment-refunded">환불</span>' : ''}</div>
          <div class="muted-sm">${escapeHtml(row.paidAt || '-')} · ${Number(row.amount || 0).toLocaleString()}원</div>
        </div>`;
      })
      .join('');
  } catch (_) {
    els.paymentHistorySection.hidden = true;
  }
}

function setCancelConfirmMessage(text) {
  if (els.cancelConfirmStatus) {
    els.cancelConfirmStatus.textContent = text || '';
    els.cancelConfirmStatus.style.color = text && /실패|오류|없습니다|필요/.test(text) ? '#b91c1c' : '#92400e';
  }
}

async function setAccountMessage(text) {
  const session = await loadAuthSession();
  const loggedIn = !!session?.token;
  if (loggedIn && els.accountActionStatus) {
    els.accountActionStatus.textContent = text || '';
    return;
  }
  if (els.accountStatus) els.accountStatus.textContent = text || '';
}

function onShowCancelSubscriptionConfirm() {
  if (els.cancelConfirmBox) els.cancelConfirmBox.hidden = false;
  if (els.cancelSubscriptionBtn) els.cancelSubscriptionBtn.hidden = true;
  setCancelConfirmMessage('');
  void setAccountMessage('');
}

function onHideCancelSubscriptionConfirm() {
  if (els.cancelConfirmBox) els.cancelConfirmBox.hidden = true;
  setCancelConfirmMessage('');
  renderAccountUi();
}

async function onConfirmCancelSubscription() {
  if (els.cancelConfirmOk) els.cancelConfirmOk.disabled = true;
  if (els.cancelConfirmBack) els.cancelConfirmBack.disabled = true;
  setCancelConfirmMessage('구독 취소 처리 중…');
  await setAccountMessage('구독 취소 처리 중…');

  try {
    await cancelSubscription();
    onHideCancelSubscriptionConfirm();
    await renderAccountUi();
    await setAccountMessage('구독 취소가 예약되었습니다. 만료일까지 현재 플랜을 이용할 수 있으며, 자동 결제는 중단됩니다.');
  } catch (err) {
    const message = err.message || '구독 취소에 실패했습니다.';
    setCancelConfirmMessage(message);
    await setAccountMessage(message);
  } finally {
    if (els.cancelConfirmOk) els.cancelConfirmOk.disabled = false;
    if (els.cancelConfirmBack) els.cancelConfirmBack.disabled = false;
  }
}

async function onKakaoLogin() {
  if (els.kakaoLoginBtn) els.kakaoLoginBtn.disabled = true;
  if (els.accountStatus) els.accountStatus.textContent = '카카오 로그인 창을 열었어요. 새 창에서 로그인을 마쳐 주세요.';

  try {
    await loginWithKakao();
    if (els.accountStatus) els.accountStatus.textContent = '카카오 로그인되었습니다.';
    await renderAccountUi();
    switchTab('work');
  } catch (err) {
    if (els.accountStatus) els.accountStatus.textContent = err.message || '카카오 로그인에 실패했습니다.';
  } finally {
    if (els.kakaoLoginBtn) els.kakaoLoginBtn.disabled = false;
  }
}

async function onGoogleLogin() {
  if (els.googleLoginBtn) els.googleLoginBtn.disabled = true;
  if (els.accountStatus) els.accountStatus.textContent = '구글 로그인 창을 열었어요. 새 창에서 로그인을 마쳐 주세요.';

  try {
    await loginWithGoogle();
    if (els.accountStatus) els.accountStatus.textContent = '구글 로그인되었습니다.';
    await renderAccountUi();
    switchTab('work');
  } catch (err) {
    if (els.accountStatus) els.accountStatus.textContent = err.message || '구글 로그인에 실패했습니다.';
  } finally {
    if (els.googleLoginBtn) els.googleLoginBtn.disabled = false;
  }
}

async function onNaverLogin() {
  if (els.naverLoginBtn) els.naverLoginBtn.disabled = true;
  if (els.accountStatus) els.accountStatus.textContent = '네이버 로그인 창을 열었어요. 새 창에서 로그인을 마쳐 주세요.';

  try {
    await loginWithNaver();
    if (els.accountStatus) els.accountStatus.textContent = '네이버 로그인되었습니다.';
    await renderAccountUi();
    switchTab('work');
  } catch (err) {
    if (els.accountStatus) els.accountStatus.textContent = err.message || '네이버 로그인에 실패했습니다.';
  } finally {
    if (els.naverLoginBtn) els.naverLoginBtn.disabled = false;
  }
}

async function onLogoutAccount() {
  await logoutAccount();
  await renderAccountUi();
  await setAccountMessage('로그아웃되었습니다.');
  switchTab('settings');
}

async function onRefreshAccountUsage() {
  if (els.refreshUsageBtn) els.refreshUsageBtn.disabled = true;
  try {
    await refreshAccountUsage({ force: true });
    await renderAccountUi();
  } catch (err) {
    await setAccountMessage(err.message || '새로고침에 실패했습니다.');
  } finally {
    if (els.refreshUsageBtn) els.refreshUsageBtn.disabled = false;
  }
}

function onOpenBillingManagePage() {
  openBillingManagePage().catch(async (err) => {
    await setAccountMessage(err.message || '결제 관리 페이지를 열 수 없습니다.');
  });
}

function onOpenBillingPage() {
  loadAuthSession()
    .then((session) => {
      const planId =
        session?.planId && session.planId !== 'none' ? session.planId : 'standard';
      return openBillingPage(planId);
    })
    .catch(async (err) => {
      await setAccountMessage(err.message || '결제 페이지를 열 수 없습니다.');
    });
}

async function onUndoCancelSubscription() {
  if (els.undoCancelBtn) els.undoCancelBtn.disabled = true;
  await setAccountMessage('취소 철회 처리 중…');
  try {
    await undoCancelSubscription();
    await renderAccountUi();
    await setAccountMessage('구독 취소를 철회했습니다. 만료일에 같은 플랜으로 자동 갱신됩니다.');
  } catch (err) {
    await setAccountMessage(err.message || '취소 철회에 실패했습니다.');
  } finally {
    if (els.undoCancelBtn) els.undoCancelBtn.disabled = false;
  }
}

function storageGet(keys) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  return new Promise((resolve) => chrome.storage.local.get(keyList, resolve));
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function storageSet(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

function storageRemove(keys) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  return new Promise((resolve) => chrome.storage.local.remove(keyList, resolve));
}
