/**
 * 스타일 분석 결과 적용 전 — 기존 스타일 덮어쓰기 확인
 */
function truncateStylePreview(text, max = 420) {
  const s = String(text || '').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

function getConfiguredStyleSnapshot(settings = {}, context = 'review') {
  const isInquiry = context === 'inquiry';
  const presetIdKey = isInquiry ? 'inquiryTonePresetId' : 'tonePresetId';
  const promptKey = isInquiry ? 'inquirySystemPrompt' : 'systemPrompt';
  const customPresetsKey = isInquiry ? 'inquiryCustomPresets' : 'customPresets';
  const learnedId = isInquiry ? INQUIRY_LEARNED_PRESET_ID : REVIEW_LEARNED_PRESET_ID;
  const findFn = isInquiry ? findInquiryPreset : findPreset;

  const presetId = settings[presetIdKey] || CUSTOM_PRESET_ID;
  const savedPrompt = String(settings[promptKey] || '').trim();
  const cleanedPrompt = isLegacyBuiltinPrompt(savedPrompt) ? '' : savedPrompt;

  let label = '미설정';
  if (presetId === CUSTOM_PRESET_ID) label = cleanedPrompt ? '직접 입력' : '미설정';
  else if (presetId === learnedId) label = '내 스타일 (학습)';
  else {
    const preset = findFn(presetId, settings[customPresetsKey] || []);
    if (preset?.name) label = preset.name;
  }

  let prompt = cleanedPrompt;
  if (!prompt) {
    const preset = findFn(presetId, settings[customPresetsKey] || []);
    prompt = String(preset?.prompt || '').trim();
  }

  const configured =
    !!prompt &&
    (presetId === learnedId ||
      presetId === CUSTOM_PRESET_ID ||
      !!findFn(presetId, settings[customPresetsKey] || []));

  return { configured, label, prompt, presetId };
}

function buildLearnedStyleSettingsPatch(settings = {}, context = 'review', response = {}, extra = {}) {
  const isInquiry = context === 'inquiry';
  const learnedId = isInquiry ? INQUIRY_LEARNED_PRESET_ID : REVIEW_LEARNED_PRESET_ID;
  const presetsKey = isInquiry ? 'inquiryCustomPresets' : 'customPresets';
  const presetIdKey = isInquiry ? 'inquiryTonePresetId' : 'tonePresetId';
  const promptKey = isInquiry ? 'inquirySystemPrompt' : 'systemPrompt';
  const flowKey = isInquiry ? 'inquirySampleFlow' : 'sampleFlow';
  const modeKey = isInquiry ? 'inquiryStyleActiveMode' : 'styleActiveMode';

  const learned = {
    id: learnedId,
    name: isInquiry
      ? `응대 지침서 (${response.sampleCount || 0}건)`
      : `내 스타일 (샘플 ${response.sampleCount || 0}개)`,
    prompt: response.prompt,
    updatedAt: Date.now(),
  };
  const customPresets = [
    learned,
    ...(settings[presetsKey] || []).filter((p) => p.id !== learnedId),
  ];

  const mergedFlow = extra[flowKey] || response.sampleFlow || settings[flowKey] || {};
  let activeMode = 'pick';
  if (mergedFlow.source === 'paste' || mergedFlow.source === 'file') activeMode = 'paste';

  return {
    ...settings,
    ...extra,
    [presetsKey]: response.customPresets || customPresets,
    [presetIdKey]: response.tonePresetId || learnedId,
    [promptKey]: response.prompt,
    [flowKey]: mergedFlow,
    [modeKey]: activeMode,
  };
}

function clearLearnedStyleSettingsPatch(settings = {}, context = 'review', extra = {}) {
  const isInquiry = context === 'inquiry';
  const learnedId = isInquiry ? INQUIRY_LEARNED_PRESET_ID : REVIEW_LEARNED_PRESET_ID;
  const presetsKey = isInquiry ? 'inquiryCustomPresets' : 'customPresets';
  const presetIdKey = isInquiry ? 'inquiryTonePresetId' : 'tonePresetId';
  const promptKey = isInquiry ? 'inquirySystemPrompt' : 'systemPrompt';
  const flowKey = isInquiry ? 'inquirySampleFlow' : 'sampleFlow';
  const modeKey = isInquiry ? 'inquiryStyleActiveMode' : 'styleActiveMode';
  const mergedFlow = { ...(settings[flowKey] || {}), ...(extra[flowKey] || {}) };

  return {
    ...settings,
    ...extra,
    [presetsKey]: (settings[presetsKey] || []).filter((p) => p.id !== learnedId),
    [presetIdKey]: CUSTOM_PRESET_ID,
    [promptKey]: '',
    [flowKey]: {
      ...mergedFlow,
      analyzedAt: null,
      analyzedCount: 0,
      analyzedFingerprint: '',
    },
    [modeKey]: extra[modeKey] || settings[modeKey] || 'pick',
  };
}

function showStyleApplyConfirm(options = {}) {
  const {
    title = '새 스타일을 적용할까요?',
    subtitle = '기존에 설정된 스타일이 있습니다. 새로 분석한 스타일로 바꿀지 선택하세요.',
    currentLabel = '현재 스타일',
    currentPrompt = '',
    newPrompt = '',
    sampleCount = 0,
    showCurrent = true,
  } = options;

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'ss-style-confirm-overlay';
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483646',
      background: 'rgba(24, 24, 27, 0.42)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      width: '100%',
      maxWidth: '760px',
      maxHeight: '90vh',
      overflow: 'auto',
      background: '#fff',
      borderRadius: '16px',
      boxShadow: '0 24px 48px rgba(24,24,27,.18)',
      padding: '24px',
      fontFamily: 'inherit',
      color: '#18181b',
    });

    const meta =
      sampleCount > 0
        ? `<div style="font-size:13px;color:#71717a;margin-bottom:16px;">예전 답글 ${sampleCount}개를 참고해 새 말투를 만들었어요.</div>`
        : '';

    const currentBlock = showCurrent
      ? `<div style="margin-bottom:14px;">
        <div style="font-size:13px;font-weight:600;color:#3f3f46;margin-bottom:6px;">현재 · ${escapeStyleConfirmHtml(currentLabel)}</div>
        <pre class="ss-style-preview ss-style-preview-current" style="margin:0;padding:12px 14px;background:#fafafa;border:1px solid #f0f0f2;border-radius:10px;font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-word;max-height:140px;overflow:auto;"></pre>
      </div>`
      : '';

    const keepLabel = showCurrent ? '지금 말투 유지' : '취소';

    card.innerHTML = `
      <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;letter-spacing:-0.02em;">${escapeStyleConfirmHtml(title)}</h2>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#71717a;">${escapeStyleConfirmHtml(subtitle)}</p>
      ${meta}
      ${currentBlock}
      <div style="margin-bottom:20px;">
        <div style="font-size:13px;font-weight:600;color:#067a3a;margin-bottom:6px;">새 말투 지침</div>
        <div style="font-size:12px;color:#71717a;margin-bottom:8px;">비슷한 의미끼리 묶여 있어요. 수정·삭제하거나 새 지침을 추가한 뒤 저장하세요.</div>
        <div class="ss-style-guideline-host"></div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
        <button type="button" data-action="keep" style="height:44px;padding:0 18px;border:0;border-radius:10px;background:#fff;box-shadow:0 1px 2px rgba(24,24,27,.04),0 0 0 1px rgba(24,24,27,.1);color:#3f3f46;font:inherit;font-weight:600;cursor:pointer;">${escapeStyleConfirmHtml(keepLabel)}</button>
        <button type="button" data-action="apply" style="height:44px;padding:0 20px;border:none;border-radius:10px;background:#03c75a;color:#fff;font:inherit;font-weight:700;cursor:pointer;">이 말투 저장</button>
      </div>
    `;

    if (showCurrent) {
      card.querySelector('.ss-style-preview-current').textContent = truncateStylePreview(currentPrompt, 1200);
    }

    const host = card.querySelector('.ss-style-guideline-host');
    const editor =
      typeof mountGuidelineItemsEditor === 'function'
        ? mountGuidelineItemsEditor(host, {
            text: newPrompt,
            emptyText: '지침이 없습니다. + 지침 추가로 넣어 주세요.',
          })
        : null;

    if (!editor) {
      const fallback = document.createElement('textarea');
      fallback.className = 'ss-style-preview-new';
      fallback.rows = 12;
      Object.assign(fallback.style, {
        display: 'block',
        width: '100%',
        boxSizing: 'border-box',
        margin: '0',
        padding: '12px 14px',
        background: '#eff6ff',
        border: '1px solid #bfdbfe',
        borderRadius: '10px',
        fontSize: '12px',
        lineHeight: '1.55',
        fontFamily: 'inherit',
        resize: 'vertical',
        minHeight: '180px',
      });
      fallback.value = String(newPrompt || '').trim();
      host.appendChild(fallback);
    }

    function close(result) {
      overlay.remove();
      document.removeEventListener('keydown', onKeyDown);
      resolve(result);
    }

    function dismiss() {
      close(showCurrent ? 'keep' : 'cancel');
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') dismiss();
    }

    function tryApply() {
      const editedPrompt = editor
        ? editor.getSerialized()
        : String(host.querySelector('textarea')?.value || '').trim();
      close({ choice: 'apply', prompt: editedPrompt });
    }

    card.querySelector('[data-action="keep"]').addEventListener('click', dismiss);
    card.querySelector('[data-action="apply"]').addEventListener('click', tryApply);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) dismiss();
    });
    document.addEventListener('keydown', onKeyDown);

    overlay.appendChild(card);
    document.body.appendChild(overlay);
  });
}

function escapeStyleConfirmHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function confirmAndApplyLearnedStyle(settings, context, response, extraSettingsPatch = {}) {
  const snapshot = getConfiguredStyleSnapshot(settings, context);
  const choice = await showStyleApplyConfirm({
    title: snapshot.configured ? '새 말투로 바꿀까요?' : '만든 말투 확인',
    subtitle: snapshot.configured
      ? '지금 쓰는 말투가 있어요. 아래 지침을 고친 뒤 저장할지 선택하세요.'
      : 'AI가 만든 말투입니다. 마음에 들면 저장, 고치고 싶으면 항목별로 수정하세요.',
    currentLabel: snapshot.label,
    currentPrompt: snapshot.prompt,
    newPrompt: response.prompt,
    sampleCount: response.sampleCount || 0,
    showCurrent: snapshot.configured,
  });

  if (choice === 'keep' || choice === 'cancel' || choice?.choice !== 'apply') {
    return { applied: false, choice: choice === 'keep' ? 'keep' : 'cancel' };
  }

  const promptToApply = String(choice.prompt || '').trim();
  if (!promptToApply) {
    return {
      applied: true,
      cleared: true,
      choice: 'apply',
      patch: clearLearnedStyleSettingsPatch(settings, context, extraSettingsPatch),
    };
  }

  return {
    applied: true,
    choice: 'apply',
    patch: buildLearnedStyleSettingsPatch(
      settings,
      context,
      { ...response, prompt: promptToApply },
      extraSettingsPatch
    ),
  };
}
