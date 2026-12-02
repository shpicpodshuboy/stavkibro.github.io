const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const money = n => new Intl.NumberFormat("ru-RU").format(n);
const kfmt = v => v.toFixed(2);
const num = (v, f) => { const x = parseFloat(String(v).replace(",", ".")); return Number.isFinite(x) ? x : f; };
const int = (v, f) => { const x = parseInt(v, 10); return Number.isFinite(x) ? x : f; };

let tab = "bets";
let pick = { type: "match", team: 0 };
let logLines = [];

function stateName(s) {
  return { open: "в игре", won: "выигрыш", lost: "проигрыш", refund: "возврат" }[s];
}

function arrow(now, prev) {
  if (prev === undefined || Math.abs(now - prev) < 0.005) return '<span class="flat">·</span>';
  return now > prev ? '<span class="up">▲</span>' : '<span class="down">▼</span>';
}

function log(html, cls) {
  logLines.unshift(`<div class="log-line ${cls || ""}">${html}</div>`);
  logLines = logLines.slice(0, 12);
  $("#log").innerHTML = logLines.join("");
}

function pushSettled(list) {
  const m = state.match;
  list.forEach(b => log(`#${b.id} ${esc(b.owner)} · ${b.type === "match" ? "матч" : "раунд"} ${esc(m.teams[b.team])} · ${money(b.stake)} ф. по ${kfmt(b.odds)} → ${stateName(b.state)} ${money(b.payout)} ф.`, b.state));
}

function renderClock() {
  $("#clock").textContent = clockText();
  $("#clockState").textContent = state.match.finished ? "финал" : state.match.startedAt ? "идёт" : "пауза";
}

function renderBoard() {
  const m = state.match;
  const last = state.history[state.history.length - 1];
  const p1 = roundProb(m);
  const status = m.finished
    ? `ФИНАЛ · победитель ${esc(m.teams[m.winner])}`
    : `раунд ${m.score[0] + m.score[1] + 1} · играют до ${m.target} · предел K ${kfmt(m.maxMatch)}`;
  const cell = (team, prevK, prevR) => {
    const lock = isLocked(m, team, "match");
    return `<div class="odd ${lock ? "locked" : ""}">
      <div class="odd-team">${esc(m.teams[team])}</div>
      <div class="odd-row"><span class="label">матч</span><span class="value">${kfmt(kOf(m, team, "match"))}</span>${arrow(kOf(m, team, "match"), prevK)}</div>
      <div class="odd-row"><span class="label">раунд</span><span class="value">${kfmt(kOf(m, team, "round"))}</span>${arrow(kOf(m, team, "round"), prevR)}</div>
      ${lock ? '<div class="badge">приём закрыт</div>' : ""}
    </div>`;
  };
  $("#board").innerHTML = `
    <div class="score-head">
      <div class="team-name">${esc(m.teams[0])}</div>
      <div class="big-score">${m.score[0]}<span>:</span>${m.score[1]}</div>
      <div class="team-name right">${esc(m.teams[1])}</div>
    </div>
    <div class="status">${status}</div>
    <div class="odds">${cell(0, last && last.k1, last && last.r1)}${cell(1, last && last.k2, last && last.r2)}</div>
    <div class="prob"><div class="prob-bar" style="width:${(p1 * 100).toFixed(1)}%"></div></div>
    <div class="prob-legend">оценка раунда: ${esc(m.teams[0])} ${(p1 * 100).toFixed(1)}% · ${esc(m.teams[1])} ${((1 - p1) * 100).toFixed(1)}%</div>`;
}

function renderControls() {
  const m = state.match;
  $("#plusA").textContent = m.teams[0];
  $("#plusB").textContent = m.teams[1];
  $("#scoreA").value = m.score[0];
  $("#scoreB").value = m.score[1];
  $("#winner").innerHTML = m.teams.map((t, i) => `<option value="${i}">${esc(t)}</option>`).join("");
  document.querySelectorAll('[data-act="plus"], [data-act="score"]').forEach(b => b.disabled = m.finished);
}

function renderBet() {
  const m = state.match;
  const sel = $("#betPlayer");
  const current = sel.value;
  sel.innerHTML = state.accounts.map(a => `<option value="${esc(a.name)}">${esc(a.name)} — ${money(a.balance)} ф.</option>`).join("");
  if (current && findAccount(current)) sel.value = current;
  const acc = findAccount(sel.value);
  $("#betBalance").textContent = acc ? `баланс ${money(acc.balance)} ф.` : "игроков нет";

  const options = [
    { type: "match", team: 0, title: "победа в матче" },
    { type: "match", team: 1, title: "победа в матче" },
    { type: "round", team: 0, title: "следующий раунд" },
    { type: "round", team: 1, title: "следующий раунд" }
  ];
  $("#picks").innerHTML = options.map(o => {
    const lock = isLocked(m, o.team, o.type);
    const active = pick.type === o.type && pick.team === o.team;
    return `<button class="pick ${active ? "active" : ""} ${lock ? "locked" : ""}" data-act="pick" data-type="${o.type}" data-team="${o.team}">
      <span class="pick-title">${o.title}</span>
      <span class="pick-team">${esc(m.teams[o.team])}</span>
      <span class="pick-k">${lock ? "закрыто" : kfmt(kOf(m, o.team, o.type))}</span>
    </button>`;
  }).join("");

  const stake = int($("#stake").value, 0);
  const k = kOf(m, pick.team, pick.type);
  const lock = isLocked(m, pick.team, pick.type);
  $("#placeBtn").disabled = m.finished || lock || !acc || stake <= 0 || stake > acc.balance;
  $("#betHint").textContent = m.finished ? "Матч завершён, приём закрыт"
    : lock ? `K упёрся в предел ${kfmt(m.maxMatch)} — ставки на этот исход не принимаются`
    : !acc ? "Добавь игрока во вкладке «Игроки»"
    : stake > acc.balance ? "Недостаточно фантиков"
    : `Ставка ${money(stake)} ф. по ${kfmt(k)} → выплата ${money(Math.round(stake * k))} ф.`;
}

function betsTable() {
  const m = state.match;
  const rows = state.bets.slice().reverse().map(b => `<tr class="${b.state}">
    <td>${b.id}</td><td>${esc(b.owner)}</td><td>${b.type === "match" ? "матч" : "раунд"}</td>
    <td>${esc(m.teams[b.team])}</td><td class="num">${money(b.stake)}</td><td class="num">${kfmt(b.odds)}</td>
    <td>${b.time}</td><td>${stateName(b.state)}</td><td class="num">${money(b.payout)}</td></tr>`).join("");
  const total = state.bets.reduce((s, b) => s + b.stake, 0);
  const open = state.bets.filter(b => b.state === "open").reduce((s, b) => s + b.stake, 0);
  const paid = state.bets.reduce((s, b) => s + b.payout, 0);
  const book = state.bets.filter(b => b.state !== "open").reduce((s, b) => s + b.stake - b.payout, 0);
  return `<table><thead><tr><th>ID</th><th>Игрок</th><th>Тип</th><th>На</th><th class="num">Ставка</th><th class="num">K</th><th>Таймер</th><th>Итог</th><th class="num">Выплата</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="muted">Ставок пока нет</td></tr>'}</tbody></table>
    <div class="summary">принято ${money(total)} ф. · в игре ${money(open)} ф. · выплачено ${money(paid)} ф. · итог конторы ${money(book)} ф.</div>`;
}

function historyTable() {
  const m = state.match;
  const rows = state.history.map((h, i) => {
    const p = state.history[i - 1];
    return `<tr><td>${h.time}</td><td class="num">${h.a}:${h.b}</td>
      <td class="num">${kfmt(h.r1)} ${arrow(h.r1, p && p.r1)}</td>
      <td class="num">${kfmt(h.r2)} ${arrow(h.r2, p && p.r2)}</td>
      <td class="num">${(h.p1 * 100).toFixed(1)}%</td></tr>`;
  }).reverse().join("");
  return `<table><thead><tr><th>Таймер</th><th class="num">Счёт</th><th class="num">K раунд · ${esc(m.teams[0])}</th><th class="num">K раунд · ${esc(m.teams[1])}</th><th class="num">P1</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="muted">История пуста</td></tr>'}</tbody></table>`;
}

function playersTable() {
  const rows = state.accounts.map(a => {
    const bets = state.bets.filter(b => b.owner === a.name);
    const open = bets.filter(b => b.state === "open").reduce((s, b) => s + b.stake, 0);
    const profit = bets.filter(b => b.state !== "open").reduce((s, b) => s + b.payout - b.stake, 0);
    return `<tr><td>${esc(a.name)}</td><td class="num">${money(a.balance)}</td><td class="num">${bets.length}</td><td class="num">${money(open)}</td><td class="num">${money(profit)}</td></tr>`;
  }).join("");
  const options = state.accounts.map(a => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join("");
  return `<table><thead><tr><th>Игрок</th><th class="num">Баланс</th><th class="num">Ставок</th><th class="num">В игре</th><th class="num">Итог</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="muted">Игроков нет</td></tr>'}</tbody></table>
    <div class="row" style="margin-top:14px">
      <input id="newPlayer" placeholder="Имя игрока">
      <input id="newBank" type="number" value="${state.startBank}">
      <button data-act="addPlayer">Добавить</button>
    </div>
    <div class="row">
      <select id="depPlayer">${options}</select>
      <input id="depAmount" type="number" value="500">
      <button data-act="deposit">Пополнить</button>
    </div>`;
}

function renderTable() {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  $("#table").innerHTML = tab === "bets" ? betsTable() : tab === "history" ? historyTable() : playersTable();
}

function renderChart() {
  const h = state.history;
  if (h.length < 2) {
    $("#chart").innerHTML = '<p class="muted">График появится после двух обновлений счёта.</p>';
    return;
  }
  const w = 900, ht = 240, pad = 36;
  const limit = Math.max(3, ...h.map(x => Math.max(x.r1, x.r2))) + 0.2;
  const x = i => pad + i * (w - pad * 2) / (h.length - 1);
  const y = v => ht - pad - (v - 1) / (limit - 1) * (ht - pad * 2);
  const line = key => h.map((p, i) => `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  let grid = "";
  for (let v = 1; v <= limit; v += 0.5) {
    grid += `<line class="grid-line" x1="${pad}" y1="${y(v).toFixed(1)}" x2="${w - pad}" y2="${y(v).toFixed(1)}"/>
      <text class="axis" x="${pad - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v.toFixed(1)}</text>`;
  }
  const step = Math.ceil(h.length / 12);
  const labels = h.map((p, i) => i % step === 0 ? `<text class="axis" x="${x(i).toFixed(1)}" y="${ht - 8}" text-anchor="middle">${p.a}:${p.b}</text>` : "").join("");
  $("#chart").innerHTML = `<svg class="chart" viewBox="0 0 ${w} ${ht}">${grid}
    <polyline class="line-a" points="${line("r1")}"/>
    <polyline class="line-b" points="${line("r2")}"/>${labels}</svg>
    <div class="legend"><span class="dot a"></span>${esc(state.match.teams[0])}<span class="dot b"></span>${esc(state.match.teams[1])}</div>`;
}

function renderAll() {
  renderBoard();
  renderControls();
  renderBet();
  renderTable();
  renderChart();
  renderClock();
}

function applyScore(a, b) {
  const settled = updateScore(a, b);
  const m = state.match;
  log(`Счёт ${a}:${b} · K раунд ${kfmt(kOf(m, 0, "round"))} / ${kfmt(kOf(m, 1, "round"))}`, "info");
  pushSettled(settled);
  renderAll();
}

function openSettings() {
  const m = state.match;
  $("#setTeamA").value = m.teams[0];
  $("#setTeamB").value = m.teams[1];
  $("#setRating").value = m.rating;
  $("#setMargin").value = m.margin;
  $("#setMax").value = m.maxMatch;
  $("#setPrior").value = m.prior;
  $("#setTarget").value = m.target;
  $("#setBank").value = state.startBank;
  $("#settings").showModal();
}

function applySettings() {
  const m = state.match;
  m.teams = [$("#setTeamA").value.trim() || m.teams[0], $("#setTeamB").value.trim() || m.teams[1]];
  m.rating = num($("#setRating").value, m.rating);
  m.margin = num($("#setMargin").value, m.margin);
  m.maxMatch = num($("#setMax").value, m.maxMatch);
  m.prior = int($("#setPrior").value, m.prior);
  m.target = int($("#setTarget").value, m.target);
  state.startBank = int($("#setBank").value, state.startBank);
  save();
  renderAll();
}

function exportJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "fantiks.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const m = state.match;
  const act = el.dataset.act;

  if (act === "plus") {
    const t = Number(el.dataset.team);
    const sc = m.score.slice();
    sc[t] += 1;
    applyScore(sc[0], sc[1]);
  }
  if (act === "score") applyScore(int($("#scoreA").value, m.score[0]), int($("#scoreB").value, m.score[1]));
  if (act === "finish") {
    const w = Number($("#winner").value);
    if (confirm(`Завершить матч победой ${m.teams[w]}?`)) {
      pushSettled(finishMatch(w));
      renderAll();
    }
  }
  if (act === "pick") {
    pick = { type: el.dataset.type, team: Number(el.dataset.team) };
    renderBet();
  }
  if (act === "chip") {
    const acc = findAccount($("#betPlayer").value);
    $("#stake").value = el.dataset.v === "all" ? (acc ? acc.balance : 0) : el.dataset.v;
    renderBet();
  }
  if (act === "place") {
    const res = placeBet($("#betPlayer").value, pick.type, pick.team, int($("#stake").value, 0));
    if (res.error) log(esc(res.error), "error");
    else log(`#${res.bet.id} ${esc(res.bet.owner)} → ${esc(m.teams[res.bet.team])} (${res.bet.type === "match" ? "матч" : "раунд"}) ${money(res.bet.stake)} ф. по ${kfmt(res.bet.odds)} → выплата до ${money(Math.round(res.bet.stake * res.bet.odds))} ф.`, "open");
    renderAll();
  }
  if (act === "tab") {
    tab = el.dataset.tab;
    renderTable();
  }
  if (act === "addPlayer") {
    const acc = addAccount($("#newPlayer").value, int($("#newBank").value, state.startBank));
    log(acc ? `Игрок ${esc(acc.name)}, банк ${money(acc.balance)} ф.` : "Имя пустое или уже занято", acc ? "open" : "error");
    renderAll();
  }
  if (act === "deposit") {
    const acc = deposit($("#depPlayer").value, int($("#depAmount").value, 0));
    log(acc ? `${esc(acc.name)} пополнен, баланс ${money(acc.balance)} ф.` : "Пополнение не выполнено", acc ? "open" : "error");
    renderAll();
  }
  if (act === "settings") openSettings();
  if (act === "saveSettings") applySettings();
  if (act === "reset") {
    if (confirm("Сбросить матч и ставки? Балансы игроков останутся.")) {
      resetMatch();
      logLines = [];
      $("#log").innerHTML = "";
      renderAll();
    }
  }
  if (act === "export") exportJson();
  if (act === "import") $("#importFile").click();
});

document.addEventListener("input", e => {
  if (e.target.id === "stake") renderBet();
});

document.addEventListener("change", e => {
  if (e.target.id === "betPlayer") renderBet();
});

$("#importFile").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    state = normalize(JSON.parse(reader.result));
    save();
    logLines = [];
    $("#log").innerHTML = "";
    renderAll();
  };
  reader.readAsText(file);
  e.target.value = "";
});

window.addEventListener("beforeunload", save);
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
setInterval(renderClock, 1000);
renderAll();