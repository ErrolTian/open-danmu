(() => {
  'use strict';

  if (window.__OPENDANMU_LOADED__) return;
  window.__OPENDANMU_LOADED__ = true;

  const DEFAULT_SERVER_URL = 'https://opendanmu-api.opendanmu.workers.dev';

  // Built-in fast mapping for popular US TV shows -> TMDB TV IDs
  const KNOWN_SHOWS = [
    { tmdbId: 2316, patterns: [/the[\s._-]*office/i, /办公室/] },
    { tmdbId: 1396, patterns: [/breaking[\s._-]*bad/i, /绝命毒师/] },
    { tmdbId: 60059, patterns: [/better[\s._-]*call[\s._-]*saul/i, /风骚律师/] },
    { tmdbId: 1668, patterns: [/\bfriends\b/i, /老友记/, /六人行/] },
    { tmdbId: 1421, patterns: [/modern[\s._-]*family/i, /摩登家庭/] },
    { tmdbId: 1399, patterns: [/game[\s._-]*of[\s._-]*thrones/i, /权力的游戏/, /权游/] },
    { tmdbId: 1418, patterns: [/big[\s._-]*bang[\s._-]*theory/i, /生活大爆炸/] },
    { tmdbId: 60573, patterns: [/silicon[\s._-]*valley/i, /硅谷/] },
    { tmdbId: 76331, patterns: [/succession/i, /继承之战/] },
    { tmdbId: 95396, patterns: [/severance/i, /人生切割术/] },
    { tmdbId: 60625, patterns: [/rick[\s._-]*and[\s._-]*morty/i, /瑞克和莫蒂/] },
    { tmdbId: 66732, patterns: [/stranger[\s._-]*things/i, /怪奇物语/] },
  ];

  const state = {
    video: null,
    stageEl: null,
    triviaStackEl: null,
    dockEl: null,
    panelEl: null,
    toastEl: null,
    statusEl: null,
    offsetEl: null,
    episodeInputEl: null,
    syncBadgeEl: null,

    danmakuEnabled: true,
    triviaEnabled: true,
    offsetSeconds: 0,
    serverUrl: DEFAULT_SERVER_URL,
    syncStatus: '未连接',

    // Canonical data for current episode
    episodeId: '',
    episodeTitle: '',
    comments: [], // { id, time, text, color?, isSelf? }
    trivia: [],   // { id, time, duration?, category, title, content }

    // Playback tracking
    lastCheckedTime: -1,
    firedCommentIds: new Set(),
    firedTriviaIds: new Set(),
    activeAnimations: new Set(),
    laneBusyUntil: new Array(10).fill(0),
    activeTriviaCards: new Map(),
  };

  /* -------------------- Utilities -------------------- */
  function showToast(msg, duration = 3400) {
    if (!state.toastEl) return;
    state.toastEl.textContent = msg;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      if (state.toastEl) state.toastEl.textContent = '';
    }, duration);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getCleanPageTitle() {
    // Try common Quark player title elements first, fallback to document.title
    const candidates = [
      document.querySelector('[class*="video-title"]')?.textContent,
      document.querySelector('[class*="file-name"]')?.textContent,
      document.title,
    ];
    for (const raw of candidates) {
      const cleaned = (raw || '').replace(/\s*[-–|]\s*夸克网盘.*$/i, '').trim();
      if (cleaned && cleaned !== '夸克网盘') return cleaned;
    }
    return '';
  }

  function inferEpisodeId(rawTitle) {
    const text = (rawTitle || '').trim();
    if (!text) return 'tmdb:2316:s01:e01';

    // Extract Season & Episode
    let season = 1;
    let episode = 1;
    const seMatch =
      text.match(/S(\d{1,2})[\s._-]*E(\d{1,3})/i) ||
      text.match(/(\d{1,2})x(\d{1,3})/i) ||
      text.match(/第\s*(\d{1,2})\s*季.*?第\s*(\d{1,3})\s*[集话]/);
    if (seMatch) {
      season = parseInt(seMatch[1], 10);
      episode = parseInt(seMatch[2], 10);
    } else {
      const epOnly = text.match(/(?:EP?|第)\s*(\d{1,3})\s*[集话]?/i);
      if (epOnly) episode = parseInt(epOnly[1], 10);
    }

    // Match known US shows -> TMDB ID
    for (const show of KNOWN_SHOWS) {
      if (show.patterns.some((re) => re.test(text))) {
        return `tmdb:${show.tmdbId}:s${pad2(season)}:e${pad2(episode)}`;
      }
    }

    // Fallback: deterministic custom slug
    const slug = text
      .replace(/S\d{1,2}[\s._-]*E\d{1,3}.*$/i, '')
      .replace(/\.(mp4|mkv|avi|mov|flv|webm)$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32);

    return `custom:${slug || 'unknown'}:s${pad2(season)}:e${pad2(episode)}`;
  }

  function getFileStorageKey() {
    const raw = getCleanPageTitle() || location.pathname;
    return `od_file_${raw.slice(0, 120)}`;
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(keys, (res) => resolve(res || {}));
      } else {
        const res = {};
        (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
          try {
            res[k] = JSON.parse(localStorage.getItem(k));
          } catch (_) {
            res[k] = null;
          }
        });
        resolve(res);
      }
    });
  }

  function storageSet(obj) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(obj, resolve);
      } else {
        Object.entries(obj).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
        resolve();
      }
    });
  }

  async function refreshConfig() {
    const cfg = await storageGet(['od_server_url']);
    state.serverUrl = (cfg.od_server_url || DEFAULT_SERVER_URL).replace(/\/+$/, '');
  }

  async function saveLocalCache() {
    const fileKey = getFileStorageKey();
    await storageSet({
      [fileKey]: {
        episodeId: state.episodeId,
        episodeTitle: state.episodeTitle,
        offsetSeconds: state.offsetSeconds,
        comments: state.comments,
        trivia: state.trivia,
        updatedAt: Date.now(),
      },
    });
  }

  async function loadLocalCache() {
    const fileKey = getFileStorageKey();
    const res = await storageGet([fileKey]);
    const saved = res[fileKey];
    if (saved) {
      if (saved.episodeId) state.episodeId = saved.episodeId;
      if (saved.episodeTitle) state.episodeTitle = saved.episodeTitle;
      state.offsetSeconds = Number(saved.offsetSeconds || 0);
      if (Array.isArray(saved.comments)) state.comments = saved.comments;
      if (Array.isArray(saved.trivia)) state.trivia = saved.trivia;
    }
  }

  /* -------------------- Online Cloud Sync (Cloudflare Workers + D1) -------------------- */
  async function syncFromServer(silent = false) {
    await refreshConfig();
    if (!state.serverUrl || !state.episodeId) return;

    state.syncStatus = '同步中...';
    updateStatusDisplay();

    try {
      const resp = await fetch(
        `${state.serverUrl}/v1/episodes/${encodeURIComponent(state.episodeId)}`
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();

      // Merge remote comments with any local-only comments by id
      const remoteComments = Array.isArray(data.comments) ? data.comments : [];
      const remoteTrivia = Array.isArray(data.trivia) ? data.trivia : [];

      state.comments = remoteComments.sort((a, b) => a.time - b.time);
      state.trivia = remoteTrivia.sort((a, b) => a.time - b.time);
      if (data.title) state.episodeTitle = data.title;

      state.syncStatus = '云端已同步';
      resetPlaybackTrackers();
      await saveLocalCache();
      updateStatusDisplay();

      if (!silent) {
        showToast(
          `云端同步完成：${state.comments.length} 条弹幕 · ${state.trivia.length} 条 AI 科普`
        );
      }
    } catch (err) {
      console.warn('[OpenDanmu] Cloud sync failed, using local cache:', err.message);
      state.syncStatus = '离线模式';
      updateStatusDisplay();
      if (!silent) {
        showToast(`云端连接失败（已用本地缓存）: ${err.message}`, 4500);
      }
    }
  }

  async function postCommentToServer(comment) {
    await refreshConfig();
    if (!state.serverUrl || !state.episodeId) return false;
    try {
      const resp = await fetch(
        `${state.serverUrl}/v1/episodes/${encodeURIComponent(state.episodeId)}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            time: comment.time,
            text: comment.text,
            color: comment.color || '#ffffff',
            episodeTitle: state.episodeTitle || getCleanPageTitle(),
          }),
        }
      );
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${resp.status}`);
      }
      const data = await resp.json();
      if (data?.comment?.id) {
        comment.id = data.comment.id;
      }
      state.syncStatus = '云端已同步';
      updateStatusDisplay();
      return true;
    } catch (err) {
      console.warn('[OpenDanmu] Post comment failed:', err.message);
      showToast(`已本地显示，云端上传失败: ${err.message}`, 4000);
      return false;
    }
  }

  async function shareTriviaToServer() {
    await refreshConfig();
    if (!state.trivia.length) {
      showToast('当前没有可共享的 AI 科普卡片，请先上传 .srt 生成');
      return;
    }
    showToast('正在共享 AI 科普卡片到云端...', 8000);
    try {
      const resp = await fetch(
        `${state.serverUrl}/v1/episodes/${encodeURIComponent(state.episodeId)}/trivia`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            episodeTitle: state.episodeTitle || getCleanPageTitle(),
            trivia: state.trivia,
          }),
        }
      );
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${resp.status}`);
      }
      const data = await resp.json();
      showToast(`共享成功！已上传 ${data.inserted} 条 AI 科普，全网看本集的用户均可免费看到`, 5000);
    } catch (err) {
      showToast(`共享失败: ${err.message}`, 5000);
    }
  }

  /* -------------------- Video Detection & Stage Mounting -------------------- */
  function findBestVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    if (!videos.length) return null;
    let best = null;
    let bestArea = -1;
    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area > bestArea) {
        bestArea = area;
        best = v;
      }
    }
    return best;
  }

  function ensureStageMounted() {
    if (!state.video) return;

    const fsEl = document.fullscreenElement;
    const host = fsEl || state.video.parentElement || document.body;

    if (!state.stageEl) {
      const stage = document.createElement('div');
      stage.id = 'opendanmu-stage';

      const triviaStack = document.createElement('div');
      triviaStack.id = 'opendanmu-trivia-stack';
      stage.appendChild(triviaStack);

      state.stageEl = stage;
      state.triviaStackEl = triviaStack;
    }

    if (host && state.stageEl.parentElement !== host) {
      const style = window.getComputedStyle(host);
      if (style.position === 'static') {
        host.style.position = 'relative';
      }
      host.appendChild(state.stageEl);
    }

    const dockHost = fsEl || document.body;
    if (state.dockEl && state.dockEl.parentElement !== dockHost) {
      dockHost.appendChild(state.dockEl);
    }
  }

  async function bindVideo(video) {
    if (state.video === video) return;
    if (state.video) {
      state.video.removeEventListener('timeupdate', onTimeUpdate);
      state.video.removeEventListener('seeked', onSeeked);
      state.video.removeEventListener('pause', onPause);
      state.video.removeEventListener('play', onPlay);
    }

    state.video = video;
    resetPlaybackTrackers();
    ensureStageMounted();

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('pause', onPause);
    video.addEventListener('play', onPlay);

    const detectedTitle = getCleanPageTitle();
    state.episodeTitle = detectedTitle;
    state.episodeId = inferEpisodeId(detectedTitle);

    await loadLocalCache();
    if (state.episodeInputEl) state.episodeInputEl.value = state.episodeId;
    updateOffsetDisplay();
    updateStatusDisplay();

    // Auto-sync from cloud server
    await syncFromServer(true);
  }

  /* -------------------- Danmaku & AI Trivia Renderer -------------------- */
  function clearStage() {
    state.activeAnimations.forEach((anim) => {
      try { anim.cancel(); } catch (_) {}
    });
    state.activeAnimations.clear();
    if (state.stageEl) {
      state.stageEl.querySelectorAll('.opendanmu-bullet').forEach((el) => el.remove());
    }
    state.activeTriviaCards.forEach(({ el, timer }) => {
      clearTimeout(timer);
      el.remove();
    });
    state.activeTriviaCards.clear();
    state.laneBusyUntil.fill(0);
  }

  function resetPlaybackTrackers() {
    clearStage();
    state.firedCommentIds.clear();
    state.firedTriviaIds.clear();
    state.lastCheckedTime = -1;
  }

  function pickLane() {
    const now = performance.now();
    for (let i = 0; i < state.laneBusyUntil.length; i++) {
      if (state.laneBusyUntil[i] <= now) return i;
    }
    let minIdx = 0;
    for (let i = 1; i < state.laneBusyUntil.length; i++) {
      if (state.laneBusyUntil[i] < state.laneBusyUntil[minIdx]) minIdx = i;
    }
    return minIdx;
  }

  function spawnBullet(item) {
    if (!state.danmakuEnabled || !state.stageEl) return;
    const stageWidth = state.stageEl.clientWidth || 800;
    const lane = pickLane();
    const topPx = 22 + lane * 34;

    const el = document.createElement('div');
    el.className = `opendanmu-bullet${item.isSelf ? ' is-self' : ''}`;
    el.textContent = item.text;
    el.style.top = `${topPx}px`;
    if (item.color) el.style.color = item.color;

    state.stageEl.appendChild(el);
    const bulletWidth = el.offsetWidth || 160;
    const totalDistance = stageWidth + bulletWidth + 40;
    const durationMs = Math.max(6500, Math.min(11500, (totalDistance / 135) * 1000));

    state.laneBusyUntil[lane] = performance.now() + Math.max(1200, (bulletWidth / 135) * 1000 + 600);

    const anim = el.animate(
      [
        { transform: 'translateX(0px)' },
        { transform: `translateX(-${totalDistance}px)` },
      ],
      {
        duration: durationMs,
        easing: 'linear',
        fill: 'forwards',
      }
    );

    if (state.video && state.video.paused) anim.pause();

    state.activeAnimations.add(anim);
    anim.onfinish = () => {
      state.activeAnimations.delete(anim);
      el.remove();
    };
  }

  function spawnTriviaCard(item) {
    if (!state.triviaEnabled || !state.triviaStackEl) return;

    if (state.activeTriviaCards.size >= 2) {
      const oldestKey = state.activeTriviaCards.keys().next().value;
      removeTriviaCard(oldestKey);
    }

    const card = document.createElement('div');
    card.className = 'opendanmu-trivia-card';
    card.innerHTML = `
      <div class="opendanmu-trivia-header">
        <span class="opendanmu-trivia-badge"></span>
        <span class="opendanmu-trivia-title"></span>
      </div>
      <div class="opendanmu-trivia-body"></div>
    `;
    card.querySelector('.opendanmu-trivia-badge').textContent = item.category || 'AI 科普';
    card.querySelector('.opendanmu-trivia-title').textContent = item.title || '彩蛋提示';
    card.querySelector('.opendanmu-trivia-body').textContent = item.content || '';

    state.triviaStackEl.appendChild(card);

    const durationMs = (item.duration || 8) * 1000;
    const timer = setTimeout(() => removeTriviaCard(item.id), durationMs);
    state.activeTriviaCards.set(item.id, { el: card, timer });
  }

  function removeTriviaCard(id) {
    const entry = state.activeTriviaCards.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    state.activeTriviaCards.delete(id);
    entry.el.classList.add('is-leaving');
    setTimeout(() => entry.el.remove(), 350);
  }

  function onTimeUpdate() {
    if (!state.video || state.video.paused) return;
    const effectiveTime = state.video.currentTime + state.offsetSeconds;

    if (state.lastCheckedTime >= 0 && Math.abs(effectiveTime - state.lastCheckedTime) > 2.5) {
      resetPlaybackTrackers();
    }

    const windowStart = state.lastCheckedTime >= 0 ? state.lastCheckedTime : effectiveTime - 0.5;
    const windowEnd = effectiveTime;
    state.lastCheckedTime = effectiveTime;

    if (state.danmakuEnabled) {
      for (const c of state.comments) {
        if (c.time >= windowStart && c.time <= windowEnd && !state.firedCommentIds.has(c.id)) {
          state.firedCommentIds.add(c.id);
          spawnBullet(c);
        }
      }
    }

    if (state.triviaEnabled) {
      for (const t of state.trivia) {
        if (t.time >= windowStart && t.time <= windowEnd && !state.firedTriviaIds.has(t.id)) {
          state.firedTriviaIds.add(t.id);
          spawnTriviaCard(t);
        }
      }
    }
  }

  function onSeeked() {
    resetPlaybackTrackers();
  }

  function onPause() {
    state.activeAnimations.forEach((anim) => anim.pause());
  }

  function onPlay() {
    state.activeAnimations.forEach((anim) => anim.play());
  }

  /* -------------------- Data Import / Export / AI SRT -------------------- */
  function parseBilibiliXml(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const nodes = Array.from(doc.querySelectorAll('d'));
    return nodes
      .map((node, idx) => {
        const p = (node.getAttribute('p') || '').split(',');
        const time = parseFloat(p[0]);
        const text = (node.textContent || '').trim();
        if (Number.isNaN(time) || !text) return null;
        return { id: `xml_${idx}_${Date.now()}`, time, text };
      })
      .filter(Boolean)
      .sort((a, b) => a.time - b.time);
  }

  function parseSrt(srtText) {
    const blocks = srtText.replace(/\r/g, '').trim().split(/\n\n+/);
    const items = [];
    for (const block of blocks) {
      const lines = block.split('\n');
      const timeLine = lines.find((l) => l.includes('-->'));
      if (!timeLine) continue;
      const match = timeLine.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
      if (!match) continue;
      const sec =
        parseInt(match[1], 10) * 3600 +
        parseInt(match[2], 10) * 60 +
        parseInt(match[3], 10) +
        parseInt(match[4], 10) / 1000;
      const textStart = lines.indexOf(timeLine) + 1;
      const text = lines
        .slice(textStart)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (text) items.push({ time: Math.round(sec), text });
    }
    return items;
  }

  async function generateAiTriviaFromSrt(srtText, showHint) {
    const cfg = await storageGet(['od_api_base', 'od_api_key', 'od_api_model']);
    const apiBase = (cfg.od_api_base || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
    const apiKey = (cfg.od_api_key || '').trim();
    const model = (cfg.od_api_model || 'deepseek-chat').trim();

    if (!apiKey) {
      showToast('请先点击浏览器右上角 OpenDanmu 图标配置 AI API Key', 5000);
      return;
    }

    const cues = parseSrt(srtText);
    if (!cues.length) {
      showToast('未能从字幕文件中解析出有效时间轴');
      return;
    }

    const condensed = cues
      .slice(0, 220)
      .map((c) => `[${c.time}s] ${c.text}`)
      .join('\n');

    showToast(`正在调用 ${model} 生成 AI 科普/彩蛋...`, 15000);

    const prompt = `你是一位资深美剧文化专家（尤其熟悉《The Office》等经典美剧）。
下面是一集美剧的字幕时间轴（秒数 + 台词），剧集信息：${showHint || state.episodeTitle || state.episodeId}。
请挑选 10 到 15 个最有价值的时间点，生成「AI 伴看科普/彩蛋卡片」，涵盖：
1. 美式文化梗、职场潜台词、名人/历史典故；
2. 地道英语俚语或双关笑点（解释为什么好笑）；
3. 人物性格伏笔或拍摄幕后彩蛋。

严格只返回一个 JSON 数组（不要 markdown 代码块，不要额外解释），每项格式：
{"time": 整数秒, "duration": 8, "category": "文化梗|俚语笑点|彩蛋|人物", "title": "简短标题(10字内)", "content": "精炼有趣的中文解释(35-70字)"}

字幕如下：
${condensed}`;

    try {
      const resp = await fetch(`${apiBase}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.7,
          messages: [
            { role: 'system', content: '你只输出合法的 JSON 数组。' },
            { role: 'user', content: prompt },
          ],
        }),
      });

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 120)}`);
      }

      const data = await resp.json();
      const rawContent = data?.choices?.[0]?.message?.content || '';
      const jsonMatch = rawContent.match(/\[[\s\S]*\]/);
      if (!jsonMatch) throw new Error('模型未返回有效 JSON 数组');

      const parsed = JSON.parse(jsonMatch[0]);
      const normalized = parsed
        .filter((x) => typeof x.time === 'number' && x.content)
        .map((x, idx) => ({
          id: `ai_${idx}_${Date.now()}`,
          time: x.time,
          duration: x.duration || 8,
          category: x.category || 'AI 科普',
          title: x.title || '美剧梗解析',
          content: x.content,
        }));

      state.trivia = normalized;
      resetPlaybackTrackers();
      await saveLocalCache();
      updateStatusDisplay();
      showToast(`生成成功（${normalized.length} 条）！可点击「共享到云端」造福其他观众`, 5500);
    } catch (err) {
      console.error('[OpenDanmu] AI generate failed:', err);
      showToast(`AI 生成失败: ${err.message}`, 6000);
    }
  }

  async function loadSamplePack() {
    try {
      const url = chrome.runtime.getURL('samples/the_office_s01e01.json');
      const resp = await fetch(url);
      const data = await resp.json();
      state.episodeId = 'tmdb:2316:s01:e01';
      state.episodeTitle = data.title || 'The Office S01E01';
      if (state.episodeInputEl) state.episodeInputEl.value = state.episodeId;
      state.comments = (data.comments || []).map((c, i) => ({
        id: c.id || `sample_c_${i}`,
        ...c,
      }));
      state.trivia = (data.trivia || []).map((t, i) => ({
        id: t.id || `sample_t_${i}`,
        ...t,
      }));
      resetPlaybackTrackers();
      await saveLocalCache();
      updateStatusDisplay();
      showToast(`已加载本地《The Office S01E01》样板间`, 4000);
    } catch (err) {
      showToast('加载样板间失败');
    }
  }

  function exportJsonPack() {
    const payload = {
      schema: 'opendanmu/v0.2',
      episodeId: state.episodeId,
      title: state.episodeTitle || document.title,
      offsetSeconds: state.offsetSeconds,
      exportedAt: new Date().toISOString(),
      comments: state.comments,
      trivia: state.trivia,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(state.episodeId || 'opendanmu_pack').replace(/[^\w-]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 弹幕包');
  }

  /* -------------------- Floating Control UI -------------------- */
  function updateOffsetDisplay() {
    if (!state.offsetEl) return;
    const sign = state.offsetSeconds > 0 ? '+' : '';
    state.offsetEl.textContent = `${sign}${state.offsetSeconds.toFixed(1)}s`;
  }

  function updateStatusDisplay() {
    if (!state.statusEl) return;
    const vidText = state.video ? state.syncStatus : '等待视频';
    state.statusEl.textContent = `${vidText} · 弹幕 ${state.comments.length} · 科普 ${state.trivia.length}`;
  }

  function buildDockUI() {
    if (document.getElementById('opendanmu-dock')) return;

    const dock = document.createElement('div');
    dock.id = 'opendanmu-dock';
    dock.innerHTML = `
      <div id="opendanmu-panel">
        <div class="od-header">
          <div class="od-title">OpenDanmu v0.2</div>
          <div class="od-status" id="od-status">初始化中...</div>
        </div>

        <div class="od-input-row">
          <input class="od-input" id="od-episode-id" type="text" placeholder="tmdb:2316:s01:e01" title="跨平台统一剧集 ID" />
          <button class="od-btn is-primary" id="od-sync-btn">云端同步</button>
        </div>

        <div class="od-row">
          <span>显示图层</span>
          <div class="od-btn-group">
            <button class="od-btn is-active" id="od-toggle-dm">吐槽弹幕: 开</button>
            <button class="od-btn is-active" id="od-toggle-ai">AI 科普: 开</button>
          </div>
        </div>

        <div class="od-row">
          <span>时间轴微调 (<strong id="od-offset-val">0.0s</strong>)</span>
          <div class="od-btn-group">
            <button class="od-btn" data-offset="-5">-5s</button>
            <button class="od-btn" data-offset="-0.5">-0.5s</button>
            <button class="od-btn" data-offset="0">归零</button>
            <button class="od-btn" data-offset="0.5">+0.5s</button>
            <button class="od-btn" data-offset="5">+5s</button>
          </div>
        </div>

        <div class="od-input-row">
          <input class="od-input" id="od-send-input" type="text" placeholder="发弹幕并同步到全网 (回车)..." />
          <button class="od-btn is-primary" id="od-send-btn">发送</button>
        </div>

        <div class="od-divider"></div>

        <div class="od-row">
          <span>AI 科普生成与共享</span>
          <div class="od-btn-group">
            <button class="od-btn is-primary" id="od-ai-srt-btn">上传 .srt</button>
            <button class="od-btn" id="od-share-trivia-btn">共享到云端</button>
          </div>
        </div>

        <div class="od-row">
          <span>本地工具</span>
          <div class="od-btn-group">
            <button class="od-btn" id="od-load-sample">The Office 样板</button>
            <button class="od-btn" id="od-import-btn">导入</button>
            <button class="od-btn" id="od-export-btn">导出</button>
          </div>
        </div>

        <div class="od-toast" id="od-toast"></div>
        <input type="file" id="od-file-import" accept=".json,.xml" style="display:none" />
        <input type="file" id="od-file-srt" accept=".srt,.txt" style="display:none" />
      </div>

      <button id="opendanmu-fab" title="打开 OpenDanmu 控制面板">
        <span class="dot"></span>
        <span>弹幕</span>
      </button>
    `;

    document.body.appendChild(dock);
    state.dockEl = dock;
    state.panelEl = dock.querySelector('#opendanmu-panel');
    state.statusEl = dock.querySelector('#od-status');
    state.toastEl = dock.querySelector('#od-toast');
    state.offsetEl = dock.querySelector('#od-offset-val');
    state.episodeInputEl = dock.querySelector('#od-episode-id');

    dock.querySelector('#opendanmu-fab').addEventListener('click', () => {
      state.panelEl.classList.toggle('is-open');
    });

    // Bind & Sync Episode ID
    const syncAction = async () => {
      const val = state.episodeInputEl.value.trim().toLowerCase();
      if (!val) return;
      state.episodeId = val;
      await saveLocalCache();
      await syncFromServer(false);
    };
    dock.querySelector('#od-sync-btn').addEventListener('click', syncAction);
    state.episodeInputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') syncAction();
    });

    // Toggle layers
    const btnDm = dock.querySelector('#od-toggle-dm');
    btnDm.addEventListener('click', () => {
      state.danmakuEnabled = !state.danmakuEnabled;
      btnDm.textContent = `吐槽弹幕: ${state.danmakuEnabled ? '开' : '关'}`;
      btnDm.classList.toggle('is-active', state.danmakuEnabled);
      if (!state.danmakuEnabled) {
        state.stageEl?.querySelectorAll('.opendanmu-bullet').forEach((el) => el.remove());
      }
    });

    const btnAi = dock.querySelector('#od-toggle-ai');
    btnAi.addEventListener('click', () => {
      state.triviaEnabled = !state.triviaEnabled;
      btnAi.textContent = `AI 科普: ${state.triviaEnabled ? '开' : '关'}`;
      btnAi.classList.toggle('is-active', state.triviaEnabled);
      if (!state.triviaEnabled) {
        state.activeTriviaCards.forEach((_, id) => removeTriviaCard(id));
      }
    });

    // Offset buttons
    dock.querySelectorAll('[data-offset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const delta = parseFloat(btn.getAttribute('data-offset'));
        state.offsetSeconds = delta === 0 ? 0 : Number((state.offsetSeconds + delta).toFixed(1));
        updateOffsetDisplay();
        resetPlaybackTrackers();
        await saveLocalCache();
        showToast(`时间轴偏移已调整为 ${state.offsetSeconds}s`);
      });
    });

    // Send danmaku (local + cloud sync)
    const input = dock.querySelector('#od-send-input');
    const sendFn = async () => {
      const text = input.value.trim();
      if (!text) return;
      if (!state.video) {
        showToast('未检测到正在播放的视频');
        return;
      }
      const time = Math.max(0, Number((state.video.currentTime + state.offsetSeconds).toFixed(2)));
      const item = {
        id: `self_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        time,
        text,
        color: '#ffffff',
        isSelf: true,
      };
      state.comments.push(item);
      state.comments.sort((a, b) => a.time - b.time);
      state.firedCommentIds.add(item.id);
      spawnBullet(item);
      input.value = '';
      updateStatusDisplay();

      const synced = await postCommentToServer(item);
      await saveLocalCache();
      if (synced) {
        showToast(`已发送并同步到云端 (${formatTime(time)})`);
      }
    };

    dock.querySelector('#od-send-btn').addEventListener('click', sendFn);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') sendFn();
    });

    // Share AI trivia to cloud
    dock.querySelector('#od-share-trivia-btn').addEventListener('click', shareTriviaToServer);

    // Local tools
    dock.querySelector('#od-load-sample').addEventListener('click', loadSamplePack);
    dock.querySelector('#od-export-btn').addEventListener('click', exportJsonPack);

    const importInput = dock.querySelector('#od-file-import');
    dock.querySelector('#od-import-btn').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      try {
        if (file.name.toLowerCase().endsWith('.xml')) {
          state.comments = parseBilibiliXml(text);
          showToast(`已导入 XML 弹幕 ${state.comments.length} 条`);
        } else {
          const data = JSON.parse(text);
          if (data.episodeId) {
            state.episodeId = data.episodeId;
            if (state.episodeInputEl) state.episodeInputEl.value = state.episodeId;
          }
          state.episodeTitle = data.title || file.name;
          if (Array.isArray(data.comments)) state.comments = data.comments;
          if (Array.isArray(data.trivia)) state.trivia = data.trivia;
          showToast(`已导入 ${state.comments.length} 条弹幕与 ${state.trivia.length} 条 AI 科普`);
        }
        resetPlaybackTrackers();
        await saveLocalCache();
        updateStatusDisplay();
      } catch (err) {
        showToast(`文件解析失败: ${err.message}`);
      }
      importInput.value = '';
    });

    const srtInput = dock.querySelector('#od-file-srt');
    dock.querySelector('#od-ai-srt-btn').addEventListener('click', () => srtInput.click());
    srtInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      await generateAiTriviaFromSrt(text, file.name);
      srtInput.value = '';
    });
  }

  /* -------------------- Bootstrap -------------------- */
  function scan() {
    const v = findBestVideo();
    if (v && v !== state.video) {
      bindVideo(v);
    } else if (state.video) {
      ensureStageMounted();
    }
  }

  buildDockUI();
  scan();

  const observer = new MutationObserver(() => scan());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(scan, 1500);
  document.addEventListener('fullscreenchange', () => {
    setTimeout(ensureStageMounted, 100);
  });
})();
