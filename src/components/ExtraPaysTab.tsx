import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  FIELD_LIMITS,
  formatMoney,
  MONTH_NAMES,
  type ExtraPaycheck,
  type HolderOption,
  type HouseholdConfig,
} from '../types/finance';

interface ExtraPaysTabProps {
  config: HouseholdConfig;
  extraPays: ExtraPaycheck[];
  onCreateExtraPay: (input: Omit<ExtraPaycheck, 'id' | 'ownerId'>) => Promise<void>;
  onDeleteExtraPay: (extraId: string) => Promise<void>;
}

type ExtraPayKind = 'verano' | 'navidad' | 'custom';

export function ExtraPaysTab({
  config,
  extraPays,
  onCreateExtraPay,
  onDeleteExtraPay,
}: ExtraPaysTabProps) {
  const [holder, setHolder] = useState<HolderOption>('Titular 1');
  const [payKind, setPayKind] = useState<ExtraPayKind>('verano');
  const [label, setLabel] = useState('Paga de Verano');
  const [amount, setAmount] = useState('');
  const [month, setMonth] = useState('Julio');
  const [pctCommon, setPctCommon] = useState(40);
  const [pctInvestment, setPctInvestment] = useState(25);
  const [pctSavings, setPctSavings] = useState(20);
  const [pctPersonal, setPctPersonal] = useState(15);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectPayKind = (nextKind: ExtraPayKind) => {
    setPayKind(nextKind);
    if (nextKind === 'verano') {
      setLabel('Paga de Verano');
      setMonth('Julio');
    } else if (nextKind === 'navidad') {
      setLabel('Paga de Navidad');
      setMonth('Diciembre');
    } else if (label === 'Paga de Verano' || label === 'Paga de Navidad') {
      setLabel('');
    }
  };

  const pctSum =
    Math.round(pctCommon) +
    Math.round(pctInvestment) +
    Math.round(pctSavings) +
    Math.round(pctPersonal);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount.replace(',', '.'));
    if (!label.trim()) {
      setError('Indica el nombre de la paga extra.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Introduce un importe neto mayor que 0.');
      return;
    }
    if (pctSum !== 100) {
      setError(`Los porcentajes suman ${pctSum} %. Deben sumar exactamente 100 %.`);
      return;
    }

    setSubmitting(true);
    try {
      await onCreateExtraPay({
        holder,
        label: label.trim().slice(0, FIELD_LIMITS.extraLabelMax),
        amount: parsedAmount,
        month: month.trim() || 'Julio',
        pctCommon,
        pctInvestment,
        pctSavings,
        pctPersonal,
      });
      setAmount('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la paga extra.');
    } finally {
      setSubmitting(false);
    }
  };

  const totals = extraPays.reduce(
    (acc, item) => {
      acc.total += item.amount;
      acc.common += (item.amount * item.pctCommon) / 100;
      acc.investment += (item.amount * item.pctInvestment) / 100;
      acc.savings += (item.amount * item.pctSavings) / 100;
      acc.personal += (item.amount * item.pctPersonal) / 100;
      return acc;
    },
    { total: 0, common: 0, investment: 0, savings: 0, personal: 0 }
  );

  return (
    <div className="space-y-6">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">
            {config.holder1Name} ({config.holder1PayPeriods} pagas) · Cuenta Remunerada Propia
          </dt>
          <dd className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-amber-800">
            {formatMoney(config.holder1ExtraReserve, config.currency)}/mes ·{' '}
            {formatMoney(config.holder1ExtraReserve * 12, config.currency)}/año
          </dd>
          <dd className="mt-1 text-xs text-slate-600">
            Apartados de tu salario real ({formatMoney(config.holder1Income, config.currency)}) a tu Cuenta Remunerada para generar tu propia paga extra (ej.{' '}
            {formatMoney(config.holder1ExtraReserve * 6, config.currency)} en julio y diciembre).
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <dt className="text-xs font-medium text-slate-500">
            {config.holder2Name} ({config.holder2PayPeriods} pagas) · Pagas Extras de Empresa
          </dt>
          <dd className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatMoney(config.holder2Income, config.currency)}/mes base
          </dd>
          <dd className="mt-1 text-xs text-slate-600">
            {config.holder2PayPeriods === 14
              ? 'Percibe 2 pagas extras anuales (verano en julio y Navidad en diciembre); regístralas abajo para repartirlas.'
              : 'Mismo esquema de 12 pagas mensuales.'}
          </dd>
        </div>
      </dl>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Reparto de Pagas Extras y Bonificaciones
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Elige paga de verano (julio) o paga de Navidad (diciembre), o introduce otra bonificación, y asigna su reparto.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => handleSelectPayKind('verano')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                payKind === 'verano'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paga de Verano (Julio)
            </button>
            <button
              type="button"
              onClick={() => handleSelectPayKind('navidad')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                payKind === 'navidad'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paga de Navidad (Diciembre)
            </button>
            <button
              type="button"
              onClick={() => handleSelectPayKind('custom')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                payKind === 'custom'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Otra paga
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="ex-holder" className="block text-xs font-medium text-slate-600">
              Titular
            </label>
            <select
              id="ex-holder"
              value={holder}
              onChange={(e) => setHolder(e.target.value as HolderOption)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              <option value="Titular 1">{config.holder1Name}</option>
              <option value="Titular 2">{config.holder2Name}</option>
            </select>
          </div>

          <div>
            <label htmlFor="ex-label" className="block text-xs font-medium text-slate-600">
              Concepto
            </label>
            <input
              id="ex-label"
              type="text"
              maxLength={FIELD_LIMITS.extraLabelMax}
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (
                  e.target.value !== 'Paga de Verano' &&
                  e.target.value !== 'Paga de Navidad'
                ) {
                  setPayKind('custom');
                }
              }}
              placeholder="Ej. Paga de Verano"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ex-amount" className="block text-xs font-medium text-slate-600">
              Importe neto
            </label>
            <input
              id="ex-amount"
              type="number"
              step="0.01"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1950"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ex-month" className="block text-xs font-medium text-slate-600">
              Mes de cobro
            </label>
            <select
              id="ex-month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              {MONTH_NAMES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ex-p-com" className="block text-xs font-medium text-slate-600">
              % Cuenta Conjunta
            </label>
            <input
              id="ex-p-com"
              type="number"
              min="0"
              max="100"
              value={pctCommon}
              onChange={(e) => setPctCommon(Number(e.target.value) || 0)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ex-p-inv" className="block text-xs font-medium text-slate-600">
              % Inversión
            </label>
            <input
              id="ex-p-inv"
              type="number"
              min="0"
              max="100"
              value={pctInvestment}
              onChange={(e) => setPctInvestment(Number(e.target.value) || 0)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ex-p-sav" className="block text-xs font-medium text-slate-600">
              % Colchón / Ahorro
            </label>
            <input
              id="ex-p-sav"
              type="number"
              min="0"
              max="100"
              value={pctSavings}
              onChange={(e) => setPctSavings(Number(e.target.value) || 0)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ex-p-per" className="block text-xs font-medium text-slate-600">
              % Personal (Suma: {pctSum} %)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="ex-p-per"
                type="number"
                min="0"
                max="100"
                value={pctPersonal}
                onChange={(e) => setPctPersonal(Number(e.target.value) || 0)}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Añadir</span>
              </button>
            </div>
          </div>
        </form>

        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700">
            {error}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        {extraPays.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No hay pagas extras registradas todavía.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Titular</th>
                  <th className="px-5 py-3">Concepto</th>
                  <th className="px-5 py-3">Mes</th>
                  <th className="px-5 py-3 text-right">Importe</th>
                  <th className="px-5 py-3 text-right">Conjunta</th>
                  <th className="px-5 py-3 text-right">Inversión</th>
                  <th className="px-5 py-3 text-right">Colchón</th>
                  <th className="px-5 py-3 text-right">Personal</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {extraPays.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-xs font-medium text-slate-700">
                      {ex.holder === 'Titular 1' ? config.holder1Name : config.holder2Name}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">{ex.label}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{ex.month}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatMoney(ex.amount, config.currency)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney((ex.amount * ex.pctCommon) / 100, config.currency)} ({ex.pctCommon}%)
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney((ex.amount * ex.pctInvestment) / 100, config.currency)} (
                      {ex.pctInvestment}%)
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney((ex.amount * ex.pctSavings) / 100, config.currency)} ({ex.pctSavings}%)
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                      {formatMoney((ex.amount * ex.pctPersonal) / 100, config.currency)} ({ex.pctPersonal}%)
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteExtraPay(ex.id)}
                        aria-label={`Eliminar ${ex.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td colSpan={3} className="px-5 py-3">
                    Total anual en pagas extras
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">
                    {formatMoney(totals.total, config.currency)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                    {formatMoney(totals.common, config.currency)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                    {formatMoney(totals.investment, config.currency)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                    {formatMoney(totals.savings, config.currency)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                    {formatMoney(totals.personal, config.currency)}
                  </td>
                  <td className="px-5 py-3" />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
