// --- REAL STATS ENGINE ---
// Converts raw league data into Attack/Defense strength ratings

function calculateTeamStrength(teamStats, leagueAverage) {
  // If a team hasn't played enough games, fallback to league average
  if (!teamStats || teamStats.played < 3) {
    return { attack: 1.0, defense: 1.0 };
  }

  const avgScored = teamStats.goalsFor / teamStats.played;
  const avgConceded = teamStats.goalsAgainst / teamStats.played;

  // Attack Strength = (Team Avg Scored / League Avg Scored)
  const attackStrength = avgScored / leagueAverage.scored;
  
  // Defense Strength = (Team Avg Conceded / League Avg Conceded)
  const defenseStrength = avgConceded / leagueAverage.conceded;

  return {
    attack: Math.max(0.2, Math.min(attackStrength, 3.0)), // Cap it to avoid crazy outliers
    defense: Math.max(0.2, Math.min(defenseStrength, 3.0))
  };
}

// Function to calculate the league average from a list of teams
function calculateLeagueAverage(allTeams) {
  let totalScored = 0;
  let totalConceded = 0;
  let totalGames = 0;

  allTeams.forEach(team => {
    totalScored += team.goalsFor;
    totalConceded += team.goalsAgainst;
    totalGames += team.played;
  });

  return {
    scored: (totalScored / totalGames) || 1.35, // Default to 1.35 if empty
    conceded: (totalConceded / totalGames) || 1.35
  };
}

module.exports = { calculateTeamStrength, calculateLeagueAverage };
