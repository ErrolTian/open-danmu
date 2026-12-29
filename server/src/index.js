/**
 * OpenDanmu v0.3 Cloudflare Workers + D1 API
 * - Native v1 API (Chrome Extension & Web)
 * - DanDanPlay v2 Compatible API (iOS / iPadOS / Apple TV: SenPlayer, VidHub, Fileball, Forward, Emby/Jellyfin)
 * - Standard Bilibili XML Export (/v1/episodes/:episodeId/xml)
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const KNOWN_SHOWS = [
  { tmdbId: 2316, title: 'The Office (US)', patterns: [/the[\s._-]*office/i, /办公室/] },
  { tmdbId: 1396, title: 'Breaking Bad', patterns: [/breaking[\s._-]*bad/i, /绝命毒师/] },
  { tmdbId: 60059, title: 'Better Call Saul', patterns: [/better[\s._-]*call[\s._-]*saul/i, /风骚律师/] },
  { tmdbId: 1668, title: 'Friends', patterns: [/\bfriends\b/i, /老友记/, /六人行/] },
  { tmdbId: 1421, title: 'Modern Family', patterns: [/modern[\s._-]*family/i, /摩登家庭/] },
  { tmdbId: 1399, title: 'Game of Thrones', patterns: [/game[\s._-]*of[\s._-]*thrones/i, /权力的游戏/, /权游/] },
  { tmdbId: 1418, title: 'The Big Bang Theory', patterns: [/big[\s._-]*bang[\s._-]*theory/i, /生活大爆炸/] },
  { tmdbId: 60573, title: 'Silicon Valley', patterns: [/silicon[\s._-]*valley/i, /硅谷/] },
  { tmdbId: 76331, title: 'Succession', patterns: [/succession/i, /继承之战/] },
  { tmdbId: 95396, title: 'Severance', patterns: [/severance/i, /人生切割术/] },
  { tmdbId: 60625, title: 'Rick and Morty', patterns: [/rick[\s._-]*and[\s._-]*morty/i, /瑞克和莫蒂/] },
  { tmdbId: 66732, title: 'Stranger Things', patterns: [/stranger[\s._-]*things/i, /怪奇物语/] },
];

// Lightweight in-isolate rate limiter (best-effort anti-spam per worker isolate)
const ipHitMap = new Map();
const RATE_WINDOW_MS = 60_000;
const MAX_POSTS_PER_WINDOW = 15;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function xmlResponse(xmlString, status = 200) {
  return new Response(xmlString, {
    status,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function isValidEpisodeId(id) {
  return typeof id === 'string' && /^[a-z0-9:_-]{3,80}$/i.test(id);
}

function hexColorToInt(hex, fallback = 16777215) {
  if (typeof hex !== 'string') return fallback;
  const cleaned = hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  return parseInt(cleaned, 16);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Bijective mapping between canonical TMDB episodeId ("tmdb:2316:s01:e01")
 * and integer DanDanPlay episodeId (23160101) for strict Swift/iOS clients.
 */
function encodeNumericEpisodeId(canonicalId) {
  const m = String(canonicalId).match(/^tmdb:(\d+):s(\d{1,2}):e(\d{1,3})$/i);
  if (m) {
    const tmdbId = parseInt(m[1], 10);
    const s = parseInt(m[2], 10);
    const e = parseInt(m[3], 10);
    return {
      animeId: tmdbId,
      episodeId: tmdbId * 10000 + s * 100 + e,
      season: s,
      episode: e,
    };
  }
  // Stable positive 31-bit hash fallback for custom:* IDs
  let h = 0;
  for (let i = 0; i < canonicalId.length; i++) {
    h = (Math.imul(31, h) + canonicalId.charCodeAt(i)) | 0;
  }
  const num = Math.abs(h) % 90000000 + 10000000;
  return { animeId: Math.floor(num / 100), episodeId: num, season: 1, episode: 1 };
}

function resolveCanonicalEpisodeId(rawParam) {
  const raw = decodeURIComponent(rawParam || '').trim().toLowerCase();
  if (/^\d{5,12}$/.test(raw)) {
    const num = parseInt(raw, 10);
    const e = num % 100;
    const s = Math.floor(num / 100) % 100;
    const tmdbId = Math.floor(num / 10000);
    if (tmdbId > 0 && s > 0 && e > 0) {
      return `tmdb:${tmdbId}:s${pad2(s)}:e${pad2(e)}`;
    }
  }
  return raw;
}

function parseFileNameToShow(fileName) {
  const text = String(fileName || '').trim();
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

  for (const show of KNOWN_SHOWS) {
    if (show.patterns.some((re) => re.test(text))) {
      const canonicalId = `tmdb:${show.tmdbId}:s${pad2(season)}:e${pad2(episode)}`;
      return {
        matched: true,
        canonicalId,
        animeId: show.tmdbId,
        episodeId: show.tmdbId * 10000 + season * 100 + episode,
        animeTitle: show.title,
        episodeTitle: `S${pad2(season)}E${pad2(episode)}`,
      };
    }
  }
  return { matched: false, season, episode };
}

function checkRateLimit(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const now = Date.now();
  const hits = (ipHitMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (hits.length >= MAX_POSTS_PER_WINDOW) {
    return false;
  }
  hits.push(now);
  ipHitMap.set(ip, hits);
  return true;
}

async function hashAuthor(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const data = new TextEncoder().encode(`opendanmu_salt_${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function fetchEpisodeBundle(env, canonicalId) {
  const episode = await env.DB.prepare(
    'SELECT id, title, canonical_anchors FROM episodes WHERE id = ?'
  )
    .bind(canonicalId)
    .first();

  const commentsRes = await env.DB.prepare(
    `SELECT id, time_sec AS time, text, color, author_hash, created_at
     FROM comments
     WHERE episode_id = ? AND reports < 3
     ORDER BY time_sec ASC
     LIMIT 2000`
  )
    .bind(canonicalId)
    .all();

  const triviaRes = await env.DB.prepare(
    `SELECT id, time_sec AS time, duration_sec AS duration, category, title, content, source
     FROM trivia
     WHERE episode_id = ?
     ORDER BY time_sec ASC
     LIMIT 200`
  )
    .bind(canonicalId)
    .all();

  return {
    episode,
    comments: commentsRes.results || [],
    trivia: triviaRes.results || [],
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // GET /health
      if (request.method === 'GET' && path === '/health') {
        const epCount = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM episodes').first();
        return jsonResponse({
          ok: true,
          service: 'opendanmu-api',
          version: '0.3.0',
          episodes: epCount?.cnt ?? 0,
          protocols: ['opendanmu-v1', 'dandanplay-v2', 'bilibili-xml'],
        });
      }

      /* ==================== DanDanPlay v2 Compatible Layer (iOS / iPadOS / TV) ==================== */

      // POST /api/v2/match
      if (request.method === 'POST' && path === '/api/v2/match') {
        const body = await request.json().catch(() => ({}));
        const parsed = parseFileNameToShow(body?.fileName || '');
        if (!parsed.matched) {
          return jsonResponse({
            isMatched: false,
            matches: [],
            errorCode: 0,
            success: true,
            errorMessage: '',
          });
        }

        const epRow = await env.DB.prepare('SELECT title FROM episodes WHERE id = ?')
          .bind(parsed.canonicalId)
          .first();

        return jsonResponse({
          isMatched: true,
          matches: [
            {
              episodeId: parsed.episodeId,
              animeId: parsed.animeId,
              animeTitle: parsed.animeTitle,
              episodeTitle: epRow?.title || parsed.episodeTitle,
              type: 'tvseries',
              typeDescription: '美剧',
              shift: 0,
            },
          ],
          errorCode: 0,
          success: true,
          errorMessage: '',
        });
      }

      // GET /api/v2/search/episodes?anime=...&episode=...
      if (request.method === 'GET' && path === '/api/v2/search/episodes') {
        const animeQuery = (url.searchParams.get('anime') || '').trim();
        const epQuery = (url.searchParams.get('episode') || '').trim();

        const rowsRes = await env.DB.prepare(
          'SELECT id, title FROM episodes ORDER BY created_at DESC LIMIT 200'
        ).all();
        const allEps = rowsRes.results || [];

        // Match known show by keyword if provided
        const matchedShow = KNOWN_SHOWS.find((s) =>
          s.patterns.some((re) => re.test(animeQuery))
        );

        const grouped = new Map();
        for (const row of allEps) {
          const encoded = encodeNumericEpisodeId(row.id);
          const showMeta = KNOWN_SHOWS.find((s) => s.tmdbId === encoded.animeId);
          const animeTitle = showMeta?.title || row.title || row.id;

          if (animeQuery) {
            const hitTitle =
              animeTitle.toLowerCase().includes(animeQuery.toLowerCase()) ||
              (row.title || '').toLowerCase().includes(animeQuery.toLowerCase()) ||
              (matchedShow && matchedShow.tmdbId === encoded.animeId);
            if (!hitTitle) continue;
          }

          if (epQuery) {
            const num = parseInt(epQuery, 10);
            if (!Number.isNaN(num) && encoded.episode !== num) continue;
          }

          if (!grouped.has(encoded.animeId)) {
            grouped.set(encoded.animeId, {
              animeId: encoded.animeId,
              animeTitle,
              type: 'tvseries',
              typeDescription: '美剧',
              episodes: [],
            });
          }
          grouped.get(encoded.animeId).episodes.push({
            episodeId: encoded.episodeId,
            episodeTitle: row.title || `S${pad2(encoded.season)}E${pad2(encoded.episode)}`,
          });
        }

        return jsonResponse({
          hasMore: false,
          animes: Array.from(grouped.values()),
          errorCode: 0,
          success: true,
          errorMessage: '',
        });
      }

      // GET /api/v2/comment/:episodeId?withTrivia=1
      const ddpCommentMatch = path.match(/^\/api\/v2\/comment\/([^/]+)$/);
      if (request.method === 'GET' && ddpCommentMatch) {
        const canonicalId = resolveCanonicalEpisodeId(ddpCommentMatch[1]);
        if (!isValidEpisodeId(canonicalId)) {
          return jsonResponse({ count: 0, comments: [] });
        }

        const withTrivia = url.searchParams.get('withTrivia') !== '0';
        const { comments, trivia } = await fetchEpisodeBundle(env, canonicalId);

        const ddpComments = [];
        let cidCounter = 100000;

        for (const c of comments) {
          cidCounter += 1;
          const colorInt = hexColorToInt(c.color, 16777215);
          ddpComments.push({
            cid: cidCounter,
            p: `${Number(c.time).toFixed(2)},1,${colorInt},${c.author_hash || 'user'}`,
            m: c.text,
          });
        }

        if (withTrivia) {
          const triviaColorInt = hexColorToInt('#38bdf8', 3718648);
          for (const t of trivia) {
            cidCounter += 1;
            const prefix = `【AI科普·${t.category || '彩蛋'}】${t.title ? `${t.title}：` : ''}`;
            ddpComments.push({
              cid: cidCounter,
              // mode 5 = top fixed danmaku, cyan-blue highlight
              p: `${Number(t.time).toFixed(2)},5,${triviaColorInt},ai_trivia`,
              m: `${prefix}${t.content}`,
            });
          }
        }

        ddpComments.sort((a, b) => parseFloat(a.p) - parseFloat(b.p));
        return jsonResponse({
          count: ddpComments.length,
          comments: ddpComments,
        });
      }

      /* ==================== Standard Bilibili XML Export ==================== */

      // GET /v1/episodes/:episodeId/xml
      const xmlMatch = path.match(/^\/v1\/episodes\/([^/]+)\/xml$/);
      if (request.method === 'GET' && xmlMatch) {
        const canonicalId = resolveCanonicalEpisodeId(xmlMatch[1]);
        if (!isValidEpisodeId(canonicalId)) {
          return xmlResponse('<?xml version="1.0" encoding="UTF-8"?><i></i>', 400);
        }

        const withTrivia = url.searchParams.get('withTrivia') !== '0';
        const { comments, trivia } = await fetchEpisodeBundle(env, canonicalId);
        const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<i>'];

        for (const c of comments) {
          const ts = Math.floor((c.created_at || Date.now()) / 1000);
          const colorInt = hexColorToInt(c.color, 16777215);
          lines.push(
            `  <d p="${Number(c.time).toFixed(2)},1,25,${colorInt},${ts},0,${escapeXml(c.author_hash || 'user')},${escapeXml(c.id)}">${escapeXml(c.text)}</d>`
          );
        }

        if (withTrivia) {
          const triviaColorInt = hexColorToInt('#38bdf8', 3718648);
          for (const t of trivia) {
            const ts = Math.floor(Date.now() / 1000);
            const text = `【AI科普·${t.category || '彩蛋'}】${t.title ? `${t.title}：` : ''}${t.content}`;
            lines.push(
              `  <d p="${Number(t.time).toFixed(2)},5,25,${triviaColorInt},${ts},0,ai_trivia,${escapeXml(t.id)}">${escapeXml(text)}</d>`
            );
          }
        }

        lines.push('</i>');
        return xmlResponse(lines.join('\n'));
      }

      /* ==================== OpenDanmu Native v1 API ==================== */

      // GET /v1/episodes/:episodeId
      const getEpMatch = path.match(/^\/v1\/episodes\/([^/]+)$/);
      if (request.method === 'GET' && getEpMatch) {
        const episodeId = resolveCanonicalEpisodeId(getEpMatch[1]);
        if (!isValidEpisodeId(episodeId)) {
          return jsonResponse({ error: 'Invalid episodeId format' }, 400);
        }

        const { episode, comments, trivia } = await fetchEpisodeBundle(env, episodeId);
        return jsonResponse({
          episodeId,
          title: episode?.title || '',
          comments,
          trivia,
        });
      }

      // POST /v1/episodes/:episodeId/comments
      const postCommentMatch = path.match(/^\/v1\/episodes\/([^/]+)\/comments$/);
      if (request.method === 'POST' && postCommentMatch) {
        if (!checkRateLimit(request)) {
          return jsonResponse({ error: '发送太快了，请稍后再试' }, 429);
        }

        const episodeId = resolveCanonicalEpisodeId(postCommentMatch[1]);
        if (!isValidEpisodeId(episodeId)) {
          return jsonResponse({ error: 'Invalid episodeId format' }, 400);
        }

        const body = await request.json().catch(() => null);
        if (!body || typeof body.text !== 'string') {
          return jsonResponse({ error: 'Missing comment text' }, 400);
        }

        const text = body.text.trim();
        const timeSec = Number(body.time);
        const color =
          typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color)
            ? body.color
            : '#ffffff';
        const title = typeof body.episodeTitle === 'string' ? body.episodeTitle.slice(0, 120) : '';

        if (!text || text.length > 100) {
          return jsonResponse({ error: '弹幕内容需在 1~100 字之间' }, 400);
        }
        if (!Number.isFinite(timeSec) || timeSec < 0 || timeSec > 36000) {
          return jsonResponse({ error: 'Invalid timestamp' }, 400);
        }

        const now = Date.now();
        const id = `c_${now}_${crypto.randomUUID().slice(0, 8)}`;
        const authorHash = await hashAuthor(request);

        await env.DB.prepare(
          'INSERT OR IGNORE INTO episodes (id, title, created_at) VALUES (?, ?, ?)'
        )
          .bind(episodeId, title, now)
          .run();

        await env.DB.prepare(
          `INSERT INTO comments (id, episode_id, time_sec, text, color, author_hash, reports, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
        )
          .bind(id, episodeId, Number(timeSec.toFixed(2)), text, color, authorHash, now)
          .run();

        return jsonResponse(
          {
            ok: true,
            comment: { id, episodeId, time: Number(timeSec.toFixed(2)), text, color, created_at: now },
          },
          201
        );
      }

      // POST /v1/episodes/:episodeId/trivia
      const postTriviaMatch = path.match(/^\/v1\/episodes\/([^/]+)\/trivia$/);
      if (request.method === 'POST' && postTriviaMatch) {
        if (!checkRateLimit(request)) {
          return jsonResponse({ error: '提交太频繁，请稍后再试' }, 429);
        }

        const episodeId = resolveCanonicalEpisodeId(postTriviaMatch[1]);
        if (!isValidEpisodeId(episodeId)) {
          return jsonResponse({ error: 'Invalid episodeId format' }, 400);
        }

        const body = await request.json().catch(() => null);
        const items = Array.isArray(body?.trivia) ? body.trivia : null;
        if (!items || !items.length || items.length > 40) {
          return jsonResponse({ error: 'trivia 需为 1~40 条的数组' }, 400);
        }

        const now = Date.now();
        const title = typeof body.episodeTitle === 'string' ? body.episodeTitle.slice(0, 120) : '';

        await env.DB.prepare(
          'INSERT OR IGNORE INTO episodes (id, title, created_at) VALUES (?, ?, ?)'
        )
          .bind(episodeId, title, now)
          .run();

        const stmts = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const tSec = Number(item.time);
          const dur = Math.min(20, Math.max(4, parseInt(item.duration || 8, 10)));
          const cat = String(item.category || 'AI 科普').trim().slice(0, 16);
          const tTitle = String(item.title || '彩蛋提示').trim().slice(0, 40);
          const content = String(item.content || '').trim().slice(0, 240);

          if (!Number.isFinite(tSec) || tSec < 0 || !content) continue;
          const id = `t_${now}_${i}_${crypto.randomUUID().slice(0, 6)}`;
          stmts.push(
            env.DB.prepare(
              `INSERT INTO trivia (id, episode_id, time_sec, duration_sec, category, title, content, source, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(id, episodeId, Number(tSec.toFixed(1)), dur, cat, tTitle, content, 'ai_shared', now)
          );
        }

        if (!stmts.length) {
          return jsonResponse({ error: '没有有效的 AI 科普条目' }, 400);
        }

        await env.DB.batch(stmts);
        return jsonResponse({ ok: true, inserted: stmts.length }, 201);
      }

      // POST /v1/comments/:commentId/report
      const reportMatch = path.match(/^\/v1\/comments\/([^/]+)\/report$/);
      if (request.method === 'POST' && reportMatch) {
        const commentId = decodeURIComponent(reportMatch[1]);
        await env.DB.prepare('UPDATE comments SET reports = reports + 1 WHERE id = ?')
          .bind(commentId)
          .run();
        return jsonResponse({ ok: true });
      }

      return jsonResponse({ error: 'Not Found' }, 404);
    } catch (err) {
      return jsonResponse({ error: err?.message || 'Internal Server Error' }, 500);
    }
  },
};
