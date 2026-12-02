import { initializeApp } from "firebase/app";

import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {

  apiKey: "AIzaSyBwOANDAj1b8JpkBAbxKidZgeHP4tgIlp0",

  authDomain: "stavkibro-11175.firebaseapp.com",

  projectId: "stavkibro-11175",

  storageBucket: "stavkibro-11175.firebasestorage.app",

  messagingSenderId: "572288927193",

  appId: "1:572288927193:web:236f2a66e7969ee48c85c8",

  measurementId: "G-JS7285PH7Z"

};


firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const REF = db.collection("fantiks").doc("main");

function freshMatch() {
  return {
    teams: ["NAVI", "FaZe"],
    score: [0, 0],
    target: 13,
    rating: 0.5,
    margin: 0.92,
    maxMatch: 15,
    prior: 8,
    finished: false,
    winner: -1,
    startedAt: null,
    finishedAt: null
  };
}

function freshState() {
  return { match: freshMatch(), accounts: [], bets: [], history: [], startBank: 1000 };
}

function normalize(data) {
  return {
    match: Object.assign(freshMatch(), data.match),
    accounts: data.accounts || [],
    bets: data.bets || [],
    history: data.history || [],
    startBank: data.startBank || 1000
  };
}

let state = freshState();

function resume() {
  const m = state.match;
  if (!m.startedAt) m.startedAt = Date.now();
}

function freeze() {
  const m = state.match;
  if (m.startedAt && !m.finishedAt) m.finishedAt = Date.now();
}

function clockText() {
  const m = state.match;
  if (!m.startedAt) return "00:00:00";
  const total = Math.floor(((m.finishedAt || Date.now()) - m.startedAt) / 1000);
  const pad = v => String(v).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

function save() {
  REF.set(JSON.parse(JSON.stringify(state)));
}

function findAccount(name) {
  const key = String(name || "").trim().toLowerCase();
  return state.accounts.find(a => a.name.toLowerCase() === key);
}

function addAccount(name, bank) {
  const clean = String(name || "").trim();
  if (!clean || findAccount(clean)) return null;
  const acc = { name: clean, balance: bank };
  state.accounts.push(acc);
  save();
  return acc;
}

function deposit(name, amount) {
  const acc = findAccount(name);
  if (!acc || !(amount > 0)) return null;
  acc.balance += amount;
  save();
  return acc;
}

function pay(bet, won) {
  bet.state = won ? "won" : "lost";
  bet.payout = won ? Math.round(bet.stake * bet.odds) : 0;
  if (won) findAccount(bet.owner).balance += bet.payout;
}

function refund(bet) {
  bet.state = "refund";
  bet.payout = bet.stake;
  findAccount(bet.owner).balance += bet.stake;
}

function settleRounds(d0, d1) {
  state.bets.filter(b => b.type === "round" && b.state === "open").forEach(b => {
    if (d0 + d1 === 0) return;
    if (d0 === 1 && d1 === 0) pay(b, b.team === 0);
    else if (d1 === 1 && d0 === 0) pay(b, b.team === 1);
    else refund(b);
  });
}

function finishMatch(winner) {
  const open = state.bets.filter(b => b.state === "open");
  const m = state.match;
  m.finished = true;
  m.winner = winner;
  freeze();
  open.forEach(b => b.type === "match" ? pay(b, b.team === winner) : refund(b));
  save();
  return open;
}

function updateScore(a, b) {
  const m = state.match;
  const open = state.bets.filter(x => x.state === "open");
  resume();
  const time = clockText();
  const d0 = a - m.score[0], d1 = b - m.score[1];
  m.score = [a, b];

  settleRounds(d0, d1);

  if (a >= m.target || b >= m.target) finishMatch(a >= m.target ? 0 : 1);
  else if (a === m.target - 1 && b === m.target - 1) m.target += 3;

  state.history.push({
    time: time, a: a, b: b,
    k1: kOf(m, 0, "match"), k2: kOf(m, 1, "match"),
    r1: kOf(m, 0, "round"), r2: kOf(m, 1, "round"),
    p1: roundProb(m)
  });
  save();
  return open.filter(x => x.state !== "open");
}

function placeBet(name, type, team, stake) {
  const m = state.match;
  const acc = findAccount(name);
  if (m.finished) return { error: "Матч завершён, приём закрыт" };
  if (!acc) return { error: "Игрок не найден" };
  if (isLocked(m, team, type)) return { error: `Приём на ${m.teams[team]} закрыт: K достиг предела ${m.maxMatch.toFixed(2)}` };
  if (!(stake > 0) || stake > acc.balance) return { error: "Недостаточно фантиков" };
  const bet = {
    id: state.bets.length + 1,
    owner: acc.name, type: type, team: team, stake: stake,
    odds: kOf(m, team, type), state: "open", payout: 0,
    round: m.score[0] + m.score[1], time: clockText()
  };
  acc.balance -= stake;
  state.bets.push(bet);
  save();
  return { bet: bet };
}

function resetMatch() {
  const accounts = state.accounts, bank = state.startBank;
  state = { match: freshMatch(), accounts: accounts, bets: [], history: [], startBank: bank };
  save();
}

REF.onSnapshot(snap => {
  if (!snap.exists) { save(); return; }
  state = normalize(snap.data());
  renderAll();
});