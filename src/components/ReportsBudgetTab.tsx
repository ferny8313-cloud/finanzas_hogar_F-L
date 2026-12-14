import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import {
  computeHouseholdAccounts,
  DEFAULT_OPENING_BALANCES,
  formatMoney,
  formatMonthLabel,
  getBillOutflowInMonthIndex,
  getFrequencyDivisor,
  isBillDueInMonthIndex,
  MONTH_NAMES,
  resolveEffectiveMonthConfig,
  type AccountOpeningBalances,
  type AnnualBill,
  type CurrencyCode,
  type HouseholdConfig,
  type MonthlySnapshot,
  type TicketTransaction,
} from '../types/finance';

interface ReportsBudgetTabProps {
  baseConfig: HouseholdConfig;
  monthlySnapshots: MonthlySnapshot[];
  annualBills: AnnualBill[];
  transactions: TicketTransaction[];
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  onGoToTickets: () => void;
  onSaveOpeningBalances: (balances: AccountOpeningBalances) => Promise<void>;
}

type ReportScope = 'monthly' | 'annual' | 'accounts';

interface BudgetLineSpec {
  id: string;
  label: string;
  group: 'Fijo común' | 'Consumo común' | 'Personal';
  isFixedRecurring: boolean;
  budgeted: number;
  recordedTickets: number;
  effectiveActual: number;
  deviation: number;
  pctUsed: number;
  status: 'Cumplido' | 'En límite' | 'Excedido' | 'Sin presupuesto' | 'Sin movimientos';
}

interface MonthReportSummary {
  monthKey: string;
  incomeTotal: number;
  budgetedExpensesTotal: number;
  savingsAndAnnualProvision: number;
  recordedTicketsTotal: number;
  effectiveActualTotal: number;
  deviationTotal: number;
  ticketCount: number;
  lines: BudgetLineSpec[];
}

const LINE_ORDER = [
  'Hipotecas',
  'Préstamos fijos',
  'Suministros hogar',
  'Super / Ocio familiar',
  'Gastos Niños',
  'Personal Titular 1',
  'Personal Titular 2',
  'Otros',
] as const;

type LineKey = (typeof LINE_ORDER)[number];

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function classifyExpenseTicket(tx: TicketTransaction): LineKey {
  if (tx.paidBy === 'Titular 1' || tx.category === 'Personal Titular 1') {
    return 'Personal Titular 1';
  }
  if (tx.paidBy === 'Titular 2' || tx.category === 'Personal Titular 2') {
    return 'Personal Titular 2';
  }
  if (tx.category === 'Hipotecas') return 'Hipotecas';
  if (tx.category === 'Préstamos fijos') return 'Préstamos fijos';
  if (tx.category === 'Suministros hogar') return 'Suministros hogar';
  if (tx.category === 'Super / Ocio familiar' || tx.category === 'Super / Ocio') {
    return 'Super / Ocio familiar';
  }
  if (tx.category === 'Gastos Niños') return 'Gastos Niños';
  return 'Otros';
}

function computeStatus(
  budgeted: number,
  effectiveActual: number
): BudgetLineSpec['status'] {
  if (budgeted <= 0 && effectiveActual <= 0) return 'Sin movimientos';
  if (budgeted <= 0 && effectiveActual > 0) return 'Sin presupuesto';
  if (effectiveActual > budgeted + 0.005) return 'Excedido';
  const ratio = effectiveActual / budgeted;
  if (ratio >= 0.85) return 'En límite';
  return 'Cumplido';
}

function buildMonthReport(
  baseConfig: HouseholdConfig,
  monthlySnapshots: MonthlySnapshot[],
  annualBills: AnnualBill[],
  transactions: TicketTransaction[],
  monthKey: string,
  assumeFixedPaidWhenNoTickets: boolean
): MonthReportSummary {
  const effective = resolveEffectiveMonthConfig(baseConfig, monthlySnapshots, monthKey);
  const summary = computeHouseholdAccounts(effective.config, annualBills);

  const monthExpenses = transactions.filter(
    (tx) =>
      tx.monthKey === monthKey &&
      tx.type === 'expense' &&
      tx.paidBy !== 'Ahorro Común' &&
      tx.paidBy !== 'Fondo Inversión' &&
      tx.paidBy !== 'Cuenta Remunerada'
  );
  const monthPersonalIncome1 = transactions
    .filter((tx) => tx.monthKey === monthKey && tx.type === 'income' && tx.paidBy === 'Titular 1')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const monthPersonalIncome2 = transactions
    .filter((tx) => tx.monthKey === monthKey && tx.type === 'income' && tx.paidBy === 'Titular 2')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const recordedByLine: Record<LineKey, number> = {
    Hipotecas: 0,
    'Préstamos fijos': 0,
    'Suministros hogar': 0,
    'Super / Ocio familiar': 0,
    'Gastos Niños': 0,
    'Personal Titular 1': 0,
    'Personal Titular 2': 0,
    Otros: 0,
  };

  for (const tx of monthExpenses) {
    const key = classifyExpenseTicket(tx);
    recordedByLine[key] = round2(recordedByLine[key] + tx.amount);
  }

  const lineDefs: {
    id: LineKey;
    label: string;
    group: BudgetLineSpec['group'];
    isFixedRecurring: boolean;
    budgeted: number;
  }[] = [
    {
      id: 'Hipotecas',
      label: '1. Hipotecas',
      group: 'Fijo común',
      isFixedRecurring: true,
      budgeted: summary.mortgageMonthly,
    },
    {
      id: 'Préstamos fijos',
      label: '2. Préstamos fijos',
      group: 'Fijo común',
      isFixedRecurring: true,
      budgeted: summary.loansMonthly,
    },
    {
      id: 'Suministros hogar',
      label: '3. Suministros hogar',
      group: 'Fijo común',
      isFixedRecurring: true,
      budgeted: summary.utilitiesFixedMonthly,
    },
    {
      id: 'Super / Ocio familiar',
      label: '4. Supermercado y ocio',
      group: 'Consumo común',
      isFixedRecurring: false,
      budgeted: summary.groceriesMonthly,
    },
    {
      id: 'Gastos Niños',
      label: '5. Gastos de los niños',
      group: 'Consumo común',
      isFixedRecurring: false,
      budgeted: summary.childrenTotalMonthly,
    },
    {
      id: 'Personal Titular 1',
      label: `6. Personal ${effective.config.holder1Name}`,
      group: 'Personal',
      isFixedRecurring: false,
      budgeted: round2(Math.max(0, summary.personalT1Remaining + monthPersonalIncome1)),
    },
    {
      id: 'Personal Titular 2',
      label: `7. Personal ${effective.config.holder2Name}`,
      group: 'Personal',
      isFixedRecurring: false,
      budgeted: round2(Math.max(0, summary.personalT2Remaining + monthPersonalIncome2)),
    },
    {
      id: 'Otros',
      label: '8. Otros gastos no previstos',
      group: 'Consumo común',
      isFixedRecurring: false,
      budgeted: 0,
    },
  ];

  const lines: BudgetLineSpec[] = lineDefs.map((def) => {
    const recorded = recordedByLine[def.id];
    const effectiveActual =
      def.isFixedRecurring && assumeFixedPaidWhenNoTickets && recorded === 0
        ? def.budgeted
        : recorded;
    const deviation = round2(effectiveActual - def.budgeted);
    const pctUsed = def.budgeted > 0 ? Math.round((effectiveActual / def.budgeted) * 100) : 0;
    return {
      id: def.id,
      label: def.label,
      group: def.group,
      isFixedRecurring: def.isFixedRecurring,
      budgeted: def.budgeted,
      recordedTickets: recorded,
      effectiveActual,
      deviation,
      pctUsed,
      status: computeStatus(def.budgeted, effectiveActual),
    };
  });

  const budgetedExpensesTotal = round2(lines.reduce((sum, l) => sum + l.budgeted, 0));
  const recordedTicketsTotal = round2(lines.reduce((sum, l) => sum + l.recordedTickets, 0));
  const effectiveActualTotal = round2(lines.reduce((sum, l) => sum + l.effectiveActual, 0));
  const deviationTotal = round2(effectiveActualTotal - budgetedExpensesTotal);
  const savingsAndAnnualProvision = round2(
    summary.commonSavingsMonthly + summary.investmentMonthly + summary.annualProvisionMonthly
  );

  return {
    monthKey,
    incomeTotal: summary.totalRealSalary,
    budgetedExpensesTotal,
    savingsAndAnnualProvision,
    recordedTicketsTotal,
    effectiveActualTotal,
    deviationTotal,
    ticketCount: monthExpenses.length,
    lines,
  };
}

function formatSignedMoney(amount: number, currency: CurrencyCode): string {
  if (Math.abs(amount) < 0.005) return formatMoney(0, currency);
  const prefix = amount > 0 ? '+' : '−';
  return `${prefix}${formatMoney(Math.abs(amount), currency)}`;
}

function statusTextColor(status: BudgetLineSpec['status']): string {
  switch (status) {
    case 'Excedido':
    case 'Sin presupuesto':
      return 'text-red-700';
    case 'En límite':
      return 'text-amber-700';
    case 'Cumplido':
      return 'text-emerald-700';
    case 'Sin movimientos':
      return 'text-slate-500';
  }
}

export function ReportsBudgetTab({
  baseConfig,
  monthlySnapshots,
  annualBills,
  transactions,
  selectedMonth,
  onSelectMonth,
  onGoToTickets,
  onSaveOpeningBalances,
}: ReportsBudgetTabProps) {
  const [scope, setScope] = useState<ReportScope>('monthly');
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    Number(selectedMonth.slice(0, 4)) || new Date().getFullYear()
  );
  const [assumeFixedPaid, setAssumeFixedPaid] = useState<boolean>(true);
  const [openingDraft, setOpeningDraft] = useState<AccountOpeningBalances>(
    baseConfig.openingBalances ?? DEFAULT_OPENING_BALANCES
  );
  const [savingOpening, setSavingOpening] = useState(false);
  const [savedOpeningNotice, setSavedOpeningNotice] = useState(false);

  useEffect(() => {
    setOpeningDraft(baseConfig.openingBalances ?? DEFAULT_OPENING_BALANCES);
    setSavedOpeningNotice(false);
  }, [baseConfig.openingBalances]);

  const activeYear = scope === 'monthly' ? Number(selectedMonth.slice(0, 4)) : selectedYear;

  const monthlyReport = useMemo(
    () =>
      buildMonthReport(
        baseConfig,
        monthlySnapshots,
        annualBills,
        transactions,
        selectedMonth,
        assumeFixedPaid
      ),
    [baseConfig, monthlySnapshots, annualBills, transactions, selectedMonth, assumeFixedPaid]
  );

  const annualMonths = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const m = String(idx + 1).padStart(2, '0');
      const monthKey = `${activeYear}-${m}`;
      return buildMonthReport(
        baseConfig,
        monthlySnapshots,
        annualBills,
        transactions,
        monthKey,
        assumeFixedPaid
      );
    });
  }, [baseConfig, monthlySnapshots, annualBills, transactions, activeYear, assumeFixedPaid]);

  const annualAggregated = useMemo(() => {
    const lineTotals: BudgetLineSpec[] = LINE_ORDER.map((id, index) => {
      const first = annualMonths[0].lines[index];
      const budgeted = round2(annualMonths.reduce((s, m) => s + m.lines[index].budgeted, 0));
      const recordedTickets = round2(
        annualMonths.reduce((s, m) => s + m.lines[index].recordedTickets, 0)
      );
      const effectiveActual = round2(
        annualMonths.reduce((s, m) => s + m.lines[index].effectiveActual, 0)
      );
      const deviation = round2(effectiveActual - budgeted);
      const pctUsed = budgeted > 0 ? Math.round((effectiveActual / budgeted) * 100) : 0;
      return {
        id,
        label: first.label,
        group: first.group,
        isFixedRecurring: first.isFixedRecurring,
        budgeted,
        recordedTickets,
        effectiveActual,
        deviation,
        pctUsed,
        status: computeStatus(budgeted, effectiveActual),
      };
    });

    const incomeTotal = round2(annualMonths.reduce((s, m) => s + m.incomeTotal, 0));
    const budgetedExpensesTotal = round2(
      annualMonths.reduce((s, m) => s + m.budgetedExpensesTotal, 0)
    );
    const effectiveActualTotal = round2(
      annualMonths.reduce((s, m) => s + m.effectiveActualTotal, 0)
    );
    const deviationTotal = round2(effectiveActualTotal - budgetedExpensesTotal);
    const savingsAndAnnualProvision = round2(
      annualMonths.reduce((s, m) => s + m.savingsAndAnnualProvision, 0)
    );
    const ticketCount = annualMonths.reduce((s, m) => s + m.ticketCount, 0);

    return {
      incomeTotal,
      budgetedExpensesTotal,
      effectiveActualTotal,
      deviationTotal,
      savingsAndAnnualProvision,
      ticketCount,
      lines: lineTotals,
    };
  }, [annualMonths]);

  const activeLines = scope === 'monthly' ? monthlyReport.lines : annualAggregated.lines;
  const activeBudgeted =
    scope === 'monthly'
      ? monthlyReport.budgetedExpensesTotal
      : annualAggregated.budgetedExpensesTotal;
  const activeActual =
    scope === 'monthly'
      ? monthlyReport.effectiveActualTotal
      : annualAggregated.effectiveActualTotal;
  const activeDeviation =
    scope === 'monthly' ? monthlyReport.deviationTotal : annualAggregated.deviationTotal;
  const activeIncome =
    scope === 'monthly' ? monthlyReport.incomeTotal : annualAggregated.incomeTotal;
  const activeSavingsPlanned =
    scope === 'monthly'
      ? monthlyReport.savingsAndAnnualProvision
      : annualAggregated.savingsAndAnnualProvision;

  const activePctUsed = activeBudgeted > 0 ? Math.round((activeActual / activeBudgeted) * 100) : 0;
  const linesWithBudget = activeLines.filter((l) => l.budgeted > 0 || l.effectiveActual > 0);
  const exceededCount = linesWithBudget.filter(
    (l) => l.status === 'Excedido' || l.status === 'Sin presupuesto'
  ).length;
  const compliantCount = linesWithBudget.length - exceededCount;
  const netRemainingAfterActual = round2(activeIncome - activeActual);

  const selectedMonthAnnualBills = useMemo(() => {
    const monthIndex = Number(selectedMonth.slice(5, 7)) - 1;
    const monthName = MONTH_NAMES[monthIndex] ?? '';
    const dueBills =
      monthIndex >= 0 && monthIndex < 12
        ? annualBills.filter((b) => isBillDueInMonthIndex(b, monthIndex))
        : [];
    const dueTotal = round2(dueBills.reduce((sum, b) => sum + b.amount, 0));
    const monthlyProvision = round2(
      annualBills.reduce((sum, b) => sum + b.amount / getFrequencyDivisor(b.frequency), 0)
    );
    return { monthName, dueBills, dueTotal, monthlyProvision };
  }, [annualBills, selectedMonth]);

  const accountEvolution = useMemo(() => {
    let balJoint = round2(openingDraft.jointExpenses);
    let balAnnual = round2(openingDraft.annualBills);
    let balSavings = round2(openingDraft.commonSavings);
    let balInvestment = round2(openingDraft.investment);
    let balRemunerated = round2(openingDraft.remunerated ?? 0);
    let balPersonal1 = round2(openingDraft.personal1);
    let balPersonal2 = round2(openingDraft.personal2);
    let minAnnualBalance = balAnnual;
    let minAnnualMonth = MONTH_NAMES[0] as string;

    const rows = Array.from({ length: 12 }, (_, idx) => {
      const mStr = String(idx + 1).padStart(2, '0');
      const monthKey = `${activeYear}-${mStr}`;
      const effective = resolveEffectiveMonthConfig(baseConfig, monthlySnapshots, monthKey);
      const summary = computeHouseholdAccounts(effective.config, annualBills);
      const report = annualMonths[idx];

      const jointOutflow = round2(
        report.lines
          .filter((l) => l.group !== 'Personal')
          .reduce((s, l) => s + l.effectiveActual, 0)
      );
      const jointInflow = summary.jointExpensesMonthly;
      balJoint = round2(balJoint + jointInflow - jointOutflow);

      const annualInflow = summary.annualProvisionMonthly;
      const annualOutflow = round2(
        annualBills.reduce((s, b) => s + getBillOutflowInMonthIndex(b, idx), 0)
      );
      balAnnual = round2(balAnnual + annualInflow - annualOutflow);
      if (balAnnual < minAnnualBalance) {
        minAnnualBalance = balAnnual;
        minAnnualMonth = MONTH_NAMES[idx];
      }

      const savingsExtraIncome = round2(
        transactions
          .filter((tx) => tx.monthKey === monthKey && tx.type === 'income' && tx.paidBy === 'Ahorro Común')
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const savingsOutflow = round2(
        transactions
          .filter((tx) => tx.monthKey === monthKey && tx.type === 'expense' && tx.paidBy === 'Ahorro Común')
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const savingsInflow = round2(summary.commonSavingsMonthly + savingsExtraIncome);
      balSavings = round2(balSavings + savingsInflow - savingsOutflow);

      const investmentExtraIncome = round2(
        transactions
          .filter((tx) => tx.monthKey === monthKey && tx.type === 'income' && tx.paidBy === 'Fondo Inversión')
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const investmentOutflow = round2(
        transactions
          .filter((tx) => tx.monthKey === monthKey && tx.type === 'expense' && tx.paidBy === 'Fondo Inversión')
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const investmentInflow = round2(summary.investmentMonthly + investmentExtraIncome);
      balInvestment = round2(balInvestment + investmentInflow - investmentOutflow);

      const remuneratedExtraIncome = round2(
        transactions
          .filter(
            (tx) =>
              tx.monthKey === monthKey &&
              tx.type === 'income' &&
              tx.paidBy === 'Cuenta Remunerada'
          )
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const remuneratedOutflow = round2(
        transactions
          .filter(
            (tx) =>
              tx.monthKey === monthKey &&
              tx.type === 'expense' &&
              tx.paidBy === 'Cuenta Remunerada'
          )
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const remuneratedInflow = round2(
        summary.extraReserve1 + summary.extraReserve2 + remuneratedExtraIncome
      );
      balRemunerated = round2(balRemunerated + remuneratedInflow - remuneratedOutflow);

      const p1ExtraIncome = round2(
        transactions
          .filter((tx) => tx.monthKey === monthKey && tx.type === 'income' && tx.paidBy === 'Titular 1')
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const p1Outflow = report.lines[5]?.effectiveActual ?? 0;
      const p1Inflow = round2(summary.personalT1Remaining + p1ExtraIncome);
      balPersonal1 = round2(balPersonal1 + p1Inflow - p1Outflow);

      const p2ExtraIncome = round2(
        transactions
          .filter((tx) => tx.monthKey === monthKey && tx.type === 'income' && tx.paidBy === 'Titular 2')
          .reduce((s, tx) => s + tx.amount, 0)
      );
      const p2Outflow = report.lines[6]?.effectiveActual ?? 0;
      const p2Inflow = round2(summary.personalT2Remaining + p2ExtraIncome);
      balPersonal2 = round2(balPersonal2 + p2Inflow - p2Outflow);

      return {
        monthKey,
        monthName: MONTH_NAMES[idx],
        jointInflow,
        jointOutflow,
        balJoint,
        annualInflow,
        annualOutflow,
        balAnnual,
        savingsInflow,
        savingsOutflow,
        balSavings,
        investmentInflow,
        investmentOutflow,
        balInvestment,
        remuneratedInflow,
        remuneratedOutflow,
        balRemunerated,
        p1Inflow,
        p1Outflow,
        balPersonal1,
        p2Inflow,
        p2Outflow,
        balPersonal2,
      };
    });

    const referenceRow =
      rows.find((r) => r.monthKey === selectedMonth) ?? rows[rows.length - 1];

    return { rows, referenceRow, minAnnualBalance, minAnnualMonth };
  }, [annualBills, annualMonths, baseConfig, monthlySnapshots, openingDraft, selectedMonth, transactions, activeYear]);

  const handleSaveOpening = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingOpening(true);
    setSavedOpeningNotice(false);
    try {
      await onSaveOpeningBalances(openingDraft);
      setSavedOpeningNotice(true);
    } finally {
      setSavingOpening(false);
    }
  };

  const handleExportCsv = () => {
    if (scope === 'accounts') {
      const header = [
        'Mes',
        'Conjunta Gastos',
        'Recibos Anuales',
        'Ahorro Conjunto',
        'Fondo Inversión',
        `Cuenta Remunerada ${baseConfig.holder1Name}`,
        `Personal ${baseConfig.holder1Name}`,
        `Personal ${baseConfig.holder2Name}`,
      ];
      const rows = accountEvolution.rows.map((r) => [
        `"${formatMonthLabel(r.monthKey)}"`,
        r.balJoint.toFixed(2).replace('.', ','),
        r.balAnnual.toFixed(2).replace('.', ','),
        r.balSavings.toFixed(2).replace('.', ','),
        r.balInvestment.toFixed(2).replace('.', ','),
        r.balRemunerated.toFixed(2).replace('.', ','),
        r.balPersonal1.toFixed(2).replace('.', ','),
        r.balPersonal2.toFixed(2).replace('.', ','),
      ]);
      const csv = ['\uFEFF' + header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `evolucion-cuentas-${activeYear}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const periodLabel = scope === 'monthly' ? selectedMonth : String(activeYear);
    const header = ['Partida', 'Tipo', 'Presupuestado', 'Gasto Real', 'Desviación', 'Cumplimiento'];
    const rows = activeLines.map((line) => [
      `"${line.label}"`,
      line.group,
      line.budgeted.toFixed(2).replace('.', ','),
      line.effectiveActual.toFixed(2).replace('.', ','),
      line.deviation.toFixed(2).replace('.', ','),
      line.status,
    ]);

    if (scope === 'annual') {
      rows.push([]);
      rows.push([`"Desglose mensual ${activeYear}"`, 'Ingresos', 'Presupuestado', 'Gasto Real', 'Desviación', 'Tickets']);
      for (const m of annualMonths) {
        rows.push([
          `"${formatMonthLabel(m.monthKey)}"`,
          m.incomeTotal.toFixed(2).replace('.', ','),
          m.budgetedExpensesTotal.toFixed(2).replace('.', ','),
          m.effectiveActualTotal.toFixed(2).replace('.', ','),
          m.deviationTotal.toFixed(2).replace('.', ','),
          String(m.ticketCount),
        ]);
      }
    }

    const csv = ['\uFEFF' + header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `informe-presupuesto-${periodLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar: Informe Mensual / Anual + Filtro fijos + Exportar */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Control de Presupuesto e Informes de Desviaciones
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Compara lo asignado a cada partida frente al gasto real para saber si cumplís el presupuesto mensual o anual.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 print:hidden">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setScope('monthly')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scope === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Informe mensual
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedYear(Number(selectedMonth.slice(0, 4)) || new Date().getFullYear());
                  setScope('annual');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scope === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Informe anual
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedYear(Number(selectedMonth.slice(0, 4)) || new Date().getFullYear());
                  setScope('accounts');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scope === 'accounts'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Saldo por cuentas
              </button>
            </div>

            {scope !== 'monthly' && (
              <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setSelectedYear((y) => y - 1)}
                  aria-label="Año anterior"
                  className="flex h-9 w-8 items-center justify-center text-slate-600 hover:bg-slate-100"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                  {activeYear}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedYear((y) => y + 1)}
                  aria-label="Año siguiente"
                  className="flex h-9 w-8 items-center justify-center text-slate-600 hover:bg-slate-100"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir / PDF</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
          <div className="text-slate-600">
            Periodo analizado:{' '}
            <span className="font-semibold capitalize text-slate-900">
              {scope === 'monthly'
                ? formatMonthLabel(selectedMonth)
                : scope === 'annual'
                  ? `Año completo ${activeYear}`
                  : `Evolución de saldos por cuenta — ${activeYear}`}
            </span>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 select-none print:hidden">
            <input
              type="checkbox"
              checked={assumeFixedPaid}
              onChange={(e) => setAssumeFixedPaid(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span>
              Contar fijos domiciliados (hipoteca, préstamos, suministros) como cumplidos si no hay tickets anotados
            </span>
          </label>
        </div>
      </section>

      {scope === 'accounts' ? (
        <>
          {/* KPIs saldo acumulado a fin del mes de referencia */}
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="text-xs font-medium text-slate-500">
                Cuenta Recibos Anuales ({accountEvolution.referenceRow.monthName})
              </dt>
              <dd
                className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                  accountEvolution.referenceRow.balAnnual < -0.005
                    ? 'text-red-700'
                    : 'text-slate-900'
                }`}
              >
                {formatMoney(accountEvolution.referenceRow.balAnnual, baseConfig.currency)}
              </dd>
              <dd className="mt-1 text-xs text-slate-500">
                {accountEvolution.minAnnualBalance < -0.005
                  ? `Mínimo anual en ${accountEvolution.minAnnualMonth}: ${formatMoney(
                      accountEvolution.minAnnualBalance,
                      baseConfig.currency
                    )}`
                  : 'Cubre todos los recibos anuales del año'}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="text-xs font-medium text-slate-500">
                Conjunta Gastos ({accountEvolution.referenceRow.monthName})
              </dt>
              <dd
                className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                  accountEvolution.referenceRow.balJoint < -0.005
                    ? 'text-red-700'
                    : 'text-slate-900'
                }`}
              >
                {formatMoney(accountEvolution.referenceRow.balJoint, baseConfig.currency)}
              </dd>
              <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                Aportado − gastos reales acumulados
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="text-xs font-medium text-slate-500">
                Ahorro Conjunto + Inversión ({accountEvolution.referenceRow.monthName})
              </dt>
              <dd className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-emerald-700">
                {formatMoney(
                  accountEvolution.referenceRow.balSavings +
                    accountEvolution.referenceRow.balInvestment,
                  baseConfig.currency
                )}
              </dd>
              <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                Ahorro {formatMoney(accountEvolution.referenceRow.balSavings, baseConfig.currency)} · Inv.{' '}
                {formatMoney(accountEvolution.referenceRow.balInvestment, baseConfig.currency)}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="text-xs font-medium text-slate-500">
                Cuenta Remunerada {baseConfig.holder1Name} ({accountEvolution.referenceRow.monthName})
              </dt>
              <dd
                className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                  accountEvolution.referenceRow.balRemunerated < -0.005
                    ? 'text-red-700'
                    : 'text-amber-800'
                }`}
              >
                {formatMoney(accountEvolution.referenceRow.balRemunerated, baseConfig.currency)}
              </dd>
              <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                +{formatMoney(accountEvolution.referenceRow.remuneratedInflow, baseConfig.currency)} entrada
                {accountEvolution.referenceRow.remuneratedOutflow > 0
                  ? ` · −${formatMoney(accountEvolution.referenceRow.remuneratedOutflow, baseConfig.currency)} retirado`
                  : ''}
              </dd>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="text-xs font-medium text-slate-500">
                Cuentas Personales ({accountEvolution.referenceRow.monthName})
              </dt>
              <dd className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {formatMoney(
                  accountEvolution.referenceRow.balPersonal1 +
                    accountEvolution.referenceRow.balPersonal2,
                  baseConfig.currency
                )}
              </dd>
              <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                {baseConfig.holder1Name}:{' '}
                {formatMoney(accountEvolution.referenceRow.balPersonal1, baseConfig.currency)} ·{' '}
                {baseConfig.holder2Name}:{' '}
                {formatMoney(accountEvolution.referenceRow.balPersonal2, baseConfig.currency)}
              </dd>
            </div>
          </dl>

          {/* Saldos iniciales opcionales (1 de enero) */}
          <form
            onSubmit={handleSaveOpening}
            className="rounded-xl border border-slate-200 bg-white p-5 print:hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Saldo inicial de partida en cada cuenta (1 de enero de {activeYear})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Indica el dinero con el que empezáis el año en cada cuenta (por ejemplo, el colchón ya existente para recibos anuales o ahorro) para calcular el saldo acumulado real.
                </p>
              </div>
              <div className="flex items-center gap-3">
                {savedOpeningNotice && (
                  <span className="text-xs font-medium text-emerald-700">Saldos guardados</span>
                )}
                <button
                  type="submit"
                  disabled={savingOpening}
                  className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {savingOpening ? 'Guardando...' : 'Guardar saldos iniciales'}
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="open-joint" className="block text-xs font-medium text-slate-600">
                  Conjunta Gastos
                </label>
                <input
                  id="open-joint"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.jointExpenses}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      jointExpenses: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="open-annual" className="block text-xs font-medium text-slate-600">
                  Recibos Anuales
                </label>
                <input
                  id="open-annual"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.annualBills}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      annualBills: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="open-savings" className="block text-xs font-medium text-slate-600">
                  Ahorro Conjunto
                </label>
                <input
                  id="open-savings"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.commonSavings}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      commonSavings: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="open-inv" className="block text-xs font-medium text-slate-600">
                  Fondo Inversión
                </label>
                <input
                  id="open-inv"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.investment}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      investment: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="open-remunerated" className="block text-xs font-medium text-slate-600">
                  Cuenta Remunerada ({baseConfig.holder1Name})
                </label>
                <input
                  id="open-remunerated"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.remunerated ?? 0}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      remunerated: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="open-p1" className="block text-xs font-medium text-slate-600">
                  Personal {baseConfig.holder1Name}
                </label>
                <input
                  id="open-p1"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.personal1}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      personal1: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="open-p2" className="block text-xs font-medium text-slate-600">
                  Personal {baseConfig.holder2Name}
                </label>
                <input
                  id="open-p2"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingDraft.personal2}
                  onChange={(e) =>
                    setOpeningDraft((p) => ({
                      ...p,
                      personal2: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          </form>

          {/* Tabla mes a mes por cuenta */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-5">
              <h3 className="text-base font-semibold text-slate-900">
                Evolución acumulada mes a mes — Año {activeYear}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Saldo estimado al cierre de cada mes sumando las aportaciones mensuales y restando los recibos anuales previstos y los gastos reales registrados.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="px-4 py-3">Mes</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Conjunta Gastos</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Recibos Anuales</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Ahorro Conjunto</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Fondo Inversión</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Cta. Remunerada</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Personal {baseConfig.holder1Name}</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Personal {baseConfig.holder2Name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accountEvolution.rows.map((r) => {
                    const isSelectedRow = r.monthKey === selectedMonth;
                    return (
                      <tr
                        key={r.monthKey}
                        className={isSelectedRow ? 'bg-blue-50/50' : 'hover:bg-slate-50'}
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <button
                            type="button"
                            onClick={() => onSelectMonth(r.monthKey)}
                            className="text-left hover:text-blue-700 hover:underline"
                          >
                            {r.monthName}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balJoint < -0.005 ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {formatMoney(r.balJoint, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.jointInflow, baseConfig.currency)} / −
                            {formatMoney(r.jointOutflow, baseConfig.currency)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balAnnual < -0.005 ? 'text-red-700' : 'text-blue-700'
                            }`}
                          >
                            {formatMoney(r.balAnnual, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.annualInflow, baseConfig.currency)}
                            {r.annualOutflow > 0
                              ? ` / −${formatMoney(r.annualOutflow, baseConfig.currency)}`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balSavings < -0.005 ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatMoney(r.balSavings, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.savingsInflow, baseConfig.currency)}
                            {r.savingsOutflow > 0
                              ? ` / −${formatMoney(r.savingsOutflow, baseConfig.currency)}`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balInvestment < -0.005 ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatMoney(r.balInvestment, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.investmentInflow, baseConfig.currency)}
                            {r.investmentOutflow > 0
                              ? ` / −${formatMoney(r.investmentOutflow, baseConfig.currency)}`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balRemunerated < -0.005 ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            {formatMoney(r.balRemunerated, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.remuneratedInflow, baseConfig.currency)}
                            {r.remuneratedOutflow > 0
                              ? ` / −${formatMoney(r.remuneratedOutflow, baseConfig.currency)}`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balPersonal1 < -0.005 ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {formatMoney(r.balPersonal1, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.p1Inflow, baseConfig.currency)}
                            {r.p1Outflow > 0
                              ? ` / −${formatMoney(r.p1Outflow, baseConfig.currency)}`
                              : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              r.balPersonal2 < -0.005 ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {formatMoney(r.balPersonal2, baseConfig.currency)}
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-400">
                            +{formatMoney(r.p2Inflow, baseConfig.currency)}
                            {r.p2Outflow > 0
                              ? ` / −${formatMoney(r.p2Outflow, baseConfig.currency)}`
                              : ''}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* KPI Strip */}
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="text-xs font-medium text-slate-500">Presupuesto de gastos</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatMoney(activeBudgeted, baseConfig.currency)}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            + {formatMoney(activeSavingsPlanned, baseConfig.currency)} ahorro e inversión previstos
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">Gasto real del periodo</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatMoney(activeActual, baseConfig.currency)}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            Ejecución del presupuesto: {activePctUsed} %
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">Desviación frente a presupuesto</dt>
          <dd
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              activeDeviation > 0.005 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatSignedMoney(activeDeviation, baseConfig.currency)}
          </dd>
          <dd
            className={`mt-1 text-xs font-medium ${
              activeDeviation > 0.005 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {activeDeviation > 0.005
              ? 'Exceso sobre lo presupuestado'
              : activeBudgeted > 0
                ? 'Dentro de presupuesto'
                : 'Sin presupuesto definido'}
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">Cumplimiento y remanente real</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {linesWithBudget.length > 0
              ? `${compliantCount} / ${linesWithBudget.length}`
              : '0 / 0'}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            Remanente sobre ingresos: {formatMoney(netRemainingAfterActual, baseConfig.currency)}
          </dd>
        </div>
      </dl>

      {/* Tabla comparativa: Presupuesto vs Real vs Desviación */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {scope === 'monthly'
                ? `Desglose por partida — ${formatMonthLabel(selectedMonth)}`
                : `Resumen por partida — Año ${activeYear}`}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Los importes negativos en desviación indican ahorro respecto al presupuesto; los positivos, exceso.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToTickets}
            className="text-xs font-semibold text-blue-700 hover:underline print:hidden"
          >
            Ir a Movimientos y Tickets
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-5 py-3">Partida</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Presupuestado</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Gasto real</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Desviación</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">% Uso</th>
                <th className="px-5 py-3 text-right whitespace-nowrap">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeLines.map((line) => {
                const barWidth = Math.min(100, Math.max(0, line.pctUsed));
                const barColor =
                  line.status === 'Excedido' || line.status === 'Sin presupuesto'
                    ? 'bg-red-600'
                    : line.status === 'En límite'
                      ? 'bg-amber-600'
                      : 'bg-emerald-600';

                return (
                  <tr key={line.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{line.label}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {line.group}
                        {line.isFixedRecurring &&
                          assumeFixedPaid &&
                          line.recordedTickets === 0 &&
                          line.budgeted > 0 &&
                          ' · Fijo domiciliado previsto'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-700 whitespace-nowrap">
                      {formatMoney(line.budgeted, baseConfig.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(line.effectiveActual, baseConfig.currency)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                        line.deviation > 0.005
                          ? 'text-red-700'
                          : line.deviation < -0.005
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {formatSignedMoney(line.deviation, baseConfig.currency)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex w-24 items-center justify-end gap-2">
                        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-600">
                          {line.budgeted > 0 ? `${line.pctUsed} %` : '—'}
                        </span>
                      </div>
                    </td>
                    <td
                      className={`px-5 py-3 text-right text-xs font-semibold whitespace-nowrap ${statusTextColor(
                        line.status
                      )}`}
                    >
                      {line.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="px-5 py-3.5">Total gastos presupuestados vs reales</td>
                <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                  {formatMoney(activeBudgeted, baseConfig.currency)}
                </td>
                <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                  {formatMoney(activeActual, baseConfig.currency)}
                </td>
                <td
                  className={`px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap ${
                    activeDeviation > 0.005 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatSignedMoney(activeDeviation, baseConfig.currency)}
                </td>
                <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                  {activeBudgeted > 0 ? `${activePctUsed} %` : '—'}
                </td>
                <td
                  className={`px-5 py-3.5 text-right text-xs font-semibold whitespace-nowrap ${
                    activeDeviation > 0.005 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {activeDeviation > 0.005 ? 'Excedido' : 'Cumplido'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Recibos anuales con cobro previsto este mes */}
      {scope === 'monthly' && annualBills.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Recibos anuales previstos en {selectedMonthAnnualBills.monthName || formatMonthLabel(selectedMonth)}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Se cubren desde la Cuenta de Recibos Anuales (provisión mensual apartada:{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-700">
                  {formatMoney(selectedMonthAnnualBills.monthlyProvision, baseConfig.currency)}/mes
                </span>
                ).
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-medium text-slate-500">Total cobros del mes</span>
              <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                {formatMoney(selectedMonthAnnualBills.dueTotal, baseConfig.currency)}
              </p>
            </div>
          </div>

          {selectedMonthAnnualBills.dueBills.length > 0 ? (
            <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50">
              {selectedMonthAnnualBills.dueBills.map((bill) => (
                <li
                  key={bill.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{bill.name}</span>
                    <span className="ml-2 text-slate-500">
                      {bill.category} · {bill.frequency}
                    </span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatMoney(bill.amount, baseConfig.currency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-slate-500">
              No hay recibos anuales programados específicamente para{' '}
              {selectedMonthAnnualBills.monthName || 'este mes'}.
            </p>
          )}
        </section>
      )}

      {/* Desglose anual mes a mes */}
      {scope === 'annual' && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-5">
            <h3 className="text-base font-semibold text-slate-900">
              Evolución mensual — Año {activeYear}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Pulsa en cualquier mes para abrir su detalle mensual y revisar sus tickets.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Mes</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Ingresos</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Presupuesto</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Gasto real</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Desviación</th>
                  <th className="px-5 py-3 text-right whitespace-nowrap">Tickets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {annualMonths.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMonth(m.monthKey);
                          setScope('monthly');
                        }}
                        className="font-medium capitalize text-blue-700 hover:underline"
                      >
                        {formatMonthLabel(m.monthKey)}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-700 whitespace-nowrap">
                      {formatMoney(m.incomeTotal, baseConfig.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-700 whitespace-nowrap">
                      {formatMoney(m.budgetedExpensesTotal, baseConfig.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(m.effectiveActualTotal, baseConfig.currency)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                        m.deviationTotal > 0.005
                          ? 'text-red-700'
                          : m.deviationTotal < -0.005
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {formatSignedMoney(m.deviationTotal, baseConfig.currency)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {m.ticketCount}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td className="px-5 py-3.5">Total año {activeYear}</td>
                  <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                    {formatMoney(annualAggregated.incomeTotal, baseConfig.currency)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                    {formatMoney(annualAggregated.budgetedExpensesTotal, baseConfig.currency)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                    {formatMoney(annualAggregated.effectiveActualTotal, baseConfig.currency)}
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right font-mono text-sm tabular-nums whitespace-nowrap ${
                      annualAggregated.deviationTotal > 0.005 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatSignedMoney(annualAggregated.deviationTotal, baseConfig.currency)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                    {annualAggregated.ticketCount}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
}
