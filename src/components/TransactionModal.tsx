import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  getCurrentMonthKey,
  getTodayIsoDate,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  type PaidByOption,
  type PaymentMethod,
  type TicketTransaction,
  type TransactionType,
} from '../types/finance';
import type { TicketInput } from '../services/financeService';

export type QuickTicketPreset = 'supermarket' | 'personal' | 'joint';

interface TransactionModalProps {
  isOpen: boolean;
  editingTransaction: TicketTransaction | null;
  holder1Name: string;
  holder2Name: string;
  selectedMonth: string;
  defaultHolder: 'Titular 1' | 'Titular 2';
  initialPreset?: QuickTicketPreset | null;
  onClose: () => void;
  onSave: (input: TicketInput, editingId?: string) => Promise<void>;
}

const LAST_PREFS_KEY = 'fh_last_ticket_prefs_v1';
const VALID_PAID_BY: PaidByOption[] = [
  'Cuenta Común',
  'Titular 1',
  'Titular 2',
  'Ahorro Común',
  'Fondo Inversión',
  'Cuenta Remunerada',
];

interface TicketPrefs {
  type: TransactionType;
  category: string;
  paidBy: PaidByOption;
  paymentMethod: PaymentMethod;
}

const DEFAULT_PREFS: TicketPrefs = {
  type: 'expense',
  category: 'Super / Ocio familiar',
  paidBy: 'Cuenta Común',
  paymentMethod: 'Tarjeta',
};

function loadLastTicketPrefs(): TicketPrefs {
  try {
    const raw = window.localStorage.getItem(LAST_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<TicketPrefs>;
    const type: TransactionType = parsed.type === 'income' ? 'income' : 'expense';
    const validCats: readonly string[] =
      type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const category =
      typeof parsed.category === 'string' && validCats.includes(parsed.category)
        ? parsed.category
        : validCats[0];
    const paidBy =
      typeof parsed.paidBy === 'string' && VALID_PAID_BY.includes(parsed.paidBy as PaidByOption)
        ? (parsed.paidBy as PaidByOption)
        : DEFAULT_PREFS.paidBy;
    const paymentMethod =
      typeof parsed.paymentMethod === 'string' &&
      PAYMENT_METHODS.includes(parsed.paymentMethod as PaymentMethod)
        ? (parsed.paymentMethod as PaymentMethod)
        : DEFAULT_PREFS.paymentMethod;
    return { type, category, paidBy, paymentMethod };
  } catch {
    return DEFAULT_PREFS;
  }
}

function saveLastTicketPrefs(prefs: TicketPrefs) {
  try {
    window.localStorage.setItem(LAST_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

function resolveDefaultDateForMonth(monthKey: string): string {
  if (!FIELD_LIMITS.monthKeyPattern.test(monthKey) || monthKey === getCurrentMonthKey()) {
    return getTodayIsoDate();
  }
  const [year, month] = monthKey.split('-').map(Number);
  const todayDay = new Date().getDate();
  const maxDayInMonth = new Date(year, month, 0).getDate();
  const clampedDay = String(Math.min(todayDay, maxDayInMonth)).padStart(2, '0');
  return `${monthKey}-${clampedDay}`;
}

export function TransactionModal({
  isOpen,
  editingTransaction,
  holder1Name,
  holder2Name,
  selectedMonth,
  defaultHolder,
  initialPreset = null,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Super / Ocio familiar');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [paidBy, setPaidBy] = useState<PaidByOption>('Cuenta Común');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tarjeta');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  const myHolderName = defaultHolder === 'Titular 2' ? holder2Name : holder1Name;
  const myPersonalCategory =
    defaultHolder === 'Titular 2' ? 'Personal Titular 2' : 'Personal Titular 1';

  const getPresetValues = (preset: QuickTicketPreset): TicketPrefs => {
    switch (preset) {
      case 'supermarket':
        return {
          type: 'expense',
          category: 'Super / Ocio familiar',
          paidBy: 'Cuenta Común',
          paymentMethod: 'Tarjeta',
        };
      case 'personal':
        return {
          type: 'expense',
          category: myPersonalCategory,
          paidBy: defaultHolder,
          paymentMethod: 'Tarjeta',
        };
      case 'joint':
        return {
          type: 'expense',
          category: 'Otros',
          paidBy: 'Cuenta Común',
          paymentMethod: 'Tarjeta',
        };
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(String(editingTransaction.amount));
      setCategory(editingTransaction.category);
      setDescription(editingTransaction.description);
      setDate(editingTransaction.date);
      setPaidBy(editingTransaction.paidBy);
      setPaymentMethod(editingTransaction.paymentMethod);
    } else {
      const prefs = initialPreset ? getPresetValues(initialPreset) : loadLastTicketPrefs();
      setType(prefs.type);
      setAmount('');
      setCategory(prefs.category);
      setDescription('');
      setDate(resolveDefaultDateForMonth(selectedMonth));
      setPaidBy(prefs.paidBy);
      setPaymentMethod(prefs.paymentMethod);
      const timer = window.setTimeout(() => {
        amountInputRef.current?.focus();
      }, 30);
      setError(null);
      return () => window.clearTimeout(timer);
    }
    setError(null);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingTransaction, selectedMonth, initialPreset, defaultHolder]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList: readonly string[] = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleApplyPreset = (preset: QuickTicketPreset) => {
    const prefs = getPresetValues(preset);
    setType(prefs.type);
    setCategory(prefs.category);
    setPaidBy(prefs.paidBy);
    setPaymentMethod(prefs.paymentMethod);
    amountInputRef.current?.focus();
  };

  const handlePaidByChange = (nextPaidBy: PaidByOption) => {
    setPaidBy(nextPaidBy);
    if (
      (nextPaidBy === 'Cuenta Remunerada' ||
        nextPaidBy === 'Ahorro Común' ||
        nextPaidBy === 'Fondo Inversión') &&
      categories.includes('Ahorro / Inversión')
    ) {
      setCategory('Ahorro / Inversión');
    }
  };

  const isSavingsOrInvestmentAccount =
    paidBy === 'Cuenta Remunerada' ||
    paidBy === 'Ahorro Común' ||
    paidBy === 'Fondo Inversión';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsedAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > FIELD_LIMITS.maxAmount) {
      setError('Introduce un importe válido mayor que 0.');
      return;
    }

    if (!description.trim()) {
      setError('Añade una descripción o comercio.');
      return;
    }

    if (!FIELD_LIMITS.datePattern.test(date)) {
      setError('Selecciona una fecha válida.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          type,
          amount: parsedAmount,
          category,
          description: description.trim().slice(0, FIELD_LIMITS.descriptionMax),
          date,
          paidBy,
          paymentMethod,
        },
        editingTransaction?.id
      );
      if (!editingTransaction) {
        saveLastTicketPrefs({ type, category, paidBy, paymentMethod });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const isSupermarketActive =
    type === 'expense' && paidBy === 'Cuenta Común' && category === 'Super / Ocio familiar';
  const isPersonalActive =
    type === 'expense' && paidBy === defaultHolder && category === myPersonalCategory;
  const isJointActive =
    type === 'expense' && paidBy === 'Cuenta Común' && category === 'Otros';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h2 id="tx-modal-title" className="text-lg font-semibold text-slate-900">
            {editingTransaction ? 'Editar ticket o movimiento' : 'Registrar ticket o movimiento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {!editingTransaction && (
            <div>
              <span className="block text-xs font-medium text-slate-600">
                Atajos rápidos (recuerda tu último ajuste si no eliges uno)
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyPreset('supermarket')}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isSupermarketActive
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Supermercado
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('personal')}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isPersonalActive
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Personal {myHolderName}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPreset('joint')}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    isJointActive
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Cuenta conjunta
                </button>
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-slate-600">Tipo</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => handleTypeChange('expense')}
                className={`min-h-[38px] rounded-md px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  type === 'expense'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isSavingsOrInvestmentAccount ? 'Retirada / Gasto' : 'Ticket / Gasto'}
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('income')}
                className={`min-h-[38px] rounded-md px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  type === 'income'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isSavingsOrInvestmentAccount ? 'Abono / Ingreso' : 'Ingreso / Abono'}
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-600">
                Importe
              </label>
              <input
                ref={amountInputRef}
                id="tx-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-slate-600">
                Fecha
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="tx-category" className="block text-xs font-medium text-slate-600">
                Categoría
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-paid-by" className="block text-xs font-medium text-slate-600">
                Cuenta / Titular
              </label>
              <select
                id="tx-paid-by"
                value={paidBy}
                onChange={(e) => handlePaidByChange(e.target.value as PaidByOption)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="Cuenta Común">Cuenta Conjunta</option>
                <option value="Cuenta Remunerada">Cuenta Remunerada ({holder1Name})</option>
                <option value="Ahorro Común">Cuenta Ahorro Común</option>
                <option value="Fondo Inversión">Fondo de Inversión</option>
                <option value="Titular 1">Personal {holder1Name}</option>
                <option value="Titular 2">Personal {holder2Name}</option>
              </select>
            </div>

            <div>
              <label htmlFor="tx-method" className="block text-xs font-medium text-slate-600">
                Método
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tx-description" className="block text-xs font-medium text-slate-600">
              Comercio o descripción
            </label>
            <input
              id="tx-description"
              type="text"
              required
              maxLength={FIELD_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Mercadona compra semanal o recibo agua"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'Guardando...' : editingTransaction ? 'Guardar cambios' : 'Guardar ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
