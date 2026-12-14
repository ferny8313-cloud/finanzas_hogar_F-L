import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  computeHouseholdAccounts,
  deriveFixedItemsFromConfig,
  FIELD_LIMITS,
  formatMoney,
  formatMonthLabel,
  type AnnualBill,
  type FixedExpenseGroup,
  type FixedExpenseItem,
  type HouseholdConfig,
  type PayPeriods,
  type SplitMode,
  type TicketTransaction,
} from '../types/finance';

type DraftConfig = Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>;

interface PanelSevenAccountsProps {
  config: HouseholdConfig;
  annualBills: AnnualBill[];
  transactions: TicketTransaction[];
  selectedMonth: string;
  sourceMonthKey: string | null;
  isExactSnapshot: boolean;
  seeding: boolean;
  onSaveConfig: (next: DraftConfig) => Promise<void>;
  onResetAmounts: () => Promise<void>;
  onOpenSchoolTab: () => void;
  onPendingDraftChange?: (pendingDraft: DraftConfig | null) => void;
}

function buildDraftFromConfig(config: HouseholdConfig): DraftConfig {
  const fixedItems = deriveFixedItemsFromConfig(config);
  const loansMonthly =
    fixedItems.length > 0 || Array.isArray(config.fixedItems)
      ? Math.round(
          fixedItems.filter((i) => i.group === 'loans').reduce((s, i) => s + i.amount, 0) * 100
        ) / 100
      : config.loansMonthly;
  const utilitiesMonthly =
    fixedItems.length > 0 || Array.isArray(config.fixedItems)
      ? Math.round(
          fixedItems.filter((i) => i.group === 'utilities').reduce((s, i) => s + i.amount, 0) * 100
        ) / 100
      : config.utilitiesMonthly;

  return {
    householdName: config.householdName,
    currency: config.currency,
    holder1Name: config.holder1Name,
    holder1Income: config.holder1Income,
    holder1PayPeriods: config.holder1PayPeriods,
    holder1ExtraReserve: config.holder1ExtraReserve,
    holder1PersonalBudget: config.holder1PersonalBudget,
    holder2Name: config.holder2Name,
    holder2Income: config.holder2Income,
    holder2PayPeriods: config.holder2PayPeriods,
    holder2ExtraReserve: config.holder2ExtraReserve,
    holder2PersonalBudget: config.holder2PersonalBudget,
    commonPctTarget: config.commonPctTarget,
    splitMode: config.splitMode,
    mortgageMonthly: config.mortgageMonthly,
    loansMonthly,
    utilitiesMonthly,
    fixedBillsMonthly: Math.round((config.mortgageMonthly + loansMonthly + utilitiesMonthly) * 100) / 100,
    weeklyGroceriesBudget: config.weeklyGroceriesBudget,
    investmentMonthly: config.investmentMonthly,
    commonSavingsMonthly: config.commonSavingsMonthly,
    diningDaysPerMonth: config.diningDaysPerMonth,
    diningPricePerDay: config.diningPricePerDay,
    morningClubDays: config.morningClubDays,
    morningClubPricePerDay: config.morningClubPricePerDay,
    extracurricularCount: config.extracurricularCount,
    extracurricularPrice: config.extracurricularPrice,
    otherChildrenMonthly: config.otherChildrenMonthly,
    fixedItems,
    sharedWithEmail: config.sharedWithEmail,
  };
}

export function PanelSevenAccounts({
  config,
  annualBills,
  transactions,
  selectedMonth,
  sourceMonthKey,
  isExactSnapshot,
  seeding,
  onSaveConfig,
  onResetAmounts,
  onOpenSchoolTab,
  onPendingDraftChange,
}: PanelSevenAccountsProps) {
  const initialDraft = useMemo(() => buildDraftFromConfig(config), [config]);
  const [draft, setDraft] = useState<DraftConfig>(initialDraft);

  const [newLoanName, setNewLoanName] = useState('');
  const [newLoanAmount, setNewLoanAmount] = useState('');
  const [newUtilityName, setNewUtilityName] = useState('');
  const [newUtilityAmount, setNewUtilityAmount] = useState('');
  const [fixedItemError, setFixedItemError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(buildDraftFromConfig(config));
    setSavedNotice(false);
    setFixedItemError(null);
  }, [config, selectedMonth]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(initialDraft),
    [draft, initialDraft]
  );

  useEffect(() => {
    onPendingDraftChange?.(hasUnsavedChanges ? draft : null);
  }, [hasUnsavedChanges, draft, onPendingDraftChange]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const fixedItemsList = draft.fixedItems ?? [];
  const loanItems = fixedItemsList.filter((i) => i.group === 'loans');
  const utilityItems = fixedItemsList.filter((i) => i.group === 'utilities');

  const applyFixedItemsUpdate = (nextItems: FixedExpenseItem[]) => {
    const loansMonthly =
      Math.round(
        nextItems.filter((i) => i.group === 'loans').reduce((s, i) => s + i.amount, 0) * 100
      ) / 100;
    const utilitiesMonthly =
      Math.round(
        nextItems.filter((i) => i.group === 'utilities').reduce((s, i) => s + i.amount, 0) * 100
      ) / 100;
    setDraft((prev) => ({
      ...prev,
      fixedItems: nextItems,
      loansMonthly,
      utilitiesMonthly,
      fixedBillsMonthly: Math.round((prev.mortgageMonthly + loansMonthly + utilitiesMonthly) * 100) / 100,
    }));
  };

  const handleAddFixedItem = (group: FixedExpenseGroup) => {
    setFixedItemError(null);
    const rawName = group === 'loans' ? newLoanName : newUtilityName;
    const rawAmount = group === 'loans' ? newLoanAmount : newUtilityAmount;
    const cleanName = rawName.trim().slice(0, 60);
    const parsedAmount = Math.round((Number(rawAmount.replace(',', '.')) || 0) * 100) / 100;

    if (!cleanName) {
      setFixedItemError('Escribe el concepto (ej. Coche, Luz, Agua, Internet).');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0 || parsedAmount > 1000000) {
      setFixedItemError('Introduce un importe mensual válido.');
      return;
    }
    if (fixedItemsList.length >= 30) {
      setFixedItemError('Puedes guardar hasta 30 conceptos fijos desglosados.');
      return;
    }

    const nextItem: FixedExpenseItem = {
      id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      amount: parsedAmount,
      group,
    };

    applyFixedItemsUpdate([...fixedItemsList, nextItem]);
    if (group === 'loans') {
      setNewLoanName('');
      setNewLoanAmount('');
    } else {
      setNewUtilityName('');
      setNewUtilityAmount('');
    }
  };

  const handleUpdateFixedItem = (id: string, patch: Partial<Pick<FixedExpenseItem, 'name' | 'amount'>>) => {
    const next = fixedItemsList.map((item) =>
      item.id === id
        ? {
            ...item,
            name: patch.name !== undefined ? patch.name.slice(0, 60) : item.name,
            amount:
              patch.amount !== undefined
                ? Math.max(0, Math.min(1000000, Math.round((Number(patch.amount) || 0) * 100) / 100))
                : item.amount,
          }
        : item
    );
    applyFixedItemsUpdate(next);
  };

  const handleRemoveFixedItem = (id: string) => {
    applyFixedItemsUpdate(fixedItemsList.filter((item) => item.id !== id));
  };

  const previewConfig: HouseholdConfig = {
    ownerId: config.ownerId,
    seededDemo: config.seededDemo,
    ...draft,
  };

  const summary = computeHouseholdAccounts(previewConfig, annualBills);
  const p1Pct = Math.round(summary.prop1 * 1000) / 10;
  const p2Pct = Math.round(summary.prop2 * 1000) / 10;

  const monthPersonalMovements = useMemo(() => {
    const monthTx = transactions.filter((t) => t.monthKey === selectedMonth);
    const t1Expense = monthTx
      .filter((t) => t.type === 'expense' && t.paidBy === 'Titular 1')
      .reduce((sum, t) => sum + t.amount, 0);
    const t2Expense = monthTx
      .filter((t) => t.type === 'expense' && t.paidBy === 'Titular 2')
      .reduce((sum, t) => sum + t.amount, 0);
    const t1Income = monthTx
      .filter((t) => t.type === 'income' && t.paidBy === 'Titular 1')
      .reduce((sum, t) => sum + t.amount, 0);
    const t2Income = monthTx
      .filter((t) => t.type === 'income' && t.paidBy === 'Titular 2')
      .reduce((sum, t) => sum + t.amount, 0);
    return {
      t1Expense: Math.round(t1Expense * 100) / 100,
      t2Expense: Math.round(t2Expense * 100) / 100,
      t1Income: Math.round(t1Income * 100) / 100,
      t2Income: Math.round(t2Income * 100) / 100,
    };
  }, [transactions, selectedMonth]);

  const t1FreeAfterExpenses =
    Math.round(
      (summary.personalT1Remaining - monthPersonalMovements.t1Expense + monthPersonalMovements.t1Income) *
        100
    ) / 100;
  const t2FreeAfterExpenses =
    Math.round(
      (summary.personalT2Remaining - monthPersonalMovements.t2Expense + monthPersonalMovements.t2Income) *
        100
    ) / 100;
  const anyNegativeRemaining = summary.personalT1Remaining < 0 || summary.personalT2Remaining < 0;

  const savingsAndInvestmentTotal =
    Math.round((summary.commonSavingsMonthly + summary.investmentMonthly) * 100) / 100;
  const savingsAndInvestmentT1 =
    Math.round((summary.commonSavingsT1 + summary.investmentT1) * 100) / 100;
  const savingsAndInvestmentT2 =
    Math.round((summary.commonSavingsT2 + summary.investmentT2) * 100) / 100;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveConfig({
        ...draft,
        fixedBillsMonthly:
          Math.round((draft.mortgageMonthly + draft.loansMonthly + draft.utilitiesMonthly) * 100) /
          100,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Salarios de cada titular */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Salarios del mes — <span className="capitalize">{formatMonthLabel(selectedMonth)}</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ingresos totales del hogar:{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-800">
                {formatMoney(summary.totalRealSalary, draft.currency)}
              </span>{' '}
              · Reparto conjunto:{' '}
              {draft.splitMode === 'equal'
                ? '50 % cada uno'
                : `Proporcional al salario (${p1Pct} % / ${p2Pct} %)`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onResetAmounts()}
            disabled={seeding}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {seeding ? 'Reiniciando...' : 'Reiniciar importes a 0 €'}
          </button>
        </div>

        <dl className="mt-4 grid gap-6 md:grid-cols-2 md:divide-x md:divide-slate-100">
          <div className="md:pr-4">
            <dt className="text-xs font-medium text-slate-500">
              Salario mensual {draft.holder1Name} · {draft.holder1PayPeriods} pagas · Reparto {p1Pct} %
            </dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatMoney(summary.realSalary1, draft.currency)}
            </dd>
            {summary.extraReserve1 > 0 && (
              <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                Apartado paga extra: −{formatMoney(summary.extraReserve1, draft.currency)} · Base cálculo:{' '}
                {formatMoney(summary.base1, draft.currency)}
              </dd>
            )}
          </div>

          <div className="md:pl-6">
            <dt className="text-xs font-medium text-slate-500">
              Salario mensual {draft.holder2Name} · {draft.holder2PayPeriods} pagas · Reparto {p2Pct} %
            </dt>
            <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatMoney(summary.realSalary2, draft.currency)}
            </dd>
            {summary.extraReserve2 > 0 && (
              <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                Apartado paga extra: −{formatMoney(summary.extraReserve2, draft.currency)} · Base cálculo:{' '}
                {formatMoney(summary.base2, draft.currency)}
              </dd>
            )}
          </div>
        </dl>
      </section>

      {/* 2. Gastos fijos comunes y 3. Aportación de cada uno a la Cuenta Conjunta */}
      <div className="grid items-stretch gap-6 lg:grid-cols-12">
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Gastos fijos comunes del mes
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Partidas fijas, compras del hogar, ahorro y provisión anual conjunta.
            </p>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Hipotecas de los dos</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  {formatMoney(summary.mortgageMonthly, draft.currency)}
                </dd>
              </div>
              <div className="py-2">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Préstamos fijos (coche, etc.)</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {formatMoney(summary.loansMonthly, draft.currency)}
                  </dd>
                </div>
                {loanItems.length > 0 && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {loanItems.map((i) => `${i.name}: ${formatMoney(i.amount, draft.currency)}`).join(' · ')}
                  </p>
                )}
              </div>
              <div className="py-2">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Suministros fijos (luz, agua, internet…)</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900">
                    {formatMoney(summary.utilitiesFixedMonthly, draft.currency)}
                  </dd>
                </div>
                {utilityItems.length > 0 && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {utilityItems.map((i) => `${i.name}: ${formatMoney(i.amount, draft.currency)}`).join(' · ')}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Supermercado y ocio familiar</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  {formatMoney(summary.groceriesMonthly, draft.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Gastos de los niños</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  {formatMoney(summary.childrenTotalMonthly, draft.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5 font-semibold text-slate-900">
                <dt>Subtotal gastos comunes</dt>
                <dd className="font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointExpensesMonthly, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-200 pt-2 text-xs">
            <div className="flex items-center justify-between py-2">
              <dt className="text-slate-600">Ahorro conjunto mensual</dt>
              <dd className="font-mono font-medium tabular-nums text-emerald-700">
                {formatMoney(summary.commonSavingsMonthly, draft.currency)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-slate-600">Fondo de inversión conjunto</dt>
              <dd className="font-mono font-medium tabular-nums text-indigo-700">
                {formatMoney(summary.investmentMonthly, draft.currency)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-slate-600">Pago mensual para recibos anuales</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900">
                {formatMoney(summary.annualProvisionMonthly, draft.currency)}
              </dd>
            </div>
            <div className="flex items-center justify-between pt-2.5 font-semibold text-blue-900">
              <dt>Total Bloque Conjunto / mes</dt>
              <dd className="font-mono text-base tabular-nums">
                {formatMoney(summary.jointTotalMonthly, draft.currency)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Aportación de cada uno a la Cuenta Conjunta
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Cuota mensual que ingresa cada titular para cubrir gastos comunes, ahorro e inversión y el fondo de recibos anuales.
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="px-3 py-2.5">Destino en Cuenta Conjunta</th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      {draft.holder1Name} ({p1Pct} %)
                    </th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">
                      {draft.holder2Name} ({p2Pct} %)
                    </th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Total mes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">Para gastos comunes</p>
                      <p className="mt-0.5 text-slate-500">
                        Hipoteca, préstamos, suministros, supermercado y niños
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(summary.jointExpensesT1, draft.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(summary.jointExpensesT2, draft.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm tabular-nums text-slate-600 whitespace-nowrap">
                      {formatMoney(summary.jointExpensesMonthly, draft.currency)}
                    </td>
                  </tr>

                  <tr>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">Para ahorro e inversión</p>
                      <p className="mt-0.5 text-slate-500">
                        Ahorro ({formatMoney(summary.commonSavingsMonthly, draft.currency)}) + Inversión (
                        {formatMoney(summary.investmentMonthly, draft.currency)})
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatMoney(savingsAndInvestmentT1, draft.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatMoney(savingsAndInvestmentT2, draft.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm tabular-nums text-slate-600 whitespace-nowrap">
                      {formatMoney(savingsAndInvestmentTotal, draft.currency)}
                    </td>
                  </tr>

                  <tr>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">Para pago de recibos anuales</p>
                      <p className="mt-0.5 text-slate-500">
                        Apartado mensual para seguros, IBI, vehículo y recibos periódicos
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(summary.annualProvisionT1, draft.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatMoney(summary.annualProvisionT2, draft.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm tabular-nums text-slate-600 whitespace-nowrap">
                      {formatMoney(summary.annualProvisionMonthly, draft.currency)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-blue-200 bg-blue-50/60 font-semibold text-blue-950">
                    <td className="px-3 py-3.5 text-sm">Total aporta cada uno al mes</td>
                    <td className="px-3 py-3.5 text-right font-mono text-base tabular-nums whitespace-nowrap">
                      {formatMoney(summary.jointT1Contribution, draft.currency)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-base tabular-nums whitespace-nowrap">
                      {formatMoney(summary.jointT2Contribution, draft.currency)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-base tabular-nums whitespace-nowrap">
                      {formatMoney(summary.jointTotalMonthly, draft.currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            El bloque conjunto supone el{' '}
            <span className="font-mono font-semibold tabular-nums text-slate-800">
              {summary.jointPctOfBase} %
            </span>{' '}
            de los salarios base del hogar ({formatMoney(summary.totalBase, draft.currency)}).
          </p>
        </section>
      </div>

      {/* 4. Saldo disponible cada mes para gastos individuales */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            4. Saldo mensual para gastos individuales —{' '}
            <span className="capitalize">{formatMonthLabel(selectedMonth)}</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Importe neto que le queda a cada uno tras su aportación a la cuenta conjunta y los tickets individuales registrados en el mes.
          </p>
        </div>

        <div className="mt-4 grid gap-6 md:grid-cols-2 md:divide-x md:divide-slate-200">
          {/* Titular 1 */}
          <div className="md:pr-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Cuenta individual de {draft.holder1Name}
              </h3>
              <span
                className={`text-xs font-semibold ${
                  t1FreeAfterExpenses < 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {t1FreeAfterExpenses < 0 ? 'Excede salario' : 'Saldo disponible'}
              </span>
            </div>

            <dl className="mt-3 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Salario mensual ({draft.holder1Name})</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  +{formatMoney(summary.realSalary1, draft.currency)}
                </dd>
              </div>
              {summary.extraReserve1 > 0 && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Apartado cuenta paga extra</dt>
                  <dd className="font-mono tabular-nums text-amber-800">
                    −{formatMoney(summary.extraReserve1, draft.currency)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Aportación total a Cuenta Conjunta</dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  −{formatMoney(summary.jointT1Contribution, draft.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 font-medium text-slate-900">
                <dt>Presupuesto individual del mes</dt>
                <dd className="font-mono tabular-nums">
                  {formatMoney(summary.personalT1Remaining, draft.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">
                  Gastos individuales en {formatMonthLabel(selectedMonth)}
                </dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  −{formatMoney(monthPersonalMovements.t1Expense, draft.currency)}
                </dd>
              </div>
              {monthPersonalMovements.t1Income > 0 && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Abonos / reembolsos individuales</dt>
                  <dd className="font-mono tabular-nums text-emerald-700">
                    +{formatMoney(monthPersonalMovements.t1Income, draft.currency)}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3">
              <span className="text-xs font-semibold text-slate-700">
                Libre para gastos individuales este mes
              </span>
              <span
                className={`font-mono text-2xl font-bold tabular-nums ${
                  t1FreeAfterExpenses < 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {formatMoney(t1FreeAfterExpenses, draft.currency)}
              </span>
            </div>
          </div>

          {/* Titular 2 */}
          <div className="md:pl-6">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Cuenta individual de {draft.holder2Name}
              </h3>
              <span
                className={`text-xs font-semibold ${
                  t2FreeAfterExpenses < 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {t2FreeAfterExpenses < 0 ? 'Excede salario' : 'Saldo disponible'}
              </span>
            </div>

            <dl className="mt-3 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Salario mensual ({draft.holder2Name})</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900">
                  +{formatMoney(summary.realSalary2, draft.currency)}
                </dd>
              </div>
              {summary.extraReserve2 > 0 && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Apartado cuenta paga extra</dt>
                  <dd className="font-mono tabular-nums text-amber-800">
                    −{formatMoney(summary.extraReserve2, draft.currency)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">Aportación total a Cuenta Conjunta</dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  −{formatMoney(summary.jointT2Contribution, draft.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 font-medium text-slate-900">
                <dt>Presupuesto individual del mes</dt>
                <dd className="font-mono tabular-nums">
                  {formatMoney(summary.personalT2Remaining, draft.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-600">
                  Gastos individuales en {formatMonthLabel(selectedMonth)}
                </dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  −{formatMoney(monthPersonalMovements.t2Expense, draft.currency)}
                </dd>
              </div>
              {monthPersonalMovements.t2Income > 0 && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Abonos / reembolsos individuales</dt>
                  <dd className="font-mono tabular-nums text-emerald-700">
                    +{formatMoney(monthPersonalMovements.t2Income, draft.currency)}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3">
              <span className="text-xs font-semibold text-slate-700">
                Libre para gastos individuales este mes
              </span>
              <span
                className={`font-mono text-2xl font-bold tabular-nums ${
                  t2FreeAfterExpenses < 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {formatMoney(t2FreeAfterExpenses, draft.currency)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Form: Salarios, Pagas, Gastos Conjuntos, Ahorro e Inversión */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6">
        {hasUnsavedChanges && (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
          >
            <div>
              <span className="font-semibold">Tienes cambios sin guardar en este mes.</span>{' '}
              Pulsa <span className="font-semibold">Guardar parámetros</span> para guardarlos en la nube y heredarlos a los meses siguientes.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(buildDraftFromConfig(config));
                  setFixedItemError(null);
                }}
                disabled={saving}
                className="h-8 rounded-md border border-amber-300 bg-white px-3 text-xs font-medium text-amber-950 transition-colors hover:bg-amber-100 whitespace-nowrap"
              >
                Descartar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-8 rounded-md bg-amber-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-amber-800 disabled:opacity-60 whitespace-nowrap"
              >
                {saving ? 'Guardando...' : 'Guardar ahora'}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Configuración de Salarios, Gastos Conjuntos y Ahorro
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ajusta las nóminas reales, pagas, reserva remunerada de paga extra, las 5 partidas de gasto conjunto y las cuentas de ahorro/inversión.
            </p>
            <p className="mt-1 text-xs font-medium text-blue-700">
              Mes activo: <span className="capitalize">{formatMonthLabel(selectedMonth)}</span> ·{' '}
              {isExactSnapshot
                ? 'Guardado en este mes (los meses siguientes heredan estos importes).'
                : sourceMonthKey
                  ? `Salarios y pagos fijos heredados de ${formatMonthLabel(sourceMonthKey)}. Si los modificas aquí, quedarán fijos desde este mes en adelante.`
                  : 'Los salarios y gastos fijos que guardes se mantendrán fijos al cambiar a meses siguientes.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {savedNotice && !hasUnsavedChanges && (
              <span className="text-xs font-medium text-emerald-700">Guardado en la nube</span>
            )}
            <button
              type="submit"
              disabled={saving}
              className={`min-h-[38px] rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors disabled:opacity-60 whitespace-nowrap ${
                hasUnsavedChanges
                  ? 'bg-amber-700 hover:bg-amber-800'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {saving
                ? 'Guardando...'
                : hasUnsavedChanges
                  ? 'Guardar cambios pendientes'
                  : 'Guardar parámetros'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cfg-n1" className="block text-xs font-medium text-slate-600">
              Titular 1
            </label>
            <input
              id="cfg-n1"
              type="text"
              maxLength={FIELD_LIMITS.holderNameMax}
              value={draft.holder1Name}
              onChange={(e) => setDraft((p) => ({ ...p, holder1Name: e.target.value }))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cfg-inc1" className="block text-xs font-medium text-slate-600">
              Salario Real {draft.holder1Name} (€/mes)
            </label>
            <input
              id="cfg-inc1"
              type="number"
              step="0.01"
              min="0"
              value={draft.holder1Income}
              onChange={(e) => setDraft((p) => ({ ...p, holder1Income: Number(e.target.value) || 0 }))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cfg-pagas1" className="block text-xs font-medium text-slate-600">
              Pagas {draft.holder1Name}
            </label>
            <select
              id="cfg-pagas1"
              value={draft.holder1PayPeriods}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  holder1PayPeriods: Number(e.target.value) === 14 ? 14 : 12,
                }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value={12}>12 pagas</option>
              <option value={14}>14 pagas</option>
            </select>
          </div>
          <div>
            <label htmlFor="cfg-res1" className="block text-xs font-medium text-slate-600">
              Cuenta Paga Extra {draft.holder1Name} (€/mes)
            </label>
            <input
              id="cfg-res1"
              type="number"
              step="0.01"
              min="0"
              value={draft.holder1ExtraReserve}
              onChange={(e) =>
                setDraft((p) => ({ ...p, holder1ExtraReserve: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cfg-n2" className="block text-xs font-medium text-slate-600">
              Titular 2
            </label>
            <input
              id="cfg-n2"
              type="text"
              maxLength={FIELD_LIMITS.holderNameMax}
              value={draft.holder2Name}
              onChange={(e) => setDraft((p) => ({ ...p, holder2Name: e.target.value }))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cfg-inc2" className="block text-xs font-medium text-slate-600">
              Salario Real {draft.holder2Name} (€/mes)
            </label>
            <input
              id="cfg-inc2"
              type="number"
              step="0.01"
              min="0"
              value={draft.holder2Income}
              onChange={(e) => setDraft((p) => ({ ...p, holder2Income: Number(e.target.value) || 0 }))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cfg-pagas2" className="block text-xs font-medium text-slate-600">
              Pagas {draft.holder2Name}
            </label>
            <select
              id="cfg-pagas2"
              value={draft.holder2PayPeriods}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  holder2PayPeriods: Number(e.target.value) === 12 ? 12 : 14,
                }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value={14}>14 pagas</option>
              <option value={12}>12 pagas</option>
            </select>
          </div>
          <div>
            <label htmlFor="cfg-split" className="block text-xs font-medium text-slate-600">
              Modo Reparto Conjunto
            </label>
            <select
              id="cfg-split"
              value={draft.splitMode}
              onChange={(e) => setDraft((p) => ({ ...p, splitMode: e.target.value as SplitMode }))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value="proportional">Proporcional ({p1Pct}% / {p2Pct}%)</option>
              <option value="equal">50 % cada uno</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-hipotecas" className="block text-xs font-medium text-slate-600">
              1. Hipotecas de los dos (€/mes)
            </label>
            <input
              id="cfg-hipotecas"
              type="number"
              step="0.01"
              min="0"
              value={draft.mortgageMonthly}
              onChange={(e) =>
                setDraft((p) => ({ ...p, mortgageMonthly: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600">
              2. Préstamos fijos (auto-suma)
            </span>
            <div className="mt-1.5 flex h-10 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3">
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                {formatMoney(draft.loansMonthly, draft.currency)}/mes
              </span>
              <span className="text-[11px] text-slate-500">
                {loanItems.length} {loanItems.length === 1 ? 'concepto' : 'conceptos'}
              </span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600">
              3. Suministros fijos (auto-suma)
            </span>
            <div className="mt-1.5 flex h-10 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3">
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                {formatMoney(draft.utilitiesMonthly, draft.currency)}/mes
              </span>
              <span className="text-[11px] text-slate-500">
                {utilityItems.length} {utilityItems.length === 1 ? 'concepto' : 'conceptos'}
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="cfg-semanal" className="block text-xs font-medium text-slate-600">
              4. Super y ocio semanal (×4,33)
            </label>
            <input
              id="cfg-semanal"
              type="number"
              step="0.01"
              min="0"
              value={draft.weeklyGroceriesBudget}
              onChange={(e) =>
                setDraft((p) => ({ ...p, weeklyGroceriesBudget: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cfg-ahorro" className="block text-xs font-medium text-slate-600">
              Cuenta Conjunta Ahorro (€/mes)
            </label>
            <input
              id="cfg-ahorro"
              type="number"
              step="0.01"
              min="0"
              value={draft.commonSavingsMonthly}
              onChange={(e) =>
                setDraft((p) => ({ ...p, commonSavingsMonthly: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cfg-fondo" className="block text-xs font-medium text-slate-600">
              Fondo Inversión Conjunto (€/mes)
            </label>
            <input
              id="cfg-fondo"
              type="number"
              step="0.01"
              min="0"
              value={draft.investmentMonthly}
              onChange={(e) =>
                setDraft((p) => ({ ...p, investmentMonthly: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600">
              Cuenta Recibos Anuales
            </span>
            <div className="mt-1.5 flex h-10 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3">
              <span className="font-mono text-sm tabular-nums text-slate-800">
                {formatMoney(summary.annualProvisionMonthly, draft.currency)}/mes
              </span>
              <button
                type="button"
                onClick={onOpenSchoolTab}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Editar
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600">
              5. Gastos de los niños
            </span>
            <div className="mt-1.5 flex h-10 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3">
              <span className="font-mono text-sm tabular-nums text-slate-800">
                {formatMoney(summary.childrenTotalMonthly, draft.currency)}/mes
              </span>
              <button
                type="button"
                onClick={onOpenSchoolTab}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
              >
                Desglosar
              </button>
            </div>
          </div>
        </div>

        {/* Desglose individual de Préstamos fijos y Suministros del hogar */}
        <div className="mt-6 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Desglose de préstamos fijos y suministros del hogar
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Añade cada recibo por separado (coche, luz, agua, internet, comunidad…) para que se sumen automáticamente y se hereden a los próximos meses.
              </p>
            </div>
            {fixedItemError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {fixedItemError}
              </p>
            )}
          </div>

          <div className="mt-4 grid gap-6 lg:grid-cols-2 lg:divide-x lg:divide-slate-200">
            {/* Préstamos fijos */}
            <div className="lg:pr-4">
              <div className="flex items-baseline justify-between">
                <h4 className="text-xs font-semibold text-slate-800">
                  Préstamos fijos (coche, moto, etc.)
                </h4>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                  Total: {formatMoney(draft.loansMonthly, draft.currency)}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {loanItems.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin préstamos fijos añadidos.</p>
                ) : (
                  loanItems.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={60}
                        value={item.name}
                        aria-label={`Concepto ${item.name}`}
                        onChange={(e) => handleUpdateFixedItem(item.id, { name: e.target.value })}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.amount}
                        aria-label={`Importe ${item.name}`}
                        onChange={(e) =>
                          handleUpdateFixedItem(item.id, { amount: Number(e.target.value) || 0 })
                        }
                        className="h-9 w-28 rounded-lg border border-slate-300 px-2.5 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFixedItem(item.id)}
                        aria-label={`Eliminar ${item.name}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={60}
                    value={newLoanName}
                    onChange={(e) => setNewLoanName(e.target.value)}
                    placeholder="Ej. Coche, Préstamo..."
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newLoanAmount}
                    onChange={(e) => setNewLoanAmount(e.target.value)}
                    placeholder="€/mes"
                    className="h-9 w-28 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddFixedItem('loans')}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Añadir</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Suministros fijos */}
            <div className="lg:pl-6">
              <div className="flex items-baseline justify-between">
                <h4 className="text-xs font-semibold text-slate-800">
                  Suministros fijos (luz, agua, internet, comunidad…)
                </h4>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                  Total: {formatMoney(draft.utilitiesMonthly, draft.currency)}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {utilityItems.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin suministros fijos añadidos.</p>
                ) : (
                  utilityItems.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={60}
                        value={item.name}
                        aria-label={`Concepto ${item.name}`}
                        onChange={(e) => handleUpdateFixedItem(item.id, { name: e.target.value })}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.amount}
                        aria-label={`Importe ${item.name}`}
                        onChange={(e) =>
                          handleUpdateFixedItem(item.id, { amount: Number(e.target.value) || 0 })
                        }
                        className="h-9 w-28 rounded-lg border border-slate-300 px-2.5 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFixedItem(item.id)}
                        aria-label={`Eliminar ${item.name}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={60}
                    value={newUtilityName}
                    onChange={(e) => setNewUtilityName(e.target.value)}
                    placeholder="Ej. Luz, Agua, Internet..."
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newUtilityAmount}
                    onChange={(e) => setNewUtilityAmount(e.target.value)}
                    placeholder="€/mes"
                    className="h-9 w-28 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddFixedItem('utilities')}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Añadir</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Full Distribution Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Distribución Mensual Completa por Cuenta
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Desglose exacto desde los salarios reales hasta cada cuenta conjunta, ahorro, paga extra y cuentas personales.
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-4 py-3">Cuenta / Partida</th>
                <th className="px-4 py-3">Detalle</th>
                <th className="px-4 py-3 text-right">{draft.holder1Name} ({p1Pct} %)</th>
                <th className="px-4 py-3 text-right">{draft.holder2Name} ({p2Pct} %)</th>
                <th className="px-4 py-3 text-right">Total Mensual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.jointBreakdown.slice(0, 5).map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{row.subtitle}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-800">
                    {formatMoney(row.t1Amount, draft.currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-800">
                    {formatMoney(row.t2Amount, draft.currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatMoney(row.totalAmount, draft.currency)}
                  </td>
                </tr>
              ))}

              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="px-4 py-3">Subtotal Cuenta Conjunta Gastos Mensuales</td>
                <td className="px-4 py-3 text-xs text-slate-500">Partidas 1 a 5</td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointExpensesT1, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointExpensesT2, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointExpensesMonthly, draft.currency)}
                </td>
              </tr>

              {summary.jointBreakdown.slice(5).map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{row.subtitle}</td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-800">
                    {formatMoney(row.t1Amount, draft.currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-800">
                    {formatMoney(row.t2Amount, draft.currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatMoney(row.totalAmount, draft.currency)}
                  </td>
                </tr>
              ))}

              <tr className="border-t-2 border-blue-200 bg-blue-50/50 font-semibold text-blue-950">
                <td className="px-4 py-3">Total Aportación Bloque Conjunto</td>
                <td className="px-4 py-3 text-xs text-blue-800">
                  Gastos + Recibos Anuales + Ahorro + Fondo Inversión
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointT1Contribution, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointT2Contribution, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.jointTotalMonthly, draft.currency)}
                </td>
              </tr>

              <tr className="bg-amber-50/40 font-medium text-amber-950">
                <td className="px-4 py-3">Cuenta Remunerada Paga Extra {draft.holder1Name}</td>
                <td className="px-4 py-3 text-xs text-amber-800">
                  Apartado mensual propio ({draft.holder1PayPeriods} pagas)
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.extraReserve1, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-400">
                  {summary.extraReserve2 > 0
                    ? formatMoney(summary.extraReserve2, draft.currency)
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums">
                  {formatMoney(summary.extraReserve1 + summary.extraReserve2, draft.currency)}
                </td>
              </tr>

              <tr className="bg-white font-semibold">
                <td className="px-4 py-3 text-slate-900">
                  Restante a Cuenta Personal {draft.holder1Name}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  Salario real − Paga extra − Bloque conjunto
                </td>
                <td
                  className={`px-4 py-3 text-right font-mono text-sm tabular-nums ${
                    summary.personalT1Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(summary.personalT1Remaining, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-400">
                  —
                </td>
                <td
                  className={`px-4 py-3 text-right font-mono text-sm tabular-nums ${
                    summary.personalT1Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(summary.personalT1Remaining, draft.currency)}
                </td>
              </tr>

              <tr className="bg-white font-semibold">
                <td className="px-4 py-3 text-slate-900">
                  Restante a Cuenta Personal {draft.holder2Name}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  Salario real ({draft.holder2PayPeriods} pagas) − Bloque conjunto
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-400">
                  —
                </td>
                <td
                  className={`px-4 py-3 text-right font-mono text-sm tabular-nums ${
                    summary.personalT2Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(summary.personalT2Remaining, draft.currency)}
                </td>
                <td
                  className={`px-4 py-3 text-right font-mono text-sm tabular-nums ${
                    summary.personalT2Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(summary.personalT2Remaining, draft.currency)}
                </td>
              </tr>

              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="px-4 py-3">Total Salarios Reales del Hogar</td>
                <td className="px-4 py-3 text-xs text-slate-500">100 % distribuido</td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.realSalary1, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.realSalary2, draft.currency)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                  {formatMoney(summary.totalRealSalary, draft.currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {anyNegativeRemaining && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
            Atención: Con la configuración actual, las aportaciones conjuntas y reservas superan el salario real de al menos uno de los dos titulares.
          </div>
        )}
      </section>
    </div>
  );
}
