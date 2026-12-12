const money = (n: unknown) => Math.round(Math.max(0, Number(n) || 0) * 100) / 100;

/** An unapplied QuickBooks AR credit must not ask the buyer to pay their PX allowance again. */
export function invoiceBalance(input: {
  total: number; providerBalance: number; partExchange: number; cashPayments: number; markedPaid: boolean;
}) {
  const total = money(input.total);
  const partExchange = Math.min(total, money(input.partExchange));
  const cashDue = money(total - partExchange);
  // min avoids subtracting the allowance twice when QuickBooks has already applied it.
  const balance = input.markedPaid ? 0 : Math.min(money(input.providerBalance), money(cashDue - money(input.cashPayments)));
  return { partExchange, balance, amountPaid: money(cashDue - balance) };
}