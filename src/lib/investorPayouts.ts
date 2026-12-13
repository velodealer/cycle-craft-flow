export interface InvestorPayout {
  id: string;
  investor_id: string;
  amount: number;
  paid_on: string;
  note: string | null;
  created_at: string;
}

export function payoutTotal(payouts: InvestorPayout[]) {
  return Math.round(payouts.reduce((total, payout) => total + Number(payout.amount), 0) * 100) / 100;
}
