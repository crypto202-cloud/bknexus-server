const { poissonProbability } = require('./mathUtils');

// Dixon-Coles adjustment for low scores
const dixonColesTau = (x, y, lambda, mu, rho) => {
  if (x === 0 && y === 0) return 1 - lambda * mu * rho;
  if (x === 0 && y === 1) return 1 + lambda * rho;
  if (x === 1 && y === 0) return 1 + mu * rho;
  if (x === 1 && y === 1) return 1 - rho;
  return 1;
};

const calculateMatchResult = (homeAttack, homeDefense, awayAttack, awayDefense) => {
  const HOME_ADV = 1.15; 
  const RHO = -0.13; 

  const lambda = homeAttack * awayDefense * HOME_ADV;
  const mu = awayAttack * homeDefense * 0.9;

  let homeWin = 0, draw = 0, awayWin = 0;

  for (let h = 0; h <= 6; h++) {
    for (let a = 0; a <= 6; a++) {
      let prob = poissonProbability(lambda, h) * poissonProbability(mu, a);
      prob = prob * dixonColesTau(h, a, lambda, mu, RHO);

      if (h > a) homeWin += prob;
      else if (h === a) draw += prob;
      else awayWin += prob;
    }
  }

  return {
    homeWin: Math.round(homeWin * 100),
    draw: Math.round(draw * 100),
    awayWin: Math.round(awayWin * 100)
  };
};

module.exports = { calculateMatchResult };
