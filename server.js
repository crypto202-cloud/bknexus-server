const express = require('express');
const cors = require('cors');
const NodeCache = require('node-cache');
const cron = require('node-cron');
const Parser = require('rss-parser');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
const cache = new NodeCache({ stdTTL: 0 });
const parser = new Parser();

const { calculateMatchResult } = require('./matchResultEngine');
const { calculateBTTS } = require('./bttsEngine');
const { calculateOverUnder } = require('./overUnderEngine');
const { calculateLeagueAverage } = require('./statsEngine');
const { calculateRecentForm } = require('./formEngine');
const { savePrediction, getEngineStats } = require('./historyEngine');
const { getActiveKey, rotateKey, getKeyCount } = require('./keyManager');

const API_BASE = 'https://api.football-data.org/v4';
const CURRENT_YEAR = new Date().getFullYear();
const SEASON_YEAR = new Date().getMonth() >= 6 ? CURRENT_YEAR : CURRENT_YEAR - 1;

// --- SECURITY MIDDLEWARE ---
// This blocks any request that doesn't have the secret key
app.use((req, res, next) => {
  // Allow the root URL for health checks
  if (req.path === '/') return next();

  const clientKey = req.headers['x-internal-key'];
  
  if (!clientKey || clientKey !== process.env.INTERNAL_API_KEY) {
    console.log(`🛑 Blocked unauthorized request to: ${req.path}`);
    return res.status(401).json({ error: "Unauthorized. Missing or invalid API key." });
  }
  next();
});

const LEAGUES = [
  { id: 2021, name: 'Premier League' },
  { id: 2014, name: 'La Liga' },
  { id: 2002, name: 'Bundesliga' },
  { id: 2019, name: 'Serie A' },
  { id: 2015, name: 'Ligue 1' }
];

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function safeFetch(url) {
  await sleep(1500);
  let attempts = 0;
  const maxAttempts = getKeyCount() + 1;

  while (attempts < maxAttempts) {
    const key = getActiveKey();
    const res = await fetch(url, { headers: { 'X-Auth-Token': key } });
    if (res.status === 429) {
      rotateKey();
      attempts++;
      await sleep(1000);
      continue;
    }
    return res;
  }
  throw new Error("All API keys exhausted.");
}

// --- NEWS FETCHER ---
async function fetchNews() {
  console.log("📰 Fetching Latest Football News...");
  try {
    const feed = await parser.parseURL('https://feeds.bbci.co.uk/sport/football/rss.xml');
    const news = feed.items.slice(0, 10).map(item => {
      let imageUrl = null;
      if (item['media:content'] && item['media:content']['$'] && item['media:content']['$'].url) {
        imageUrl = item['media:content']['$'].url;
      } else if (item.enclosure && item.enclosure.url) {
        imageUrl = item.enclosure.url;
      }
      return { title: item.title, link: item.link, pubDate: item.pubDate, description: item.contentSnippet, image: imageUrl };
    });
    cache.set('latest_news', news);
    console.log(`✅ Cached ${news.length} news articles.`);
  } catch (error) {
    console.error("News Error:", error.message);
  }
}

// --- LIVE SCORE FETCHER ---
async function fetchLiveScores() {
  try {
    const url = `${API_BASE}/matches?status=IN_PLAY`;
    const res = await safeFetch(url);
    const data = await res.json();
    if (data.matches && data.matches.length > 0) {
      const liveMatches = data.matches.map(match => ({
        id: match.id, homeTeam: match.homeTeam.name, awayTeam: match.awayTeam.name,
        homeLogo: match.homeTeam.crest, awayLogo: match.awayTeam.crest,
        homeScore: match.score.fullTime.home ?? 0, awayScore: match.score.fullTime.away ?? 0,
        minute: match.minute || 'LIVE', league: match.competition.name,
      }));
      cache.set('live_matches', liveMatches);
    } else {
      cache.set('live_matches', []);
    }
  } catch (error) {
    console.error("Live Error:", error.message);
  }
}

// --- STATS FETCHER ---
async function fetchAllStandings() {
  console.log("📊 Fetching League Tables...");
  const allStandings = {};
  for (const league of LEAGUES) {
    try {
      const url = `${API_BASE}/competitions/${league.id}/standings?season=${SEASON_YEAR}`;
      const res = await safeFetch(url);
      const data = await res.json();
      if (data.standings && data.standings[0]) {
        const table = data.standings[0].table.map(entry => ({
          position: entry.position, team: entry.team.name, logo: entry.team.crest,
          played: entry.playedGames, won: entry.won, draw: entry.draw, lost: entry.lost,
          points: entry.points, goalDifference: entry.goalDifference
        }));
        allStandings[league.id] = table;
      }
    } catch (error) {
      console.error(`Failed to fetch ${league.name} table:`, error.message);
    }
  }
  cache.set('league_standings', allStandings);
}

// --- DAILY SCANNER ---
async function getLeagueAverage(leagueId) {
  const url = `${API_BASE}/competitions/${leagueId}/standings?season=${SEASON_YEAR}`;
  const res = await safeFetch(url);
  const data = await res.json();
  if (!data.standings || !data.standings[0]) return null;
  const table = data.standings[0].table;
  const allTeams = table.map(entry => ({ played: entry.playedGames, goalsFor: entry.goalsFor, goalsAgainst: entry.goalsAgainst }));
  return calculateLeagueAverage(allTeams);
}

async function getTeamRecentMatches(teamId) {
  const url = `${API_BASE}/teams/${teamId}/matches?status=FINISHED&limit=5&season=${SEASON_YEAR}`;
  const res = await safeFetch(url);
  const data = await res.json();
  return data.matches || [];
}

async function scanAllMatches() {
  console.log("🌐 Running Global Scan...");
  const allProcessedMatches = [];
  try {
    for (const league of LEAGUES) {
      await sleep(4000); 
      const fixtureUrl = `${API_BASE}/competitions/${league.id}/matches?status=SCHEDULED&season=${SEASON_YEAR}`;
      const fixtureRes = await safeFetch(fixtureUrl);
      const fixtureData = await fixtureRes.json();
      
      if (fixtureData.matches && fixtureData.matches.length > 0) {
        const leagueAvg = await getLeagueAverage(league.id);
        if (!leagueAvg) continue;
        const upcomingMatches = fixtureData.matches.slice(0, 1);

        for (const fixture of upcomingMatches) {
          const homeRecent = await getTeamRecentMatches(fixture.homeTeam.id);
          const awayRecent = await getTeamRecentMatches(fixture.awayTeam.id);
          const homeForm = calculateRecentForm(homeRecent, fixture.homeTeam.id, leagueAvg);
          const awayForm = calculateRecentForm(awayRecent, fixture.awayTeam.id, leagueAvg);

          const matchResult = calculateMatchResult(homeForm.attack, homeForm.defense, awayForm.attack, awayForm.defense);
          const bttsData = calculateBTTS(homeForm.attack, homeForm.defense, awayForm.attack, awayForm.defense);
          const overUnderData = calculateOverUnder(homeForm.attack, homeForm.defense, awayForm.attack, awayForm.defense);
          const maxWinProb = Math.max(matchResult.homeWin, matchResult.awayWin);
          
          const matchData = {
            id: fixture.id, homeTeam: fixture.homeTeam.name, awayTeam: fixture.awayTeam.name,
            homeLogo: fixture.homeTeam.crest, awayLogo: fixture.awayTeam.crest,
            league: league.name, date: fixture.utcDate,
            homeForm: homeForm.formString, awayForm: awayForm.formString,
            predictions: { ...matchResult, ...bttsData, ...overUnderData, confidence: maxWinProb }
          };
          savePrediction(matchData, matchData.predictions);
          allProcessedMatches.push(matchData);
        }
      }
    }
    if (allProcessedMatches.length > 0) {
      cache.set('all_matches_data', allProcessedMatches);
      const topMatches = allProcessedMatches.sort((a, b) => b.predictions.confidence - a.predictions.confidence).slice(0, 10); 
      cache.set('daily_top_matches', topMatches);
      cache.set('scan_status', 'completed');
      console.log(`✅ Global Scan Complete. Cached ${topMatches.length} matches.`);
    } else {
      cache.set('scan_status', 'completed');
      cache.set('daily_top_matches', []);
    }
  } catch (error) {
    console.error("Scanner Error:", error.message);
    cache.set('scan_status', 'error');
  }
}

fetchNews();
fetchLiveScores();
fetchAllStandings();
scanAllMatches();

cron.schedule('* * * * *', () => { fetchLiveScores(); }); 
cron.schedule('*/30 * * * *', () => { fetchNews(); }); 
cron.schedule('0 6 * * *', () => { scanAllMatches(); fetchAllStandings(); }); 

// --- ENDPOINTS ---
app.get('/', (req, res) => res.send('🔒 BK NEXUS Backend is Secure.'));
app.get('/api/news', (req, res) => res.json({ news: cache.get('latest_news') || [] }));
app.get('/api/daily-picks', (req, res) => {
  const status = cache.get('scan_status');
  const cachedMatches = cache.get('daily_top_matches');
  if (status !== 'completed') return res.json({ message: "Scanning...", matches: [], status: 'scanning' });
  if (cachedMatches && cachedMatches.length === 0) return res.json({ message: "No matches.", matches: [], status: 'empty' });
  res.json({ matches: cachedMatches, status: 'success' });
});
app.get('/api/live', (req, res) => res.json({ matches: cache.get('live_matches') || [] }));
app.get('/api/stats/:leagueId', (req, res) => {
  const allStandings = cache.get('league_standings') || {};
  const table = allStandings[parseInt(req.params.leagueId)];
  if (!table) return res.status(404).json({ error: "Table not found." });
  res.json({ table });
});
app.get('/api/history', (req, res) => res.json({ btts: getEngineStats('btts'), over25: getEngineStats('over25'), matchResult: getEngineStats('1x2') }));
app.get('/api/match/:id', (req, res) => {
  const allMatches = cache.get('all_matches_data') || [];
  const match = allMatches.find(m => m.id.toString() === req.params.id);
  if (!match) return res.status(404).json({ error: "Match not found." });
  res.json({ match: match, predictions: match.predictions });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`\n🔒 BK NEXUS SECURE ENGINE on port ${PORT}`));
