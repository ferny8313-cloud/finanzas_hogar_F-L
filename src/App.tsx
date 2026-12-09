/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogOut, Plus } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  createAnnualBill,
  createExtraPay,
  createTransaction,
  deleteAnnualBill,
  deleteExtraPay,
  deleteTransaction,
  ensureHouseholdConfig,
  importTransactionsBatch,
  listAnnualBills,
  listExtraPays,
  listTransactions,
  resetHouseholdAmounts,
  saveHouseholdConfig,
  updateTransaction,
  type TicketInput,
} from './services/financeService';
import {
  getCurrentMonthKey,
  type AnnualBill,
  type BillFrequency,
  type CurrencyCode,
  type ExtraPaycheck,
  type HouseholdConfig,
  type TicketTransaction,
} from './types/finance';
import { PanelSevenAccounts } from './components/PanelSevenAccounts';
import { TicketsBudgetTab } from './components/TicketsBudgetTab';
import { ExtraPaysTab } from './components/ExtraPaysTab';
import { AnnualBillsDiningTab, type SchoolUpdatePayload } from './components/AnnualBillsDiningTab';
import { BackupConfigTab } from './components/BackupConfigTab';
import { TransactionModal } from './components/TransactionModal';

type TabId = 'panel' | 'presupuesto' | 'extras' | 'anuales' | 'datos';

const TABS: { id: TabId; label: string }[] = [
  { id: 'panel', label: '1. Cuenta Conjunta y Personales' },
  { id: 'presupuesto', label: '2. Movimientos y Tickets' },
  { id: 'extras', label: '3. Pagas Extras' },
  { id: 'anuales', label: '4. Recibos, Colegio y Niños' },
  { id: 'datos', label: '5. Copias y Configuración' },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [config, setConfig] = useState<HouseholdConfig | null>(null);
  const [transactions, setTransactions] = useState<TicketTransaction[]>([]);
  const [annualBills, setAnnualBills] = useState<AnnualBill[]>([]);
  const [extraPays, setExtraPays] = useState<ExtraPaycheck[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [asyncError, setAsyncError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('panel');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TicketTransaction | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadAll = useCallback(async (uid: string) => {
    setLoading(true);
    setAsyncError(null);
    try {
      const cfg = await ensureHouseholdConfig(uid);
      const [txList, billList, extraList] = await Promise.all([
        listTransactions(uid),
        listAnnualBills(uid),
        listExtraPays(uid),
      ]);
      setConfig(cfg);
      setTransactions(txList);
      setAnnualBills(billList);
      setExtraPays(extraList);
    } catch (err) {
      setAsyncError(err instanceof Error ? err.message : 'Error cargando los datos del hogar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setConfig(null);
      setTransactions([]);
      setAnnualBills([]);
      setExtraPays([]);
      return;
    }
    void loadAll(user.uid);
  }, [authReady, user, loadAll]);

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No se pudo iniciar sesión con Google.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveConfig = async (next: Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>) => {
    if (!user) return;
    await saveHouseholdConfig(user.uid, next);
    setConfig((prev) => (prev ? { ...prev, ...next } : prev));
  };

  const handleResetAmounts = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await resetHouseholdAmounts(user.uid);
      await loadAll(user.uid);
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveTicket = async (input: TicketInput, editingId?: string) => {
    if (!user) return;
    if (editingId) {
      await updateTransaction(user.uid, editingId, input);
    } else {
      await createTransaction(user.uid, input);
    }
    setTransactions(await listTransactions(user.uid));
    setSelectedMonth(input.date.slice(0, 7));
  };

  const handleDeleteTicket = async (txId: string) => {
    if (!user) return;
    await deleteTransaction(user.uid, txId);
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
  };

  const handleCreateBill = async (input: {
    name: string;
    amount: number;
    frequency: BillFrequency;
    dueMonth: string;
    category: string;
  }) => {
    if (!user) return;
    await createAnnualBill(user.uid, input);
    setAnnualBills(await listAnnualBills(user.uid));
  };

  const handleDeleteBill = async (billId: string) => {
    if (!user) return;
    await deleteAnnualBill(user.uid, billId);
    setAnnualBills((prev) => prev.filter((b) => b.id !== billId));
  };

  const handleUpdateSchool = async (payload: SchoolUpdatePayload) => {
    if (!user || !config) return;
    const next = {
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
      diningDaysPerMonth: payload.diningDaysPerMonth,
      diningPricePerDay: payload.diningPricePerDay,
      morningClubDays: payload.morningClubDays,
      morningClubPricePerDay: payload.morningClubPricePerDay,
      extracurricularCount: payload.extracurricularCount,
      extracurricularPrice: payload.extracurricularPrice,
      otherChildrenMonthly: payload.otherChildrenMonthly,
    };
    await saveHouseholdConfig(user.uid, next);
    setConfig((prev) => (prev ? { ...prev, ...next } : prev));
  };

  const handleCreateExtraPay = async (input: Omit<ExtraPaycheck, 'id' | 'ownerId'>) => {
    if (!user) return;
    await createExtraPay(user.uid, input);
    setExtraPays(await listExtraPays(user.uid));
  };

  const handleDeleteExtraPay = async (extraId: string) => {
    if (!user) return;
    await deleteExtraPay(user.uid, extraId);
    setExtraPays((prev) => prev.filter((e) => e.id !== extraId));
  };

  const handleSaveGeneralSettings = async (householdName: string, currency: CurrencyCode) => {
    if (!user || !config) return;
    const next = {
      householdName,
      currency,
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
    };
    await saveHouseholdConfig(user.uid, next);
    setConfig((prev) => (prev ? { ...prev, ...next } : prev));
  };

  const handleImportTickets = async (items: TicketInput[]) => {
    if (!user) return 0;
    const count = await importTransactionsBatch(user.uid, items);
    setTransactions(await listTransactions(user.uid));
    return count;
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <p className="text-sm font-medium text-slate-500">Cargando aplicación...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col justify-between bg-slate-50 p-6">
        <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between py-2">
          <span className="text-lg font-bold tracking-tight text-slate-900">
            Finanzas Hogar — Cuenta Conjunta y Personales
          </span>
          <span className="text-xs font-medium text-slate-500">1 Cuenta Conjunta · 2 Personales</span>
        </header>

        <main className="mx-auto my-auto w-full max-w-4xl py-12">
          <div className="grid gap-8 rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-medium text-slate-500">Gestión en pareja</p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                Una Cuenta Conjunta para los gastos del hogar y cuentas personales independientes con el salario restante
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Calcula cuánto aporta cada uno a la Cuenta Conjunta (hipotecas, préstamos fijos, suministros, supermercado/ocio y niños) y cuánto queda íntegro en la cuenta personal de cada titular.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-5">
              <h2 className="text-base font-semibold text-slate-900">Acceso privado a tu hogar</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Tus datos se sincronizan en Firestore bajo tu cuenta de Google para acceder desde cualquier dispositivo.
              </p>

              {authError && (
                <p role="alert" className="mt-3 text-xs font-medium text-red-700">
                  {authError}
                </p>
              )}

              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
              >
                {signingIn ? 'Conectando...' : 'Iniciar sesión con Google'}
              </button>
            </div>
          </div>
        </main>

        <footer className="mx-auto w-full max-w-[1120px] py-2 text-xs text-slate-500">
          Finanzas Hogar · Cuenta Conjunta y Cuentas Personales
        </footer>
      </div>
    );
  }

  if (asyncError) {
    throw new Error(asyncError);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              Finanzas Hogar — Cuenta Conjunta y Personales
            </h1>
            <p className="text-xs text-slate-300">
              Gastos conjuntos · Recibos anuales · Ahorro e inversión · Paga extra · Cuentas personales
            </p>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              aria-label="Mes activo"
              className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-2.5 font-mono text-xs tabular-nums text-white focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo ticket</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Cerrar sesión"
              title={`Cerrar sesión (${user.email ?? ''})`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Secciones del modelo híbrido" className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1160px] gap-1 overflow-x-auto px-5 py-2">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto max-w-[1160px] px-5 py-6">
        {loading || !config ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
              ))}
            </div>
            <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        ) : (
          <>
            {activeTab === 'panel' && (
              <PanelSevenAccounts
                config={config}
                annualBills={annualBills}
                transactions={transactions}
                selectedMonth={selectedMonth}
                seeding={seeding}
                onSaveConfig={handleSaveConfig}
                onResetAmounts={handleResetAmounts}
                onOpenSchoolTab={() => setActiveTab('anuales')}
              />
            )}

            {activeTab === 'presupuesto' && (
              <TicketsBudgetTab
                config={config}
                annualBills={annualBills}
                transactions={transactions}
                selectedMonth={selectedMonth}
                onNewTicket={() => {
                  setEditingTx(null);
                  setModalOpen(true);
                }}
                onEditTicket={(tx) => {
                  setEditingTx(tx);
                  setModalOpen(true);
                }}
                onDeleteTicket={handleDeleteTicket}
              />
            )}

            {activeTab === 'extras' && (
              <ExtraPaysTab
                config={config}
                extraPays={extraPays}
                onCreateExtraPay={handleCreateExtraPay}
                onDeleteExtraPay={handleDeleteExtraPay}
              />
            )}

            {activeTab === 'anuales' && (
              <AnnualBillsDiningTab
                config={config}
                annualBills={annualBills}
                onCreateBill={handleCreateBill}
                onDeleteBill={handleDeleteBill}
                onUpdateSchool={handleUpdateSchool}
              />
            )}

            {activeTab === 'datos' && (
              <BackupConfigTab
                config={config}
                transactions={transactions}
                annualBills={annualBills}
                extraPays={extraPays}
                onSaveSettings={handleSaveGeneralSettings}
                onImportTickets={handleImportTickets}
              />
            )}
          </>
        )}
      </main>

      {config && (
        <TransactionModal
          isOpen={modalOpen}
          editingTransaction={editingTx}
          holder1Name={config.holder1Name}
          holder2Name={config.holder2Name}
          onClose={() => {
            setModalOpen(false);
            setEditingTx(null);
          }}
          onSave={handleSaveTicket}
        />
      )}
    </div>
  );
}
