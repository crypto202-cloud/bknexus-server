// --- RECENT FORM ENGINE ---
// Calculates a team's attack/defense strength based on their last 5 matches.

const calculateRecentForm = (recentMatches, teamId, leagueAvg) => {
  if (!recentMatches || recentMatches.length === 0) {
    return { attack: 1.0, defense: 1.0, formString: 'N/A' };
  }

  let goalsScored = 0;
  let goalsConceded = 0;
  let matchesPlayed = 0;
  let formString = '';

  recentMatches.forEach(match => {
    // Check if the team was Home or Away
    const isHome = match.homeTeam.id === teamId;
    const isAway = match.awayTeam.id === teamId;

    if (isHome || isAway) {
      const score = match.score.fullTime;
      
      // Only count finished matches
      if (score.home !== null && score.away !== null) {
        matchesPlayed++;
        
        if (isHome) {
          goalsScored += score.home;
          goalsConceded += score.away;
          formString += score.home > score.away ? 'W' : (score.home === score.away ? 'D' : 'L');
        } else {
          goalsScored += score.away;
          goalsConceded += score.home;
          formString += score.away > score.home ? 'W' : (score.away === score.home ? 'D' : 'L');
        }
      }
    }
  });

  if (matchesPlayed === 0) return { attack: 1.0, defense: 1.0, formString: 'N/A' };

  // Calculate averages based ONLY on recent matches
  const avgScored = goalsScored / matchesPlayed;
  const avgConceded = goalsConceded / matchesPlayed;

  // Compare to league average
  const attackStrength = avgScored / leagueAvg.scored;
  const defenseStrength = avgConceded / leagueAvg.conceded;

  return {
    // Cap the stats so one crazy game (like 7-0) doesn't break the engine
    attack: Math.max(0.2, Math.min(attackStrength, 3.5)), 
    defense: Math.max(0.2, Math.min(defenseStrength, 3.5)),
    formString: formString
  };
};

module.exports = { calculateRecentForm };
