import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  computeHouseholdAccounts,
  EXPENSE_CATEGORIES,
  formatMoney,
  formatMonthLabel,
  INCOME_CATEGORIES,
  type AnnualBill,
  type HouseholdConfig,
  type TicketTransaction,
} from '../types/finance';
import type { QuickTicketPreset } from './TransactionModal';

interface TicketsBudgetTabProps {
  config: HouseholdConfig;
  annualBills: AnnualBill[];
  transactions: TicketTransaction[];
  selectedMonth: string;
  isSharedPartner: boolean;
  onNewTicket: (preset?: QuickTicketPreset) => void;
  onEditTicket: (tx: TicketTransaction) => void;
  onDeleteTicket: (txId: string) => Promise<void>;
}

export function TicketsBudgetTab({
  config,
  annualBills,
  transactions,
  selectedMonth,
  isSharedPartner,
  onNewTicket,
  onEditTicket,
  onDeleteTicket,
}: TicketsBudgetTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [paidByFilter, setPaidByFilter] = useState('Todos');

  const summary = computeHouseholdAccounts(config, annualBills);
  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.monthKey === selectedMonth),
    [transactions, selectedMonth]
  );

  const superOcioSpent = useMemo(
    () =>
      monthTransactions
        .filter(
          (tx) =>
            tx.type === 'expense' &&
            (tx.category === 'Super / Ocio familiar' || tx.category === 'Super / Ocio')
        )
        .reduce((sum, tx) => sum + tx.amount, 0),
    [monthTransactions]
  );

  const totalCommonExpenses = useMemo(
    () =>
      monthTransactions
        .filter((tx) => tx.type === 'expense' && tx.paidBy === 'Cuenta Común')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [monthTransactions]
  );

  const personalSpent = useMemo(() => {
    const t1 = monthTransactions
      .filter((tx) => tx.type === 'expense' && tx.paidBy === 'Titular 1')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const t2 = monthTransactions
      .filter((tx) => tx.type === 'expense' && tx.paidBy === 'Titular 2')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const savingsOut = monthTransactions
      .filter((tx) => tx.type === 'expense' && tx.paidBy === 'Ahorro Común')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const investmentOut = monthTransactions
      .filter((tx) => tx.type === 'expense' && tx.paidBy === 'Fondo Inversión')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const remuneratedOut = monthTransactions
      .filter((tx) => tx.type === 'expense' && tx.paidBy === 'Cuenta Remunerada')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const remuneratedIn = monthTransactions
      .filter((tx) => tx.type === 'income' && tx.paidBy === 'Cuenta Remunerada')
      .reduce((sum, tx) => sum + tx.amount, 0);
    return {
      t1: Math.round(t1 * 100) / 100,
      t2: Math.round(t2 * 100) / 100,
      savingsOut: Math.round(savingsOut * 100) / 100,
      investmentOut: Math.round(investmentOut * 100) / 100,
      remuneratedOut: Math.round(remuneratedOut * 100) / 100,
      remuneratedIn: Math.round(remuneratedIn * 100) / 100,
    };
  }, [monthTransactions]);

  const groceriesMonthlyTarget = summary.groceriesMonthly;
  const groceriesRatio =
    groceriesMonthlyTarget > 0 ? Math.round((superOcioSpent / groceriesMonthlyTarget) * 100) : 0;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTransactions.filter((tx) => {
      if (categoryFilter !== 'Todas' && tx.category !== categoryFilter) return false;
      if (paidByFilter !== 'Todos' && tx.paidBy !== paidByFilter) return false;
      if (q && !tx.description.toLowerCase().includes(q) && !tx.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [monthTransactions, categoryFilter, paidByFilter, searchQuery]);

  const handleExportCsv = () => {
    const header = ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Cuenta/Titular', 'Método', 'Importe'];
    const rows = filtered.map((tx) => [
      tx.date,
      tx.type === 'income' ? 'Ingreso' : 'Gasto',
      tx.category,
      `"${tx.description.replace(/"/g, '""')}"`,
      tx.paidBy,
      tx.paymentMethod,
      tx.type === 'income' ? tx.amount.toFixed(2) : (-tx.amount).toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tickets-hogar-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const allCategories = ['Todas', ...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  const myHolderName = isSharedPartner ? config.holder2Name : config.holder1Name;

  return (
    <div className="space-y-6">
      {/* Atajos rápidos de registro diario */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
        <span className="text-xs font-semibold text-slate-600">
          Registro rápido en {formatMonthLabel(selectedMonth)}:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNewTicket('supermarket')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-700 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Supermercado</span>
          </button>
          <button
            type="button"
            onClick={() => onNewTicket('personal')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-700 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Personal {myHolderName}</span>
          </button>
          <button
            type="button"
            onClick={() => onNewTicket('joint')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-700 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Cuenta conjunta</span>
          </button>
        </div>
      </div>

      {/* Progress bars for Super/Ocio & Cuenta Común */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Control Super / Ocio (Comida y Salidas)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Presupuesto: {formatMoney(config.weeklyGroceriesBudget, config.currency)}/semana (
                {formatMoney(groceriesMonthlyTarget, config.currency)}/mes)
              </p>
            </div>
            <span
              className={`text-xs font-semibold ${
                groceriesRatio > 100
                  ? 'text-red-700'
                  : groceriesRatio >= 80
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {groceriesRatio > 100 ? 'Excedido' : groceriesRatio >= 80 ? 'En límite' : 'En margen'}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between font-mono text-xs tabular-nums text-slate-700">
            <span>Registrado: {formatMoney(superOcioSpent, config.currency)}</span>
            <span>{groceriesRatio} %</span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                groceriesRatio > 100
                  ? 'bg-red-600'
                  : groceriesRatio >= 80
                  ? 'bg-amber-600'
                  : 'bg-emerald-600'
              }`}
              style={{ width: `${Math.min(100, groceriesRatio)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Gastos en Cuenta Conjunta ({formatMonthLabel(selectedMonth)})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Dotación prevista: {formatMoney(summary.jointTotalMonthly, config.currency)}
              </p>
            </div>
            <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
              {formatMoney(totalCommonExpenses, config.currency)}
            </span>
          </div>
          <p className="mt-3 font-mono text-xs tabular-nums text-slate-500">
            Personal {config.holder1Name}: {formatMoney(personalSpent.t1, config.currency)} /{' '}
            {formatMoney(summary.personalT1Remaining, config.currency)} · Personal {config.holder2Name}:{' '}
            {formatMoney(personalSpent.t2, config.currency)} /{' '}
            {formatMoney(summary.personalT2Remaining, config.currency)}
          </p>
          {(personalSpent.savingsOut > 0 || personalSpent.investmentOut > 0) && (
            <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
              Retiradas / ventas: Ahorro Común {formatMoney(personalSpent.savingsOut, config.currency)} · Fondo Inversión{' '}
              {formatMoney(personalSpent.investmentOut, config.currency)}
            </p>
          )}
          {(personalSpent.remuneratedIn > 0 || personalSpent.remuneratedOut > 0) && (
            <p className="mt-1 font-mono text-xs tabular-nums text-amber-800">
              Cuenta Remunerada: +{formatMoney(personalSpent.remuneratedIn, config.currency)} abonado · −
              {formatMoney(personalSpent.remuneratedOut, config.currency)} retirado
            </p>
          )}
        </div>
      </div>

      {/* Tickets table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ticket..."
                aria-label="Buscar ticket"
                className="h-9 w-52 rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar categoría"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'Todas' ? 'Todas las categorías' : cat}
                </option>
              ))}
            </select>

            <select
              value={paidByFilter}
              onChange={(e) => setPaidByFilter(e.target.value)}
              aria-label="Filtrar pagador"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
            >
              <option value="Todos">Todas las cuentas</option>
              <option value="Cuenta Común">Cuenta Conjunta</option>
              <option value="Cuenta Remunerada">Cuenta Remunerada ({config.holder1Name})</option>
              <option value="Ahorro Común">Cuenta Ahorro Común</option>
              <option value="Fondo Inversión">Fondo de Inversión</option>
              <option value="Titular 1">Personal {config.holder1Name}</option>
              <option value="Titular 2">Personal {config.holder2Name}</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onNewTicket()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Añadir ticket</span>
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">
              No hay tickets registrados en {formatMonthLabel(selectedMonth)} con estos filtros.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Comercio / Concepto</th>
                  <th className="px-5 py-3">Categoría</th>
                  <th className="px-5 py-3">Imputado a</th>
                  <th className="px-5 py-3 text-right">Importe</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => {
                  const paidByLabel =
                    tx.paidBy === 'Titular 1'
                      ? `Personal ${config.holder1Name}`
                      : tx.paidBy === 'Titular 2'
                        ? `Personal ${config.holder2Name}`
                        : tx.paidBy === 'Cuenta Remunerada'
                          ? 'Cuenta Remunerada'
                          : tx.paidBy === 'Ahorro Común'
                            ? 'Cuenta Ahorro Común'
                            : tx.paidBy === 'Fondo Inversión'
                              ? 'Fondo de Inversión'
                              : 'Cuenta Conjunta';

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900">{tx.description}</td>
                      <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {tx.category}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {paidByLabel}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'income' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '−'}
                        {formatMoney(tx.amount, config.currency)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTicket(tx)}
                            aria-label={`Editar ${tx.description}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteTicket(tx.id)}
                            aria-label={`Eliminar ${tx.description}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
