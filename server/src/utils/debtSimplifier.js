/**
 * Greedy min-cash-flow debt simplification.
 * Given member net balances in integer paise (netPaise > 0 => creditor, netPaise < 0 => debtor),
 * returns the minimal list of transfers { fromUserId, fromName, toUserId, toName, amountPaise }.
 */
export const simplifyDebts = (balances) => {
  const debtors = [];
  const creditors = [];

  for (const member of balances) {
    if (member.netPaise < 0) {
      debtors.push({
        userId: member.userId,
        name: member.name,
        amount: Math.abs(member.netPaise),
      });
    } else if (member.netPaise > 0) {
      creditors.push({
        userId: member.userId,
        name: member.name,
        amount: member.netPaise,
      });
    }
  }

  // Sort descending by amount (deterministic tie-break by userId)
  debtors.sort((a, b) => b.amount - a.amount || a.userId - b.userId);
  creditors.sort((a, b) => b.amount - a.amount || a.userId - b.userId);

  const transactions = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmount = Math.min(debtor.amount, creditor.amount);

    if (settleAmount > 0) {
      transactions.push({
        fromUserId: debtor.userId,
        fromName: debtor.name,
        toUserId: creditor.userId,
        toName: creditor.name,
        amountPaise: settleAmount,
      });
    }

    debtor.amount -= settleAmount;
    creditor.amount -= settleAmount;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transactions;
};
