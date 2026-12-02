const HLTV = {
  proxy: localStorage.getItem("hltv.proxy") || "",
  match: localStorage.getItem("hltv.match") || "",
  enabled: false,
  timer: null
};

function hltvStatus(text, cls) {
  const el = $("#hltvStatus");
  if (el) el.innerHTML = `<span class="${cls || ""}">${text}</span>`;
}

function renderHltv() {
  const card = $("#hltvCard");
  if (!card) return;
  card.innerHTML = `
    <h2>Авто-счёт с HLTV</h2>
    <div class="row">
      <input id="hltvProxy" placeholder="Адрес прокси (Cloudflare Worker)" style="flex:2;min-width:240px" value="${esc(HLTV.proxy)}">
      <input id="hltvMatch" placeholder="ID матча, например 2369587" value="${esc(HLTV.match)}">
      <button data-hltv="check">Проверить</button>
      <button data-hltv="toggle">${HLTV.enabled ? "Остановить" : "Авто-обновление"}</button>
    </div>
    <div class="muted" id="hltvStatus">Публичного API у HLTV нет: страница берётся через прокси, при изменении вёрстки селекторы в parseHltv нужно подправить.</div>`;
}

function parseHltv(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const num = sel => {
    const el = doc.querySelector(sel);
    return el ? parseInt(el.textContent.replace(/\D/g, ""), 10) : NaN;
  };
  const tries = [
    [".scoreboard .teamA .score", ".scoreboard .teamB .score"],
    [".team.teamA .score", ".team.teamB .score"],
    [".teamA .score", ".teamB .score"]
  ];
  for (const s of tries) {
    const a = num(s[0]), b = num(s[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) return { a: a, b: b };
  }
  return null;
}

async function hltvFetch() {
  if (!HLTV.proxy || !HLTV.match) {
    hltvStatus("Укажи адрес прокси и ID матча.", "error");
    return;
  }
  hltvStatus("Запрос к HLTV…");
  try {
    const res = await fetch(`${HLTV.proxy}?match=${encodeURIComponent(HLTV.match)}`, { cache: "no-store" });
    if (!res.ok) {
      hltvStatus(`Прокси вернул HTTP ${res.status}.`, "error");
      return;
    }
    const html = await res.text();
    if (/Just a moment|Cloudflare|Attention Required/i.test(html.slice(0, 4000))) {
      hltvStatus("HLTV показал проверку Cloudflare — запрос не прошёл.", "error");
      return;
    }
    const score = parseHltv(html);
    if (!score) {
      hltvStatus("Счёт на странице не найден — подстрой селекторы в parseHltv (js/hltv.js).", "error");
      return;
    }
    if (state.match.finished) {
      hltvStop();
      hltvStatus(`Матч завершён ${state.match.score[0]}:${state.match.score[1]}.`);
      return;
    }
    if (score.a !== state.match.score[0] || score.b !== state.match.score[1]) {
      hltvStatus(`Счёт обновлён: ${score.a}:${score.b}`);
      applyScore(score.a, score.b);
    } else {
      hltvStatus(`Без изменений: ${score.a}:${score.b}`);
    }
  } catch (err) {
    hltvStatus("Сетевая ошибка: " + err.message, "error");
  }
}

function hltvRead() {
  const p = $("#hltvProxy"), m = $("#hltvMatch");
  HLTV.proxy = p ? p.value.trim() : HLTV.proxy;
  HLTV.match = m ? (m.value.trim().match(/\d+/) || [""])[0] : HLTV.match;
  localStorage.setItem("hltv.proxy", HLTV.proxy);
  localStorage.setItem("hltv.match", HLTV.match);
}

function hltvStop() {
  if (HLTV.timer) clearInterval(HLTV.timer);
  HLTV.timer = null;
  HLTV.enabled = false;
  renderHltv();
}

function hltvToggle() {
  if (HLTV.enabled) {
    hltvStop();
    return;
  }
  HLTV.enabled = true;
  hltvFetch();
  HLTV.timer = setInterval(hltvFetch, 30000);
  renderHltv();
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-hltv]");
  if (!el) return;
  hltvRead();
  if (el.dataset.hltv === "check") hltvFetch();
  if (el.dataset.hltv === "toggle") hltvToggle();
});

renderHltv();