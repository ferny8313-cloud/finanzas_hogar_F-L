import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  ANNUAL_BILL_CATEGORIES,
  FIELD_LIMITS,
  formatMoney,
  getBillOutflowInMonthIndex,
  getFrequencyDivisor,
  isBillDueInMonthIndex,
  MONTH_NAMES,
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
  onUpdateBill: (
    billId: string,
    input: {
      name: string;
      amount: number;
      frequency: BillFrequency;
      dueMonth: string;
      category: string;
    }
  ) => Promise<void>;
  onDeleteBill: (billId: string) => Promise<void>;
  onUpdateSchool: (payload: SchoolUpdatePayload) => Promise<void>;
}

const FREQUENCIES: BillFrequency[] = ['Anual', 'Semestral', 'Trimestral', 'Bimestral'];
const VARIED_MONTH_OPTION = 'Varios meses';
const DUE_MONTH_OPTIONS: string[] = [...MONTH_NAMES, VARIED_MONTH_OPTION];

export function AnnualBillsDiningTab({
  config,
  annualBills,
  onCreateBill,
  onUpdateBill,
  onDeleteBill,
  onUpdateSchool,
}: AnnualBillsDiningTabProps) {
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<BillFrequency>('Anual');
  const [dueMonth, setDueMonth] = useState<string>(MONTH_NAMES[0]);
  const [category, setCategory] = useState<string>(ANNUAL_BILL_CATEGORIES[0]);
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

  const monthlySchedule = useMemo(() => {
    const openingAnnual = config.openingBalances?.annualBills ?? 0;
    let running = openingAnnual;
    let minBalance = openingAnnual;
    let minMonth = MONTH_NAMES[0] as string;

    const byMonth = MONTH_NAMES.map((month, idx) => {
      const bills = annualBills.filter((b) => isBillDueInMonthIndex(b, idx));
      const scheduledTotal = Math.round(bills.reduce((sum, b) => sum + b.amount, 0) * 100) / 100;
      const outflowTotal =
        Math.round(
          annualBills.reduce((sum, b) => sum + getBillOutflowInMonthIndex(b, idx), 0) * 100
        ) / 100;
      running = Math.round((running + totalMonthlyProvision - outflowTotal) * 100) / 100;
      if (running < minBalance) {
        minBalance = running;
        minMonth = month;
      }
      return {
        month,
        bills,
        total: scheduledTotal,
        endBalance: running,
      };
    });

    const unscheduled = annualBills.filter(
      (b) => !MONTH_NAMES.some((m) => m.toLowerCase() === b.dueMonth.trim().toLowerCase())
    );

    return { byMonth, unscheduled, minBalance, minMonth, openingAnnual };
  }, [annualBills, config.openingBalances?.annualBills, totalMonthlyProvision]);

  const diningTotal = Math.round(diningDays * diningPrice * 100) / 100;
  const morningClubTotal = Math.round(morningDays * morningPrice * 100) / 100;
  const extracurricularTotal = Math.round(extraCount * extraPrice * 100) / 100;
  const schoolTotal = Math.round((diningTotal + morningClubTotal + extracurricularTotal) * 100) / 100;
  const totalChildren = Math.round((schoolTotal + otherChildren) * 100) / 100;

  const resetBillForm = () => {
    setEditingBillId(null);
    setName('');
    setAmount('');
    setFrequency('Anual');
    setDueMonth(MONTH_NAMES[0]);
    setCategory(ANNUAL_BILL_CATEGORIES[0]);
    setError(null);
  };

  const handleStartEditBill = (bill: AnnualBill) => {
    setEditingBillId(bill.id);
    setName(bill.name);
    setAmount(String(bill.amount));
    setFrequency(bill.frequency);
    setDueMonth(bill.dueMonth || MONTH_NAMES[0]);
    setCategory(bill.category || ANNUAL_BILL_CATEGORIES[0]);
    setError(null);
  };

  const handleSubmitBill = async (e: FormEvent<HTMLFormElement>) => {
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

    const payload = {
      name: name.trim().slice(0, FIELD_LIMITS.billNameMax),
      amount: parsedAmount,
      frequency,
      dueMonth: dueMonth.trim().slice(0, FIELD_LIMITS.dueMonthMax) || MONTH_NAMES[0],
      category: category.trim().slice(0, FIELD_LIMITS.categoryMax) || ANNUAL_BILL_CATEGORIES[0],
    };

    setSubmitting(true);
    try {
      if (editingBillId) {
        await onUpdateBill(editingBillId, payload);
      } else {
        await onCreateBill(payload);
      }
      resetBillForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el recibo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBillRow = async (billId: string) => {
    await onDeleteBill(billId);
    if (editingBillId === billId) {
      resetBillForm();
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

  const dueMonthSelectOptions = DUE_MONTH_OPTIONS.includes(dueMonth)
    ? DUE_MONTH_OPTIONS
    : [dueMonth, ...DUE_MONTH_OPTIONS];
  const categorySelectOptions = (ANNUAL_BILL_CATEGORIES as readonly string[]).includes(category)
    ? [...ANNUAL_BILL_CATEGORIES]
    : [category, ...ANNUAL_BILL_CATEGORIES];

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

        <form onSubmit={handleSubmitBill} className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
          {editingBillId && (
            <div className="mb-3 flex items-center justify-between gap-2 text-xs font-medium text-blue-800">
              <span>Editando recibo existente — ajusta los datos y pulsa Guardar cambios.</span>
              <button
                type="button"
                onClick={resetBillForm}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancelar</span>
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label htmlFor="bill-name" className="block text-xs font-medium text-slate-600">
                Concepto del recibo
              </label>
              <input
                id="bill-name"
                type="text"
                maxLength={FIELD_LIMITS.billNameMax}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Seguro Hogar o IBI"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="bill-category" className="block text-xs font-medium text-slate-600">
                Categoría
              </label>
              <select
                id="bill-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {categorySelectOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="bill-amount" className="block text-xs font-medium text-slate-600">
                Importe (€)
              </label>
              <input
                id="bill-amount"
                type="number"
                step="0.01"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="bill-freq" className="block text-xs font-medium text-slate-600">
                Periodicidad
              </label>
              <select
                id="bill-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as BillFrequency)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div className="w-full sm:w-64">
              <label htmlFor="bill-month" className="block text-xs font-medium text-slate-600">
                Mes de cobro previsto
              </label>
              <select
                id="bill-month"
                value={dueMonth}
                onChange={(e) => setDueMonth(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {dueMonthSelectOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {editingBillId && (
                <button
                  type="button"
                  onClick={resetBillForm}
                  disabled={submitting}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
              >
                {editingBillId ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>
                  {submitting
                    ? 'Guardando...'
                    : editingBillId
                      ? 'Guardar cambios'
                      : 'Añadir recibo'}
                </span>
              </button>
            </div>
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
                  <th className="px-4 py-3">Concepto y categoría</th>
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
                  const isEditing = editingBillId === bill.id;
                  return (
                    <tr key={bill.id} className={isEditing ? 'bg-blue-50/60' : 'hover:bg-slate-50'}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{bill.name}</div>
                        <div className="text-xs text-slate-500">{bill.category}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{bill.frequency}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{bill.dueMonth}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                        {formatMoney(bill.amount, config.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                        {formatMoney(monthly, config.currency)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleStartEditBill(bill)}
                          aria-label={`Editar ${bill.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBillRow(bill.id)}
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

        {/* Calendario de cobros anuales */}
        {annualBills.length > 0 && (
          <div className="mt-6 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Calendario mensual de cobros y saldo estimado en cuenta
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Saldo inicial ({formatMoney(monthlySchedule.openingAnnual, config.currency)}) + provisión mensual ({formatMoney(totalMonthlyProvision, config.currency)}/mes) − recibos de cada mes.
                </p>
              </div>
              {monthlySchedule.unscheduled.length > 0 && (
                <p className="text-xs text-slate-500">
                  {monthlySchedule.unscheduled.length}{' '}
                  {monthlySchedule.unscheduled.length === 1 ? 'recibo prorrateado sin mes fijo' : 'recibos prorrateados sin mes fijo'}
                </p>
              )}
            </div>

            {monthlySchedule.minBalance < -0.005 && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                En <span className="font-semibold">{monthlySchedule.minMonth}</span> el saldo bajaría a{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatMoney(monthlySchedule.minBalance, config.currency)}
                </span>
                . Conviene contar con un colchón adicional de al menos{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatMoney(Math.abs(monthlySchedule.minBalance), config.currency)}
                </span>{' '}
                para cubrir los cobros tempranos sin quedar en negativo.
              </div>
            )}

            <div className="mt-3 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {monthlySchedule.byMonth.map(({ month, bills, total, endBalance }) => (
                <div
                  key={month}
                  className={`flex flex-col justify-between rounded-lg border p-3 ${
                    endBalance < -0.005
                      ? 'border-red-200 bg-red-50/40'
                      : total > 0
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-slate-100 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">{month}</span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          total > 0 ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {total > 0 ? `−${formatMoney(total, config.currency)}` : '—'}
                      </span>
                    </div>
                    {bills.length > 0 ? (
                      <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
                        {bills.map((b) => (
                          <li key={b.id} className="flex items-baseline justify-between gap-2 truncate">
                            <span className="truncate">{b.name}</span>
                            <span className="shrink-0 font-mono tabular-nums text-slate-500">
                              {formatMoney(b.amount, config.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-slate-400">Sin cobros asignados</p>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between border-t border-slate-200/80 pt-2 text-[11px]">
                    <span className="text-slate-500">Saldo fin de mes</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        endBalance < -0.005 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatMoney(endBalance, config.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
