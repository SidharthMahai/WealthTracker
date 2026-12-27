export type FundRecord = {
  manualCurrentValue?: number;
  fundId: string;
  name: string;
  category: string;
  assetType: string;
  folioNumber: string;
  accountNumber: string;
  ifscCode: string;
  startDate: string;
  statementDate: string;
  latestNavDate: string;
  currentUnits: number;
  latestNav: number;
  holdingCost: number;
  currentValue: number;
  profitLoss: number;
  absoluteReturn: number;
};

export type TransactionRecord = {
  rowId: string;
  entryId: string;
  transactionDate: string;
  financialYear: string;
  fundId: string;
  fundName: string;
  transactionType: string;
  direction: "Contribution" | "Redemption";
  normalizedAmount: number;
  cashAmountExact: number;
  statementAmount: number;
  charges: number;
  units: number;
  nav: number;
  balanceUnits: number;
  folioNumber: string;
  notes: string;
  sourceFile: string;
};

export type FundSummary = {
  startDate: string;
  fundId: string;
  name: string;
  category: string;
  assetType: string;
  folioNumber: string;
  accountNumber: string;
  ifscCode: string;
  statementDate: string;
  latestNavDate: string;
  currentUnits: number;
  latestNav: number;
  stockPriceUsd?: number;
  stockFxInrPerUsd?: number;
  stockAsOf?: string;
  bankBalanceUsd?: number;
  bankFxInrPerUsd?: number;
  bankAsOf?: string;
  totalContributions: number;
  totalRedemptions: number;
  netCashFlow: number;
  totalInvested: number;
  currentValue: number;
  profitLoss: number;
  absoluteReturn: number;
  transactionCount: number;
};

export type FundOption = {
  fundId: string;
  name: string;
  assetType: string;
};

export type DashboardData = {
  workbookName: string;
  workbookPath: string;
  metrics: {
    mutualFundPurchaseValue: number;
    mutualFundCurrentValue: number;
    mutualFundProfitLoss: number;
    mutualFundAbsoluteReturn: number;
    schemePurchaseValue: number;
    schemeCurrentValue: number;
    schemeInterestCredited: number;
    schemeAbsoluteReturn: number;
    stockCurrentValue: number;
    netWorthCurrentValue: number;
  };
  funds: FundOption[];
  fundSummaries: FundSummary[];
  fundChart: Array<{
    fundId: string;
    name: string;
    invested: number;
    currentValue: number;
  }>;
  portfolioFlowChart: Array<{
    period: string;
    purchaseValue: number;
    currentValue: number;
    currentValueGain: number | null;
    currentValueLoss: number | null;
  }>;
  yearlyChart: Array<{
    financialYear: string;
    contributions: number;
    redemptions: number;
    netCashFlow: number;
    transactionCount: number;
  }>;
  categoryChart: Array<{
    category: string;
    currentValue: number;
  }>;
  transactions: TransactionRecord[];
};

export type BudgetPlannerItem = {
  itemId: string;
  category: string;
  type: "Fixed" | "Variable";
  monthlyAmountUsd: number;
  notes: string;
};

export type BudgetPlannerData = {
  workbookName: string;
  workbookPath: string;
  items: BudgetPlannerItem[];
  totals: {
    fixedMonthlyUsd: number;
    variableMonthlyUsd: number;
    totalMonthlyUsd: number;
  };
};

export type NewTransactionInput = {
  transactionDate: string;
  fundId: string;
  amountInvested: number;
  direction?: "Contribution" | "Redemption";
  transactionType?: string;
  units?: number;
  nav?: number;
  currentNav?: number;
};

export type NewFundInput = {
  name: string;
  category: string;
  assetType: string;
  folioNumber?: string;
  accountNumber?: string;
  ifscCode?: string;
  startDate: string;
  latestNav?: number;
  currentBalance?: number;
};

export type NewBudgetPlannerItemInput = {
  category: string;
  type: "Fixed" | "Variable";
  monthlyAmountUsd: number;
  notes?: string;
};
