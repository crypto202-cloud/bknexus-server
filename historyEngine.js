const fs = require('fs');
const path = require('path');

const HISTORY_FILE = path.join(__dirname, 'history.json');

// Read history from file
function getHistory() {
  try {
    const data = fs.readFileSync(HISTORY_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    return [];
  }
}

// Save a new prediction to history
function savePrediction(match, predictions) {
  const history = getHistory();
  
  // Check if we already saved this match
  const exists = history.find(h => h.matchId === match.id);
  if (exists) return;

  const record = {
    matchId: match.id,
    date: match.date,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    predictions: {
      bttsYes: predictions.bttsYes,
      over25: predictions.over25,
      homeWin: predictions.homeWin,
      awayWin: predictions.awayWin
    },
    actualResult: null,
    status: 'PENDING'
  };

  history.push(record);
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
  console.log(`💾 Saved prediction to history: ${match.homeTeam} vs ${match.awayTeam}`);
}

// Update history with final scores
function updateHistoryWithResults(finishedMatches) {
  const history = getHistory();
  let updated = false;

  finishedMatches.forEach(finishedMatch => {
    const recordIndex = history.findIndex(h => h.matchId === finishedMatch.id);
    
    if (recordIndex !== -1 && history[recordIndex].status === 'PENDING') {
      const record = history[recordIndex];
      const homeScore = finishedMatch.score.fullTime.home;
      const awayScore = finishedMatch.score.fullTime.away;
      
      if (homeScore !== null && awayScore !== null) {
        record.actualResult = { home: homeScore, away: awayScore };
        record.status = 'COMPLETED';
        
        record.results = {
          btts: (homeScore > 0 && awayScore > 0) === (record.predictions.bttsYes > 50),
          over25: (homeScore + awayScore > 2.5) === (record.predictions.over25 > 50),
          matchResult: homeScore > awayScore ? 'HOME' : (homeScore < awayScore ? 'AWAY' : 'DRAW')
        };
        
        updated = true;
      }
    }
  });

  if (updated) {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
    console.log(`✅ Updated history with final results.`);
  }
}

// Get stats (Win rate) for a specific engine
function getEngineStats(engineType) {
  const history = getHistory().filter(h => h.status === 'COMPLETED');
  
  if (history.length === 0) return { wins: 0, total: 0, winRate: 0 };

  let wins = 0;
  let total = 0;

  history.forEach(record => {
    if (engineType === 'btts') {
      total++;
      if (record.results.btts) wins++;
    } else if (engineType === 'over25') {
      total++;
      if (record.results.over25) wins++;
    } else if (engineType === '1x2') {
      total++;
      const predictedHome = record.predictions.homeWin > record.predictions.awayWin;
      const actualHome = record.results.matchResult === 'HOME';
      // If draw, count as a miss for simplicity
      if (record.results.matchResult !== 'DRAW' && predictedHome === actualHome) wins++;
    }
  });

  return { wins, total, winRate: total > 0 ? Math.round((wins / total) * 100) : 0 };
}

module.exports = { getHistory, savePrediction, updateHistoryWithResults, getEngineStats };
