import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  ANNUAL_BILL_CATEGORIES,
  FIELD_LIMITS,
  formatMoney,
  getFrequencyDivisor,
  type AnnualBill,
  type BillFrequency,
  type HouseholdConfig,
} from '../types/finance';

export interface SchoolUpdatePayload {
  diningDaysPerMonth: number;
  diningPricePerDay: number;
  morningClubDays: number;
  morningClubPricePerDay: number;
  extracurricularCount: number;
  extracurricularPrice: number;
  otherChildrenMonthly: number;
}

interface AnnualBillsDiningTabProps {
  config: HouseholdConfig;
  annualBills: AnnualBill[];
  onCreateBill: (input: {
    name: string;
    amount: number;
    frequency: BillFrequency;
    dueMonth: string;
    category: string;
  }) => Promise<void>;
  onDeleteBill: (billId: string) => Promise<void>;
  onUpdateSchool: (payload: SchoolUpdatePayload) => Promise<void>;
}

const FREQUENCIES: BillFrequency[] = ['Anual', 'Semestral', 'Trimestral', 'Bimestral'];

export function AnnualBillsDiningTab({
  config,
  annualBills,
  onCreateBill,
  onDeleteBill,
  onUpdateSchool,
}: AnnualBillsDiningTabProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<BillFrequency>('Anual');
  const [dueMonth, setDueMonth] = useState('Anual');
  const [category] = useState<string>(ANNUAL_BILL_CATEGORIES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [diningDays, setDiningDays] = useState(config.diningDaysPerMonth);
  const [diningPrice, setDiningPrice] = useState(config.diningPricePerDay);
  const [morningDays, setMorningDays] = useState(config.morningClubDays);
  const [morningPrice, setMorningPrice] = useState(config.morningClubPricePerDay);
  const [extraCount, setExtraCount] = useState(config.extracurricularCount);
  const [extraPrice, setExtraPrice] = useState(config.extracurricularPrice);
  const [otherChildren, setOtherChildren] = useState(config.otherChildrenMonthly);
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolSaved, setSchoolSaved] = useState(false);

  useEffect(() => {
    setDiningDays(config.diningDaysPerMonth);
    setDiningPrice(config.diningPricePerDay);
    setMorningDays(config.morningClubDays);
    setMorningPrice(config.morningClubPricePerDay);
    setExtraCount(config.extracurricularCount);
    setExtraPrice(config.extracurricularPrice);
    setOtherChildren(config.otherChildrenMonthly);
  }, [
    config.diningDaysPerMonth,
    config.diningPricePerDay,
    config.morningClubDays,
    config.morningClubPricePerDay,
    config.extracurricularCount,
    config.extracurricularPrice,
    config.otherChildrenMonthly,
  ]);

  const totalMonthlyProvision = annualBills.reduce(
    (sum, b) => sum + b.amount / getFrequencyDivisor(b.frequency),
    0
  );
  const totalAnnualized = totalMonthlyProvision * 12;

  const diningTotal = Math.round(diningDays * diningPrice * 100) / 100;
  const morningClubTotal = Math.round(morningDays * morningPrice * 100) / 100;
  const extracurricularTotal = Math.round(extraCount * extraPrice * 100) / 100;
  const schoolTotal = Math.round((diningTotal + morningClubTotal + extracurricularTotal) * 100) / 100;
  const totalChildren = Math.round((schoolTotal + otherChildren) * 100) / 100;

  const handleAddBill = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const parsedAmount = Number(amount.replace(',', '.'));
    if (!name.trim()) {
      setError('Introduce el concepto del recibo.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('El importe debe ser mayor que 0.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateBill({
        name: name.trim().slice(0, FIELD_LIMITS.billNameMax),
        amount: parsedAmount,
        frequency,
        dueMonth: dueMonth.trim() || 'Anual',
        category,
      });
      setName('');
      setAmount('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el recibo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSchool = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingSchool(true);
    setSchoolSaved(false);
    try {
      await onUpdateSchool({
        diningDaysPerMonth: diningDays,
        diningPricePerDay: diningPrice,
        morningClubDays: morningDays,
        morningClubPricePerDay: morningPrice,
        extracurricularCount: extraCount,
        extracurricularPrice: extraPrice,
        otherChildrenMonthly: otherChildren,
      });
      setSchoolSaved(true);
    } finally {
      setSavingSchool(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Recibos del Colegio: Comedor, Aula Matinal y Extraescolares */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Recibos del Colegio y Niños (Cuenta Conjunta)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Desglose mensual del colegio (comedor, aula matinal y extraescolares) y actividades fuera del colegio.
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">Total Mensual Colegio</p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-blue-700">
              {formatMoney(schoolTotal, config.currency)}/mes
            </p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
              Total Bloque Niños (colegio + fuera): {formatMoney(totalChildren, config.currency)}/mes
            </p>
          </div>
        </div>

        {/* Summary breakdown strip */}
        <dl className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium text-slate-500">Comedor</dt>
            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {formatMoney(diningTotal, config.currency)}
            </dd>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
              {diningDays} días × {formatMoney(diningPrice, config.currency)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium text-slate-500">Aula Matinal</dt>
            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {formatMoney(morningClubTotal, config.currency)}
            </dd>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
              {morningDays} días × {formatMoney(morningPrice, config.currency)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-medium text-slate-500">Extraescolares</dt>
            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
              {formatMoney(extracurricularTotal, config.currency)}
            </dd>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
              {extraCount} actividades × {formatMoney(extraPrice, config.currency)}
            </dd>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5">
            <dt className="text-xs font-medium text-blue-800">Total Colegio Mensual</dt>
            <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-blue-900">
              {formatMoney(schoolTotal, config.currency)}
            </dd>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-blue-700">
              + {formatMoney(otherChildren, config.currency)} fuera del colegio
            </dd>
          </div>
        </dl>

        <form onSubmit={handleSaveSchool} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="din-days" className="block text-xs font-medium text-slate-600">
                Días Comedor (total hijos/mes)
              </label>
              <input
                id="din-days"
                type="number"
                min="0"
                max="62"
                step="1"
                value={diningDays}
                onChange={(e) => setDiningDays(Math.min(62, Math.max(0, Number(e.target.value) || 0)))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="din-price" className="block text-xs font-medium text-slate-600">
                Precio Comedor / día (€)
              </label>
              <input
                id="din-price"
                type="number"
                min="0"
                step="0.01"
                value={diningPrice}
                onChange={(e) => setDiningPrice(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="am-days" className="block text-xs font-medium text-slate-600">
                Días Aula Matinal (total hijos/mes)
              </label>
              <input
                id="am-days"
                type="number"
                min="0"
                max="62"
                step="1"
                value={morningDays}
                onChange={(e) => setMorningDays(Math.min(62, Math.max(0, Number(e.target.value) || 0)))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="am-price" className="block text-xs font-medium text-slate-600">
                Precio Aula Matinal / día (€)
              </label>
              <input
                id="am-price"
                type="number"
                min="0"
                step="0.01"
                value={morningPrice}
                onChange={(e) => setMorningPrice(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ext-count" className="block text-xs font-medium text-slate-600">
                Nº Extraescolares al mes
              </label>
              <input
                id="ext-count"
                type="number"
                min="0"
                max="20"
                step="1"
                value={extraCount}
                onChange={(e) => setExtraCount(Math.min(20, Math.max(0, Number(e.target.value) || 0)))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ext-price" className="block text-xs font-medium text-slate-600">
                Precio por Extraescolar (€)
              </label>
              <input
                id="ext-price"
                type="number"
                min="0"
                step="0.01"
                value={extraPrice}
                onChange={(e) => setExtraPrice(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="oth-children" className="block text-xs font-medium text-slate-600">
                Extraescolares fuera del colegio (€)
              </label>
              <input
                id="oth-children"
                type="number"
                min="0"
                step="0.01"
                value={otherChildren}
                onChange={(e) => setOtherChildren(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="flex items-end gap-3">
              <button
                type="submit"
                disabled={savingSchool}
                className="h-10 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {savingSchool ? 'Guardando...' : 'Actualizar colegio y niños'}
              </button>
              {schoolSaved && <span className="text-xs font-medium text-emerald-700">Guardado</span>}
            </div>
          </div>
        </form>
      </section>

      {/* Recibos Anuales y Periódicos */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cuenta de Recibos Anuales y Periódicos
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Dinero apartado cada mes en su cuenta específica para tener cubiertos los pagos anuales al llegar.
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
              {formatMoney(totalMonthlyProvision, config.currency)}/mes
            </p>
            <p className="font-mono text-xs tabular-nums text-slate-500">
              {formatMoney(totalAnnualized, config.currency)}/año
            </p>
          </div>
        </div>

        <form onSubmit={handleAddBill} className="mt-5 grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label htmlFor="bill-name" className="sr-only">
              Concepto del recibo
            </label>
            <input
              id="bill-name"
              type="text"
              maxLength={FIELD_LIMITS.billNameMax}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Seguro Hogar o IBI"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="bill-amount" className="sr-only">
              Importe
            </label>
            <input
              id="bill-amount"
              type="number"
              step="0.01"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Importe"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="bill-freq" className="sr-only">
              Periodicidad
            </label>
            <select
              id="bill-freq"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as BillFrequency)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="bill-month" className="sr-only">
              Mes de cobro
            </label>
            <input
              id="bill-month"
              type="text"
              maxLength={FIELD_LIMITS.dueMonthMax}
              value={dueMonth}
              onChange={(e) => setDueMonth(e.target.value)}
              placeholder="Mes"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Añadir</span>
            </button>
          </div>
        </form>
        {error && (
          <p role="alert" className="mt-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 overflow-x-auto">
          {annualBills.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Sin recibos periódicos registrados.
            </p>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Concepto</th>
                  <th className="px-4 py-3">Periodicidad</th>
                  <th className="px-4 py-3">Mes cargo</th>
                  <th className="px-4 py-3 text-right">Importe recibo</th>
                  <th className="px-4 py-3 text-right">Provisión / mes</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {annualBills.map((bill) => {
                  const monthly = bill.amount / getFrequencyDivisor(bill.frequency);
                  return (
                    <tr key={bill.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{bill.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{bill.frequency}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{bill.dueMonth}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                        {formatMoney(bill.amount, config.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                        {formatMoney(monthly, config.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteBill(bill.id)}
                          aria-label={`Eliminar ${bill.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
