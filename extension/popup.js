document.addEventListener('DOMContentLoaded', () => {
  const serverInput = document.getElementById('server-url');
  const baseInput = document.getElementById('api-base');
  const modelInput = document.getElementById('api-model');
  const keyInput = document.getElementById('api-key');
  const msgEl = document.getElementById('msg');
  const connMsgEl = document.getElementById('conn-msg');

  chrome.storage.local.get(
    ['od_server_url', 'od_api_base', 'od_api_model', 'od_api_key'],
    (res) => {
      serverInput.value = res.od_server_url || 'https://opendanmu-api.opendanmu.workers.dev';
      baseInput.value = res.od_api_base || 'https://api.deepseek.com/v1';
      modelInput.value = res.od_api_model || 'deepseek-chat';
      keyInput.value = res.od_api_key || '';
    }
  );

  document.getElementById('preset-local-server').addEventListener('click', () => {
    serverInput.value = 'http://127.0.0.1:8787';
  });

  document.getElementById('test-conn-btn').addEventListener('click', async () => {
    const url = serverInput.value.trim().replace(/\/+$/, '');
    if (!url) return;
    connMsgEl.style.color = '#7dd3fc';
    connMsgEl.textContent = '正在连接...';
    try {
      const resp = await fetch(`${url}/health`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      connMsgEl.style.color = '#4ade80';
      connMsgEl.textContent = `连接成功 ✓ (v${data.version} · 已收录 ${data.episodes} 集)`;
    } catch (err) {
      connMsgEl.style.color = '#f87171';
      connMsgEl.textContent = `连接失败: ${err.message}`;
    }
  });

  document.getElementById('preset-deepseek').addEventListener('click', () => {
    baseInput.value = 'https://api.deepseek.com/v1';
    modelInput.value = 'deepseek-chat';
  });

  document.getElementById('preset-openai').addEventListener('click', () => {
    baseInput.value = 'https://api.openai.com/v1';
    modelInput.value = 'gpt-4o-mini';
  });

  document.getElementById('preset-ollama').addEventListener('click', () => {
    baseInput.value = 'http://localhost:11434/v1';
    modelInput.value = 'qwen2.5:7b';
  });

  document.getElementById('save-btn').addEventListener('click', () => {
    chrome.storage.local.set(
      {
        od_server_url: serverInput.value.trim().replace(/\/+$/, ''),
        od_api_base: baseInput.value.trim(),
        od_api_model: modelInput.value.trim(),
        od_api_key: keyInput.value.trim(),
      },
      () => {
        msgEl.textContent = '已保存到本地浏览器存储 ✓';
        setTimeout(() => (msgEl.textContent = ''), 2500);
      }
    );
  });
});
