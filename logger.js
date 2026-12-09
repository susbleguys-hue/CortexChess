document.addEventListener('DOMContentLoaded', () => {
  const logsEl = document.getElementById('logs');

  function appendLog(text) {
    const div = document.createElement('div');
    if (text.includes('[Engine]')) div.className = 'native';
    else if (text.includes('[Chess Helper]')) div.className = 'page';
    else if (text.includes('WARNING') || text.includes('⚠️')) div.className = 'warn';
    else if (text.includes('ERROR') || text.includes('❌')) div.className = 'err';
    else div.className = 'bg';

    div.textContent = text;
    logsEl.appendChild(div);
    logsEl.scrollTop = logsEl.scrollHeight;
  }

  chrome.runtime.sendMessage({ type: 'get_logs' }, (res) => {
    if (res && res.logs) {
      res.logs.forEach(appendLog);
    }
  });

  chrome.runtime.onMessage.addListener((m) => {
    if (m.type === 'new_log') {
      appendLog(m.text);
    }
  });

  document.getElementById('clear').addEventListener('click', () => {
    logsEl.innerHTML = '';
    chrome.runtime.sendMessage({ type: 'clear_logs' });
  });

  document.getElementById('copy').addEventListener('click', () => {
    const text = logsEl.innerText;
    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById('copy');
      const original = btn.innerText;
      btn.innerText = 'Copied!';
      setTimeout(() => btn.innerText = original, 2000);
    });
  });
});
