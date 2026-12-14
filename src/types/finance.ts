export type CurrencyCode = 'EUR' | 'USD' | 'MXN';
export type SplitMode = 'proportional' | 'equal';
export type PayPeriods = 12 | 14;
export type TransactionType = 'expense' | 'income';
export type PaidByOption =
  | 'Cuenta Común'
  | 'Titular 1'
  | 'Titular 2'
  | 'Ahorro Común'
  | 'Fondo Inversión'
  | 'Cuenta Remunerada';
export type PaymentMethod = 'Tarjeta' | 'Transferencia' | 'Efectivo' | 'Domiciliación';
export type BillFrequency = 'Anual' | 'Semestral' | 'Trimestral' | 'Bimestral';
export type HolderOption = 'Titular 1' | 'Titular 2';
export type FixedExpenseGroup = 'loans' | 'utilities';

export interface FixedExpenseItem {
  id: string;
  name: string;
  amount: number;
  group: FixedExpenseGroup;
}

export interface AccountOpeningBalances {
  jointExpenses: number;
  annualBills: number;
  commonSavings: number;
  investment: number;
  remunerated: number;
  personal1: number;
  personal2: number;
}

export const DEFAULT_OPENING_BALANCES: AccountOpeningBalances = {
  jointExpenses: 0,
  annualBills: 0,
  commonSavings: 0,
  investment: 0,
  remunerated: 0,
  personal1: 0,
  personal2: 0,
};

export const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const EXPENSE_CATEGORIES = [
  'Hipotecas',
  'Préstamos fijos',
  'Suministros hogar',
  'Super / Ocio familiar',
  'Gastos Niños',
  'Personal Titular 1',
  'Personal Titular 2',
  'Ahorro / Inversión',
  'Otros',
] as const;

export const INCOME_CATEGORIES = [
  'Nómina',
  'Paga Extra',
  'Reembolso',
  'Ahorro / Inversión',
  'Otros ingresos',
] as const;

export const ANNUAL_BILL_CATEGORIES = [
  'Vivienda / IBI',
  'Seguros',
  'Vehículo',
  'Agua / Suministros',
  'Impuestos / Hacienda',
  'Otros',
] as const;

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Domiciliación',
  'Tarjeta',
  'Transferencia',
  'Efectivo',
];

export const CURRENCIES: { code: CurrencyCode; label: string; locale: string }[] = [
  { code: 'EUR', label: 'Euro (€)', locale: 'es-ES' },
  { code: 'USD', label: 'Dólar ($)', locale: 'en-US' },
  { code: 'MXN', label: 'Peso mexicano ($)', locale: 'es-MX' },
];

export interface HouseholdConfig {
  ownerId: string;
  householdName: string;
  currency: CurrencyCode;
  holder1Name: string;
  holder1Income: number;
  holder1PayPeriods: PayPeriods;
  holder1ExtraReserve: number;
  holder1PersonalBudget: number;
  holder2Name: string;
  holder2Income: number;
  holder2PayPeriods: PayPeriods;
  holder2ExtraReserve: number;
  holder2PersonalBudget: number;
  commonPctTarget: number;
  splitMode: SplitMode;
  mortgageMonthly: number;
  loansMonthly: number;
  utilitiesMonthly: number;
  fixedBillsMonthly: number;
  weeklyGroceriesBudget: number;
  investmentMonthly: number;
  commonSavingsMonthly: number;
  diningDaysPerMonth: number;
  diningPricePerDay: number;
  morningClubDays: number;
  morningClubPricePerDay: number;
  extracurricularCount: number;
  extracurricularPrice: number;
  otherChildrenMonthly: number;
  fixedItems?: FixedExpenseItem[];
  openingBalances?: AccountOpeningBalances;
  sharedWithEmail: string;
  seededDemo: boolean;
}

export interface MonthlySnapshot {
  monthKey: string;
  ownerId: string;
  holder1Name: string;
  holder1Income: number;
  holder1PayPeriods: PayPeriods;
  holder1ExtraReserve: number;
  holder1PersonalBudget: number;
  holder2Name: string;
  holder2Income: number;
  holder2PayPeriods: PayPeriods;
  holder2ExtraReserve: number;
  holder2PersonalBudget: number;
  commonPctTarget: number;
  splitMode: SplitMode;
  mortgageMonthly: number;
  loansMonthly: number;
  utilitiesMonthly: number;
  fixedBillsMonthly: number;
  weeklyGroceriesBudget: number;
  investmentMonthly: number;
  commonSavingsMonthly: number;
  diningDaysPerMonth: number;
  diningPricePerDay: number;
  morningClubDays: number;
  morningClubPricePerDay: number;
  extracurricularCount: number;
  extracurricularPrice: number;
  otherChildrenMonthly: number;
  fixedItems?: FixedExpenseItem[];
}

export interface TicketTransaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  monthKey: string;
  paidBy: PaidByOption;
  paymentMethod: PaymentMethod;
}

export interface AnnualBill {
  id: string;
  ownerId: string;
  name: string;
  amount: number;
  frequency: BillFrequency;
  dueMonth: string;
  category: string;
}

export interface ExtraPaycheck {
  id: string;
  ownerId: string;
  holder: HolderOption;
  label: string;
  amount: number;
  month: string;
  pctCommon: number;
  pctInvestment: number;
  pctSavings: number;
  pctPersonal: number;
}

export interface JointCategoryRow {
  id: number;
  name: string;
  subtitle: string;
  accountGroup: 'Gastos Mensuales' | 'Recibos Anuales' | 'Ahorro e Inversión';
  t1Amount: number;
  t2Amount: number;
  totalAmount: number;
}

export interface HouseholdAccountsSummary {
  realSalary1: number;
  realSalary2: number;
  totalRealSalary: number;
  extraReserve1: number;
  extraReserve2: number;
  base1: number;
  base2: number;
  totalBase: number;
  prop1: number;
  prop2: number;
  mortgageMonthly: number;
  loansMonthly: number;
  utilitiesFixedMonthly: number;
  groceriesMonthly: number;
  diningMonthly: number;
  morningClubMonthly: number;
  extracurricularMonthly: number;
  schoolTotalMonthly: number;
  childrenTotalMonthly: number;
  jointExpensesMonthly: number;
  jointExpensesT1: number;
  jointExpensesT2: number;
  annualProvisionMonthly: number;
  annualProvisionT1: number;
  annualProvisionT2: number;
  commonSavingsMonthly: number;
  commonSavingsT1: number;
  commonSavingsT2: number;
  investmentMonthly: number;
  investmentT1: number;
  investmentT2: number;
  jointTotalMonthly: number;
  jointT1Contribution: number;
  jointT2Contribution: number;
  personalT1Remaining: number;
  personalT2Remaining: number;
  jointPctOfBase: number;
  jointBreakdown: JointCategoryRow[];
}

export const FIELD_LIMITS = {
  householdNameMax: 80,
  holderNameMax: 40,
  categoryMax: 40,
  descriptionMax: 120,
  billNameMax: 80,
  extraLabelMax: 60,
  dueMonthMax: 20,
  datePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  monthKeyPattern: /^[0-9]{4}-[0-9]{2}$/,
  maxAmount: 10000000,
  maxBillAmount: 1000000,
} as const;

export function getFrequencyDivisor(freq: BillFrequency): number {
  switch (freq) {
    case 'Anual':
      return 12;
    case 'Semestral':
      return 6;
    case 'Trimestral':
      return 3;
    case 'Bimestral':
      return 2;
  }
}

/** Returns true if a bill with dueMonth & frequency has a scheduled charge in monthIndex (0..11). */
export function isBillDueInMonthIndex(bill: AnnualBill, monthIndex: number): boolean {
  const dueIdx = MONTH_NAMES.findIndex(
    (m) => m.toLowerCase() === bill.dueMonth.trim().toLowerCase()
  );
  if (dueIdx === -1) return false;
  const step = getFrequencyDivisor(bill.frequency);
  return ((monthIndex - dueIdx + 12) % step) === 0;
}

/** Returns the outflow for a bill in monthIndex (0..11), prorating bills without a fixed month. */
export function getBillOutflowInMonthIndex(bill: AnnualBill, monthIndex: number): number {
  const dueIdx = MONTH_NAMES.findIndex(
    (m) => m.toLowerCase() === bill.dueMonth.trim().toLowerCase()
  );
  if (dueIdx === -1) {
    return bill.amount / getFrequencyDivisor(bill.frequency);
  }
  return isBillDueInMonthIndex(bill, monthIndex) ? bill.amount : 0;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeHouseholdAccounts(
  config: HouseholdConfig,
  annualBills: AnnualBill[]
): HouseholdAccountsSummary {
  const realSalary1 = round2(Math.max(0, config.holder1Income));
  const realSalary2 = round2(Math.max(0, config.holder2Income));
  const totalRealSalary = round2(realSalary1 + realSalary2);

  const extraReserve1 = round2(Math.min(realSalary1, Math.max(0, config.holder1ExtraReserve)));
  const extraReserve2 = round2(Math.min(realSalary2, Math.max(0, config.holder2ExtraReserve)));

  const base1 = round2(realSalary1 - extraReserve1);
  const base2 = round2(realSalary2 - extraReserve2);
  const totalBase = round2(base1 + base2);

  const prop1 =
    config.splitMode === 'equal' ? 0.5 : totalBase > 0 ? base1 / totalBase : 0.5;
  const prop2 = 1 - prop1;

  const mortgageMonthly = round2(Math.max(0, config.mortgageMonthly));
  const loansMonthly = round2(Math.max(0, config.loansMonthly));
  const utilitiesFixedMonthly = round2(Math.max(0, config.utilitiesMonthly));
  const groceriesMonthly = round2(Math.max(0, config.weeklyGroceriesBudget * 4.33));

  const diningMonthly = round2(Math.max(0, config.diningDaysPerMonth * config.diningPricePerDay));
  const morningClubMonthly = round2(
    Math.max(0, config.morningClubDays * config.morningClubPricePerDay)
  );
  const extracurricularMonthly = round2(
    Math.max(0, config.extracurricularCount * config.extracurricularPrice)
  );
  const schoolTotalMonthly = round2(diningMonthly + morningClubMonthly + extracurricularMonthly);
  const childrenTotalMonthly = round2(schoolTotalMonthly + Math.max(0, config.otherChildrenMonthly));

  const annualProvisionMonthly = round2(
    annualBills.reduce((sum, bill) => sum + bill.amount / getFrequencyDivisor(bill.frequency), 0)
  );
  const commonSavingsMonthly = round2(Math.max(0, config.commonSavingsMonthly));
  const investmentMonthly = round2(Math.max(0, config.investmentMonthly));

  const split = (total: number): [number, number] => {
    const a = round2(total * prop1);
    const b = round2(total - a);
    return [a, b];
  };

  const [mT1, mT2] = split(mortgageMonthly);
  const [lT1, lT2] = split(loansMonthly);
  const [uT1, uT2] = split(utilitiesFixedMonthly);
  const [gT1, gT2] = split(groceriesMonthly);
  const [cT1, cT2] = split(childrenTotalMonthly);

  const jointExpensesMonthly = round2(
    mortgageMonthly + loansMonthly + utilitiesFixedMonthly + groceriesMonthly + childrenTotalMonthly
  );
  const jointExpensesT1 = round2(mT1 + lT1 + uT1 + gT1 + cT1);
  const jointExpensesT2 = round2(mT2 + lT2 + uT2 + gT2 + cT2);

  const [annualProvisionT1, annualProvisionT2] = split(annualProvisionMonthly);
  const [commonSavingsT1, commonSavingsT2] = split(commonSavingsMonthly);
  const [investmentT1, investmentT2] = split(investmentMonthly);

  const jointTotalMonthly = round2(
    jointExpensesMonthly + annualProvisionMonthly + commonSavingsMonthly + investmentMonthly
  );
  const jointT1Contribution = round2(
    jointExpensesT1 + annualProvisionT1 + commonSavingsT1 + investmentT1
  );
  const jointT2Contribution = round2(
    jointExpensesT2 + annualProvisionT2 + commonSavingsT2 + investmentT2
  );

  const personalT1Remaining = round2(base1 - jointT1Contribution);
  const personalT2Remaining = round2(base2 - jointT2Contribution);

  const jointPctOfBase =
    totalBase > 0 ? Math.round((jointTotalMonthly / totalBase) * 1000) / 10 : 0;

  const jointBreakdown: JointCategoryRow[] = [
    {
      id: 1,
      name: '1. Hipotecas de los dos',
      subtitle: 'Cuenta Conjunta Gastos · Cuota mensual hipotecaria',
      accountGroup: 'Gastos Mensuales',
      t1Amount: mT1,
      t2Amount: mT2,
      totalAmount: mortgageMonthly,
    },
    {
      id: 2,
      name: '2. Préstamos fijos',
      subtitle: 'Cuenta Conjunta Gastos · Coche / moto y préstamos fijos',
      accountGroup: 'Gastos Mensuales',
      t1Amount: lT1,
      t2Amount: lT2,
      totalAmount: loansMonthly,
    },
    {
      id: 3,
      name: '3. Suministros fijos del hogar',
      subtitle: 'Cuenta Conjunta Gastos · Comunidad, luz, internet, agua, Netflix',
      accountGroup: 'Gastos Mensuales',
      t1Amount: uT1,
      t2Amount: uT2,
      totalAmount: utilitiesFixedMonthly,
    },
    {
      id: 4,
      name: '4. Supermercado y ocio familiar',
      subtitle: 'Cuenta Conjunta Gastos · Compra semanal y salidas en familia',
      accountGroup: 'Gastos Mensuales',
      t1Amount: gT1,
      t2Amount: gT2,
      totalAmount: groceriesMonthly,
    },
    {
      id: 5,
      name: '5. Gastos de los niños',
      subtitle: 'Cuenta Conjunta Gastos · Colegio (comedor, aula matinal, extraescolares) + actividades fuera',
      accountGroup: 'Gastos Mensuales',
      t1Amount: cT1,
      t2Amount: cT2,
      totalAmount: childrenTotalMonthly,
    },
    {
      id: 6,
      name: '6. Cuenta de Recibos Anuales',
      subtitle: 'Cuenta aparte para seguros, IBI, vehículos y recibos anuales',
      accountGroup: 'Recibos Anuales',
      t1Amount: annualProvisionT1,
      t2Amount: annualProvisionT2,
      totalAmount: annualProvisionMonthly,
    },
    {
      id: 7,
      name: '7. Cuenta Conjunta de Ahorro',
      subtitle: 'Colchón mensual en cuenta de ahorro común',
      accountGroup: 'Ahorro e Inversión',
      t1Amount: commonSavingsT1,
      t2Amount: commonSavingsT2,
      totalAmount: commonSavingsMonthly,
    },
    {
      id: 8,
      name: '8. Fondo de Inversión Conjunto',
      subtitle: 'Aportación mensual a fondo de inversión',
      accountGroup: 'Ahorro e Inversión',
      t1Amount: investmentT1,
      t2Amount: investmentT2,
      totalAmount: investmentMonthly,
    },
  ];

  return {
    realSalary1,
    realSalary2,
    totalRealSalary,
    extraReserve1,
    extraReserve2,
    base1,
    base2,
    totalBase,
    prop1,
    prop2,
    mortgageMonthly,
    loansMonthly,
    utilitiesFixedMonthly,
    groceriesMonthly,
    diningMonthly,
    morningClubMonthly,
    extracurricularMonthly,
    schoolTotalMonthly,
    childrenTotalMonthly,
    jointExpensesMonthly,
    jointExpensesT1,
    jointExpensesT2,
    annualProvisionMonthly,
    annualProvisionT1,
    annualProvisionT2,
    commonSavingsMonthly,
    commonSavingsT1,
    commonSavingsT2,
    investmentMonthly,
    investmentT1,
    investmentT2,
    jointTotalMonthly,
    jointT1Contribution,
    jointT2Contribution,
    personalT1Remaining,
    personalT2Remaining,
    jointPctOfBase,
    jointBreakdown,
  };
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const meta = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: meta.code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  if (!FIELD_LIMITS.monthKeyPattern.test(monthKey)) return monthKey;
  const [year, month] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1)
  );
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  if (!FIELD_LIMITS.monthKeyPattern.test(monthKey)) return getCurrentMonthKey();
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(year, month - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function resolveEffectiveMonthConfig(
  baseConfig: HouseholdConfig,
  snapshots: MonthlySnapshot[],
  monthKey: string
): { config: HouseholdConfig; sourceMonthKey: string | null; isExactSnapshot: boolean } {
  const sorted = [...snapshots].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  const exact = sorted.find((s) => s.monthKey === monthKey);
  const inherited =
    exact ?? [...sorted].reverse().find((s) => s.monthKey <= monthKey) ?? null;

  if (!inherited) {
    return { config: baseConfig, sourceMonthKey: null, isExactSnapshot: false };
  }

  return {
    config: {
      ownerId: baseConfig.ownerId,
      householdName: baseConfig.householdName,
      currency: baseConfig.currency,
      sharedWithEmail: baseConfig.sharedWithEmail,
      seededDemo: baseConfig.seededDemo,
      holder1Name: inherited.holder1Name,
      holder1Income: inherited.holder1Income,
      holder1PayPeriods: inherited.holder1PayPeriods,
      holder1ExtraReserve: inherited.holder1ExtraReserve,
      holder1PersonalBudget: inherited.holder1PersonalBudget,
      holder2Name: inherited.holder2Name,
      holder2Income: inherited.holder2Income,
      holder2PayPeriods: inherited.holder2PayPeriods,
      holder2ExtraReserve: inherited.holder2ExtraReserve,
      holder2PersonalBudget: inherited.holder2PersonalBudget,
      commonPctTarget: inherited.commonPctTarget,
      splitMode: inherited.splitMode,
      mortgageMonthly: inherited.mortgageMonthly,
      loansMonthly: inherited.loansMonthly,
      utilitiesMonthly: inherited.utilitiesMonthly,
      fixedBillsMonthly: inherited.fixedBillsMonthly,
      weeklyGroceriesBudget: inherited.weeklyGroceriesBudget,
      investmentMonthly: inherited.investmentMonthly,
      commonSavingsMonthly: inherited.commonSavingsMonthly,
      diningDaysPerMonth: inherited.diningDaysPerMonth,
      diningPricePerDay: inherited.diningPricePerDay,
      morningClubDays: inherited.morningClubDays,
      morningClubPricePerDay: inherited.morningClubPricePerDay,
      extracurricularCount: inherited.extracurricularCount,
      extracurricularPrice: inherited.extracurricularPrice,
      otherChildrenMonthly: inherited.otherChildrenMonthly,
      fixedItems: inherited.fixedItems ?? baseConfig.fixedItems,
      openingBalances: baseConfig.openingBalances,
    },
    sourceMonthKey: inherited.monthKey,
    isExactSnapshot: Boolean(exact),
  };
}

export function deriveFixedItemsFromConfig(config: {
  fixedItems?: FixedExpenseItem[];
  loansMonthly: number;
  utilitiesMonthly: number;
}): FixedExpenseItem[] {
  if (Array.isArray(config.fixedItems)) {
    return config.fixedItems.map((item) => ({ ...item }));
  }
  const derived: FixedExpenseItem[] = [];
  if (config.loansMonthly > 0) {
    derived.push({
      id: 'legacy-loans',
      name: 'Préstamos fijos',
      amount: config.loansMonthly,
      group: 'loans',
    });
  }
  if (config.utilitiesMonthly > 0) {
    derived.push({
      id: 'legacy-utilities',
      name: 'Suministros fijos',
      amount: config.utilitiesMonthly,
      group: 'utilities',
    });
  }
  return derived;
}
