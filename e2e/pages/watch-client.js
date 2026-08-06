const feed = document.getElementById("feed");
const board = document.getElementById("board");
const banner = document.getElementById("banner");
const menu = document.getElementById("menu");
const toast = document.getElementById("toast");

let answersSeen = 0;
let feedShown = "";
let boardShown = "";
let menuShown = "";

const flash = (text) => {
  toast.textContent = text;
  toast.classList.add("on");
  setTimeout(() => toast.classList.remove("on"), 1800);
};

const keyboard = (rows) => {
  if (rows.length === 0) return "";
  const row = (buttons) =>
    buttons.map((b) => '<button class="' + (b.url ? "link" : "") + '">' + b.text + "</button>").join("");
  return '<div class="keys">' + rows.map((r) => "<div>" + row(r) + "</div>").join("") + "</div>";
};

// The bot's text is written into the page as raw HTML, which is what Telegram
// does with parse_mode: HTML. That is deliberate: a name the bot failed to escape
// shows up here as markup instead of hiding inside a string comparison.
const bubble = (m) =>
  '<div class="msg' + (m.fromBot ? "" : " mine") + '">' +
    '<div class="who">' + m.author + " · #" + m.messageId + "</div>" +
    '<div class="body">' + m.text + "</div>" +
    keyboard(m.buttons) +
    (m.edits > 0 ? '<div class="edits">edited ' + m.edits + "×</div>" : "") +
  "</div>";

const column = (c) =>
  '<div class="col' + (c.cards.length ? " full" : "") + '">' +
    '<div class="colname">' + c.column + "</div>" +
    c.cards.map((card) => '<div class="card">' + card.name + "</div>").join("") +
  "</div>";

const draw = (state) => {
  banner.className = state.verdict;
  const mark = { passed: "✓ ", failed: "✗ ", running: "" }[state.verdict] ?? "";
  // A page read after the run has to say so. Without this the last scenario sits
  // there looking live, and the reason it never changes again is invisible.
  const tail = state.finished ? " — the run is over, this is the last thing it did" : "";
  banner.innerHTML = "<b>" + mark + state.scenario + "</b> <span>" +
    (state.detail ?? state.step) + tail + "</span>";
  document.title = mark + state.scenario;

  const feedNext = state.messages.map(bubble).join("");
  if (feedNext !== feedShown) {
    const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
    feed.innerHTML = feedNext;
    feedShown = feedNext;
    if (atBottom) feed.scrollTop = feed.scrollHeight;
  }

  const boardNext = state.board.map(column).join("");
  if (boardNext !== boardShown) {
    board.innerHTML = boardNext;
    boardShown = boardNext;
  }

  const menuNext = state.commands.length === 0
    ? "<li>nothing published yet</li>"
    : state.commands.map((c) => "<li><code>/" + c.command + "</code> " + c.description + "</li>").join("");
  if (menuNext !== menuShown) {
    menu.innerHTML = menuNext;
    menuShown = menuNext;
  }

  if (state.answers.length > answersSeen) {
    const latest = state.answers[state.answers.length - 1];
    if (latest) flash(latest);
  }
  answersSeen = state.answers.length;
};

// Anything that writes into the feed writes into feedShown too. Leaving it at ""
// pins a notice in place: the next good poll computes the same "" and decides
// nothing has changed.
const nothingHere = (why) => {
  banner.className = "running";
  banner.innerHTML = "<b>" + why + "</b>";
  if (feedShown === "") {
    feedShown = '<div class="divider">' + why + "</div>";
    feed.innerHTML = feedShown;
  }
};

// Never off the browser's cache. Both ends refuse it, which is also what rescues
// a tab whose cache was poisoned before the header existed.
const POLL_MS = 300;
const tick = () =>
  fetch("state", { cache: "no-store" })
    .then((r) => (r.ok ? r.json().then(draw) : nothingHere("the run has not started yet")))
    .catch(() => nothingHere("the watch server has stopped — this page is a leftover"));

setInterval(tick, POLL_MS);
tick();
