const { poissonProbability } = require('./mathUtils');

const calculateBTTS = (homeAttack, homeDefense, awayAttack, awayDefense) => {
  const HOME_ADV = 1.15; 
  const lambda = homeAttack * awayDefense * HOME_ADV;
  const mu = awayAttack * homeDefense * 0.9;

  let bttsYes = 0;

  // To get BTTS, both teams must score at least 1 goal.
  // We calculate the probability of (h>0) AND (a>0)
  for (let h = 1; h <= 6; h++) {
    for (let a = 1; a <= 6; a++) {
      bttsYes += poissonProbability(lambda, h) * poissonProbability(mu, a);
    }
  }

  return {
    bttsYes: Math.round(bttsYes * 100),
    bttsNo: Math.round((1 - bttsYes) * 100)
  };
};

module.exports = { calculateBTTS };
