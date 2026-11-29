// Shared math functions for all engines

const factorial = (n) => {
  if (n === 0 || n === 1) return 1;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
};

const poissonProbability = (lambda, k) => {
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial(k);
};

module.exports = { factorial, poissonProbability };
