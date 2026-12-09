import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  getTodayIsoDate,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  type PaidByOption,
  type PaymentMethod,
  type TicketTransaction,
  type TransactionType,
} from '../types/finance';
import type { TicketInput } from '../services/financeService';

interface TransactionModalProps {
  isOpen: boolean;
  editingTransaction: TicketTransaction | null;
  holder1Name: string;
  holder2Name: string;
  onClose: () => void;
  onSave: (input: TicketInput, editingId?: string) => Promise<void>;
}

export function TransactionModal({
  isOpen,
  editingTransaction,
  holder1Name,
  holder2Name,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [paidBy, setPaidBy] = useState<PaidByOption>('Cuenta Común');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tarjeta');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setType('expense');
      setAmount('');
      setCategory(EXPENSE_CATEGORIES[0]);
      setDescription('');
      setDate(getTodayIsoDate());
      setPaidBy('Cuenta Común');
      setPaymentMethod('Tarjeta');
    }
    setError(null);
  }, [isOpen, editingTransaction]);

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
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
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
                Ticket / Gasto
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
                Ingreso / Abono
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-600">
                Importe
              </label>
              <input
                id="tx-amount"
                type="number"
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
                onChange={(e) => setPaidBy(e.target.value as PaidByOption)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="Cuenta Común">Cuenta Conjunta</option>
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
