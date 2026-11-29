const { poissonProbability } = require('./mathUtils');

const calculateOverUnder = (homeAttack, homeDefense, awayAttack, awayDefense) => {
  const HOME_ADV = 1.15; 
  const lambda = homeAttack * awayDefense * HOME_ADV;
  const mu = awayAttack * homeDefense * 0.9;

  let over25 = 0;

  for (let h = 0; h <= 6; h++) {
    for (let a = 0; a <= 6; a++) {
      if (h + a > 2.5) {
        over25 += poissonProbability(lambda, h) * poissonProbability(mu, a);
      }
    }
  }

  return {
    over25: Math.round(over25 * 100),
    under25: Math.round((1 - over25) * 100)
  };
};

module.exports = { calculateOverUnder };
