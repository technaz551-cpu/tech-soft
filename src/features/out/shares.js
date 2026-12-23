export function roundMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100) / 100;
}

/**
 * Split earn and budget by each director's ownership percentage.
 * Extra is what remains when selected percentages sum to less than 100%.
 */
export function computeOutShares(earn, budget, directors = []) {
  const earnTotal = roundMoney(earn);
  const budgetTotal = roundMoney(budget);

  const lines = directors.map((director) => {
    const percentage = roundMoney(director.percentage);
    return {
      id: director.id,
      fullName: director.fullName || "Director",
      percentage,
      earnShare: roundMoney((earnTotal * percentage) / 100),
      budgetShare: roundMoney((budgetTotal * percentage) / 100),
    };
  });

  const totalPercentage = roundMoney(lines.reduce((sum, line) => sum + line.percentage, 0));
  const allocatedEarn = roundMoney(lines.reduce((sum, line) => sum + line.earnShare, 0));
  const allocatedBudget = roundMoney(lines.reduce((sum, line) => sum + line.budgetShare, 0));

  return {
    lines,
    totalPercentage,
    extraEarn: roundMoney(earnTotal - allocatedEarn),
    extraBudget: roundMoney(budgetTotal - allocatedBudget),
    extraPercentage: roundMoney(Math.max(0, 100 - totalPercentage)),
    exceedsPercentageCap: totalPercentage > 100,
  };
}