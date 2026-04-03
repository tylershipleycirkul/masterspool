// ============================================================
//  Masters Pool 2026 — Google Apps Script Web App
//  Code.gs  (server-side)
// ============================================================

var POOL = [
  { owner: "Wes",     players: ["Scottie Scheffler","Matt Fitzpatrick","Russell Henley","Nicolai Hojgaard"] },
  { owner: "Akshay",  players: ["Rory McIlroy","Akshay Bhatia","Viktor Hovland","Sungjae Im"] },
  { owner: "Brian",   players: ["Brooks Koepka","Si Woo Kim","Bubba Watson","Keegan Bradley"] },
  { owner: "Preston", players: ["Jon Rahm","Max Homa","Jordan Spieth","Jason Day"] },
  { owner: "Sean",    players: ["Cameron Young","Corey Conners","J.J. Spaun","Min Woo Lee"] },
  { owner: "Tyler",   players: ["Bryson DeChambeau","Tommy Fleetwood","Patrick Reed","Justin Thomas"] },
  { owner: "Spence",  players: ["Ludvig Aberg","Hideki Matsuyama","Tyrrell Hatton","Shane Lowry"] },
  { owner: "Diego",   players: ["Xander Schauffele","Justin Rose","Chris Gotterup","Harris English"] },
  { owner: "Matt",    players: ["Collin Morikawa","Patrick Cantlay","Robert MacIntyre","Gary Woodland"] },
];

// Serve the web app
function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Masters Pool 2026')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// Called from client via google.script.run
function getScores() {
  try {
    var scores = fetchESPN();
    if (!scores || Object.keys(scores).length === 0) {
      scores = fetchDataGolf();
    }
    return { success: true, scores: scores, pool: POOL };
  } catch(e) {
    return { success: false, error: e.message, pool: POOL, scores: {} };
  }
}

function fetchESPN() {
  var url = 'https://site.api.espn.com/apis/site/v2/sports/golf/pga/scoreboard';
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) throw new Error('ESPN returned ' + resp.getResponseCode());
  var data = JSON.parse(resp.getContentText());
  var events = data.events || [];
  var masters = null;
  for (var i = 0; i < events.length; i++) {
    if (/masters/i.test(events[i].name)) { masters = events[i]; break; }
  }
  if (!masters) masters = events[0];
  if (!masters) throw new Error('No Masters event found');

  var competitors = (masters.competitions && masters.competitions[0] && masters.competitions[0].competitors) || [];
  if (competitors.length === 0) throw new Error('No competitors yet');

  var out = {};
  for (var j = 0; j < competitors.length; j++) {
    var c = competitors[j];
    var rawName = (c.athlete && c.athlete.displayName) || '';
    var key = normalizeKey(rawName);
    var scoreStr = (c.score && (c.score.displayValue || c.score.value)) || null;
    var score = parseScore(scoreStr);
    var statusName = (c.status && c.status.type && c.status.type.name) || '';
    var thru = (c.status && (c.status.thru || c.status.period)) || '';
    var isCut = /cut/i.test(statusName);
    var isWD  = /wd|withdrawn/i.test(statusName);
    out[key] = {
      score: (isCut || isWD) ? null : score,
      thru: thru,
      status: isCut ? 'CUT' : isWD ? 'WD' : statusName,
      raw: rawName,
      position: (c.status && c.status.position && c.status.position.displayText) || ''
    };
  }
  return out;
}

function fetchDataGolf() {
  var url = 'https://feeds.datagolf.com/preds/live-tournament-stats?tour=pga&event_id=014&year=2026&stat=sg_total&round=event_avg&display=value';
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) throw new Error('DataGolf ' + resp.getResponseCode());
  var data = JSON.parse(resp.getContentText());
  var stats = data.live_stats || [];
  var out = {};
  for (var i = 0; i < stats.length; i++) {
    var p = stats[i];
    var key = normalizeKey(p.player_name || '');
    out[key] = {
      score: parseScore(p.total),
      thru: p.thru || '',
      status: p.made_cut === false ? 'CUT' : '',
      raw: p.player_name,
      position: p.position || ''
    };
  }
  return out;
}

function parseScore(raw) {
  if (raw === null || raw === undefined) return null;
  if (raw === 'E' || raw === 'Even') return 0;
  if (typeof raw === 'string') {
    raw = raw.trim().replace('−','-').replace('–','-');
    if (raw === 'E') return 0;
    var n = parseInt(raw, 10);
    return isNaN(n) ? null : n;
  }
  return typeof raw === 'number' ? raw : null;
}

var ALIASES = {
  'nicolai hojgaard': ['nicolai hojgaard','nicolai højgaard'],
  'min woo lee': ['min woo lee','min-woo lee'],
  'jj spaun': ['j.j. spaun','jj spaun','j j spaun'],
  'si woo kim': ['si woo kim','si-woo kim'],
  'ludvig aberg': ['ludvig aberg','ludvig åberg'],
};

function normalizeName(name) {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z\s]/g,'').trim();
}

function normalizeKey(name) {
  var n = normalizeName(name);
  for (var key in ALIASES) {
    var variants = ALIASES[key];
    for (var i = 0; i < variants.length; i++) {
      if (normalizeName(variants[i]) === n) return normalizeName(key);
    }
  }
  return n;
}
