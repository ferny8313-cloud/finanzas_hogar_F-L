import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  computeHouseholdAccounts,
  FIELD_LIMITS,
  formatMoney,
  formatMonthLabel,
  type AnnualBill,
  type HouseholdConfig,
  type PayPeriods,
  type SplitMode,
  type TicketTransaction,
} from '../types/finance';

interface PanelSevenAccountsProps {
  config: HouseholdConfig;
  annualBills: AnnualBill[];
  transactions: TicketTransaction[];
  selectedMonth: string;
  sourceMonthKey: string | null;
  isExactSnapshot: boolean;
  seeding: boolean;
  onSaveConfig: (next: Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>) => Promise<void>;
  onResetAmounts: () => Promise<void>;
  onOpenSchoolTab: () => void;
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
}: PanelSevenAccountsProps) {
  const [draft, setDraft] = useState<Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>>({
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
    loansMonthly: config.loansMonthly,
    utilitiesMonthly: config.utilitiesMonthly,
    fixedBillsMonthly: config.fixedBillsMonthly,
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
    sharedWithEmail: config.sharedWithEmail,
  });

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft({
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
      loansMonthly: config.loansMonthly,
      utilitiesMonthly: config.utilitiesMonthly,
      fixedBillsMonthly: config.fixedBillsMonthly,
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
      sharedWithEmail: config.sharedWithEmail,
    });
    setSavedNotice(false);
  }, [config, selectedMonth]);

  const previewConfig: HouseholdConfig = {
    ownerId: config.ownerId,
    seededDemo: config.seededDemo,
    ...draft,
  };

  const summary = computeHouseholdAccounts(previewConfig, annualBills);
  const p1Pct = Math.round(summary.prop1 * 1000) / 10;
  const p2Pct = Math.round(summary.prop2 * 1000) / 10;

  const monthPersonalSpending = useMemo(() => {
    const monthTx = transactions.filter((t) => t.monthKey === selectedMonth && t.type === 'expense');
    const t1 = monthTx
      .filter((t) => t.paidBy === 'Titular 1')
      .reduce((sum, t) => sum + t.amount, 0);
    const t2 = monthTx
      .filter((t) => t.paidBy === 'Titular 2')
      .reduce((sum, t) => sum + t.amount, 0);
    return { t1: Math.round(t1 * 100) / 100, t2: Math.round(t2 * 100) / 100 };
  }, [transactions, selectedMonth]);

  const t1FreeAfterExpenses =
    Math.round((summary.personalT1Remaining - monthPersonalSpending.t1) * 100) / 100;
  const t2FreeAfterExpenses =
    Math.round((summary.personalT2Remaining - monthPersonalSpending.t2) * 100) / 100;
  const anyNegativeRemaining = summary.personalT1Remaining < 0 || summary.personalT2Remaining < 0;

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
      {/* Banner to start from 0 / reset amounts */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Tus datos privados están guardados solo en tu cuenta
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Introduce abajo los salarios de cada titular y las partidas mensuales de tu hogar, o reinicia todos los importes a 0 € para empezar desde cero.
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

      {/* KPI Strip */}
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">Salarios Reales del Hogar</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatMoney(summary.totalRealSalary, draft.currency)}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            Base reparto: {formatMoney(summary.totalBase, draft.currency)} ({p1Pct}% / {p2Pct}%)
          </dd>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
          <dt className="text-xs font-medium text-blue-900">Total Bloque Conjunto</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-blue-800">
            {formatMoney(summary.jointTotalMonthly, draft.currency)}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-blue-700">
            Gastos + Anuales + Ahorro + Inversión
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">
            Cuenta Personal {draft.holder1Name} (Restante)
          </dt>
          <dd
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              summary.personalT1Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatMoney(summary.personalT1Remaining, draft.currency)}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            + {formatMoney(summary.extraReserve1, draft.currency)} en cuenta paga extra
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">
            Cuenta Personal {draft.holder2Name} (Restante)
          </dt>
          <dd
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              summary.personalT2Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatMoney(summary.personalT2Remaining, draft.currency)}
          </dd>
          <dd className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            {draft.holder2PayPeriods} pagas · Aporta {formatMoney(summary.jointT2Contribution, draft.currency)}
          </dd>
        </div>
      </dl>

      {/* Real Bank Accounts Overview (7 Separate Accounts / Products) */}
      <div className="space-y-4">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-blue-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  1. Cuenta Conjunta Gastos
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Hipotecas, préstamos, suministros, super/ocio y niños
                </p>
              </div>
              <span className="font-mono text-base font-bold tabular-nums text-blue-700">
                {formatMoney(summary.jointExpensesMonthly, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder1Name} ({p1Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.jointExpensesT1, draft.currency)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder2Name} ({p2Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.jointExpensesT2, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  2. Cuenta Recibos Anuales
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Cuenta independiente para seguros, IBI y anuales
                </p>
              </div>
              <span className="font-mono text-base font-bold tabular-nums text-slate-900">
                {formatMoney(summary.annualProvisionMonthly, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder1Name} ({p1Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.annualProvisionT1, draft.currency)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder2Name} ({p2Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.annualProvisionT2, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  3. Cuenta Conjunta de Ahorro
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Banco independiente para ahorro común
                </p>
              </div>
              <span className="font-mono text-base font-bold tabular-nums text-emerald-700">
                {formatMoney(summary.commonSavingsMonthly, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder1Name} ({p1Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.commonSavingsT1, draft.currency)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder2Name} ({p2Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.commonSavingsT2, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  4. Fondo Inversión Conjunto
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Entidad y producto de inversión aparte
                </p>
              </div>
              <span className="font-mono text-base font-bold tabular-nums text-indigo-700">
                {formatMoney(summary.investmentMonthly, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder1Name} ({p1Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.investmentT1, draft.currency)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">{draft.holder2Name} ({p2Pct}%)</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.investmentT2, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-amber-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  5. Cuenta Remunerada Paga Extra
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Apartado mensual de {draft.holder1Name} ({draft.holder1PayPeriods} pagas)
                </p>
              </div>
              <span className="font-mono text-base font-bold tabular-nums text-amber-800">
                {formatMoney(summary.extraReserve1, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">Acumulado en 12 meses</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatMoney(summary.extraReserve1 * 12, draft.currency)}/año
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Base mensual tras apartado</dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  {formatMoney(summary.base1, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  6. Cuenta Personal {draft.holder1Name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Restante tras paga extra y bloque conjunto
                </p>
              </div>
              <span
                className={`font-mono text-base font-bold tabular-nums ${
                  summary.personalT1Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {formatMoney(summary.personalT1Remaining, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">Gastos personales ({formatMonthLabel(selectedMonth)})</dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  −{formatMoney(monthPersonalSpending.t1, draft.currency)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-1.5">
                <dt className="font-medium text-slate-700">Saldo libre tras sus gastos</dt>
                <dd
                  className={`font-mono font-semibold tabular-nums ${
                    t1FreeAfterExpenses < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(t1FreeAfterExpenses, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  7. Cuenta Personal {draft.holder2Name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Restante de su salario ({draft.holder2PayPeriods} pagas) tras bloque conjunto
                </p>
              </div>
              <span
                className={`font-mono text-base font-bold tabular-nums ${
                  summary.personalT2Remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {formatMoney(summary.personalT2Remaining, draft.currency)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">Gastos personales ({formatMonthLabel(selectedMonth)})</dt>
                <dd className="font-mono tabular-nums text-slate-700">
                  −{formatMoney(monthPersonalSpending.t2, draft.currency)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-1.5">
                <dt className="font-medium text-slate-700">Saldo libre tras sus gastos</dt>
                <dd
                  className={`font-mono font-semibold tabular-nums ${
                    t2FreeAfterExpenses < 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(t2FreeAfterExpenses, draft.currency)}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </div>

      {/* Form: Salarios, Pagas, Gastos Conjuntos, Ahorro e Inversión */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6">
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
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-700">Guardado en la nube</span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? 'Guardando...' : 'Guardar parámetros'}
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
            <label htmlFor="cfg-prestamos" className="block text-xs font-medium text-slate-600">
              2. Préstamos fijos (€/mes)
            </label>
            <input
              id="cfg-prestamos"
              type="number"
              step="0.01"
              min="0"
              value={draft.loansMonthly}
              onChange={(e) => setDraft((p) => ({ ...p, loansMonthly: Number(e.target.value) || 0 }))}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cfg-suministros" className="block text-xs font-medium text-slate-600">
              3. Suministros fijos hogar (€/mes)
            </label>
            <input
              id="cfg-suministros"
              type="number"
              step="0.01"
              min="0"
              value={draft.utilitiesMonthly}
              onChange={(e) =>
                setDraft((p) => ({ ...p, utilitiesMonthly: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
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
