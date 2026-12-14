/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertTriangle, ChevronLeft, ChevronRight, LogOut, Plus } from 'lucide-react';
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
  listMonthlySnapshots,
  listTransactions,
  resetHouseholdAmounts,
  resolveHouseholdContext,
  saveHouseholdConfig,
  saveMonthlySnapshot,
  saveOpeningBalances,
  updateAnnualBill,
  updateSharedPartnerEmail,
  updateTransaction,
  type TicketInput,
} from './services/financeService';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  resolveEffectiveMonthConfig,
  shiftMonthKey,
  type AccountOpeningBalances,
  type AnnualBill,
  type BillFrequency,
  type CurrencyCode,
  type ExtraPaycheck,
  type HouseholdConfig,
  type MonthlySnapshot,
  type TicketTransaction,
} from './types/finance';
import { PanelSevenAccounts } from './components/PanelSevenAccounts';
import { TicketsBudgetTab } from './components/TicketsBudgetTab';
import { ExtraPaysTab } from './components/ExtraPaysTab';
import { AnnualBillsDiningTab, type SchoolUpdatePayload } from './components/AnnualBillsDiningTab';
import { BackupConfigTab } from './components/BackupConfigTab';
import { ReportsBudgetTab } from './components/ReportsBudgetTab';
import { TransactionModal, type QuickTicketPreset } from './components/TransactionModal';

type TabId = 'panel' | 'presupuesto' | 'extras' | 'anuales' | 'datos' | 'informes';
type PendingDraft = Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>;
type PendingNavAction = { type: 'tab'; tab: TabId } | { type: 'month'; month: string };

const TABS: { id: TabId; label: string }[] = [
  { id: 'panel', label: '1. Cuenta Conjunta y Personales' },
  { id: 'presupuesto', label: '2. Movimientos y Tickets' },
  { id: 'extras', label: '3. Pagas Extras' },
  { id: 'anuales', label: '4. Recibos, Colegio y Niños' },
  { id: 'datos', label: '5. Copias y Configuración' },
  { id: 'informes', label: '6. Presupuesto e Informes' },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [householdUid, setHouseholdUid] = useState<string | null>(null);
  const [isSharedPartner, setIsSharedPartner] = useState(false);
  const [config, setConfig] = useState<HouseholdConfig | null>(null);
  const [monthlySnapshots, setMonthlySnapshots] = useState<MonthlySnapshot[]>([]);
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
  const [quickPreset, setQuickPreset] = useState<QuickTicketPreset | null>(null);
  const [pendingPanelDraft, setPendingPanelDraft] = useState<PendingDraft | null>(null);
  const [pendingNavAction, setPendingNavAction] = useState<PendingNavAction | null>(null);
  const [savingPendingNav, setSavingPendingNav] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadAll = useCallback(async (authUser: User) => {
    setLoading(true);
    setAsyncError(null);
    try {
      const ctx = await resolveHouseholdContext(authUser.uid, authUser.email);
      let targetUid = ctx.householdUid;
      let shared = ctx.isSharedPartner;
      let cfg: HouseholdConfig;

      try {
        cfg = await ensureHouseholdConfig(targetUid);
      } catch (err) {
        if (shared && targetUid !== authUser.uid) {
          targetUid = authUser.uid;
          shared = false;
          cfg = await ensureHouseholdConfig(targetUid);
        } else {
          throw err;
        }
      }

      const [txList, billList, extraList, snapshotList] = await Promise.all([
        listTransactions(targetUid),
        listAnnualBills(targetUid),
        listExtraPays(targetUid),
        listMonthlySnapshots(targetUid),
      ]);
      setHouseholdUid(targetUid);
      setIsSharedPartner(shared);
      setConfig(cfg);
      setMonthlySnapshots(snapshotList);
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
      setHouseholdUid(null);
      setIsSharedPartner(false);
      setConfig(null);
      setMonthlySnapshots([]);
      setTransactions([]);
      setAnnualBills([]);
      setExtraPays([]);
      setPendingPanelDraft(null);
      setPendingNavAction(null);
      return;
    }
    void loadAll(user);
  }, [authReady, user, loadAll]);

  const effectiveMonth = useMemo(() => {
    if (!config) return null;
    return resolveEffectiveMonthConfig(config, monthlySnapshots, selectedMonth);
  }, [config, monthlySnapshots, selectedMonth]);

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

  const upsertSnapshotState = (saved: MonthlySnapshot) => {
    setMonthlySnapshots((prev) => {
      const filtered = prev.filter((s) => s.monthKey !== saved.monthKey);
      return [...filtered, saved].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    });
  };

  const shouldUpdateBaseConfig = (monthKey: string) => {
    if (!config) return false;
    const baseIsBlank =
      config.holder1Income === 0 &&
      config.holder2Income === 0 &&
      config.mortgageMonthly === 0 &&
      config.loansMonthly === 0 &&
      config.utilitiesMonthly === 0;
    const isEarliestOrOnly = monthlySnapshots.every((s) => s.monthKey >= monthKey);
    return baseIsBlank || (isEarliestOrOnly && monthKey <= getCurrentMonthKey());
  };

  const handleSaveConfig = async (next: PendingDraft) => {
    if (!user || !householdUid) return;
    const alsoBase = shouldUpdateBaseConfig(selectedMonth);
    const saved = await saveMonthlySnapshot(householdUid, selectedMonth, next, alsoBase);
    upsertSnapshotState(saved);
    setPendingPanelDraft(null);
    if (alsoBase) {
      setConfig((prev) => (prev ? { ...prev, ...next } : prev));
    }
  };

  const executePendingNavAction = (action: PendingNavAction) => {
    if (action.type === 'tab') {
      setActiveTab(action.tab);
    } else {
      setSelectedMonth(action.month);
    }
  };

  const requestTabChange = (nextTab: TabId) => {
    if (nextTab === activeTab) return;
    if (activeTab === 'panel' && pendingPanelDraft) {
      setPendingNavAction({ type: 'tab', tab: nextTab });
      return;
    }
    setActiveTab(nextTab);
  };

  const requestMonthChange = (nextMonth: string) => {
    if (!nextMonth || nextMonth === selectedMonth) return;
    if (activeTab === 'panel' && pendingPanelDraft) {
      setPendingNavAction({ type: 'month', month: nextMonth });
      return;
    }
    setSelectedMonth(nextMonth);
  };

  const handleConfirmSaveAndNavigate = async () => {
    if (!pendingNavAction || !pendingPanelDraft) return;
    setSavingPendingNav(true);
    try {
      await handleSaveConfig(pendingPanelDraft);
      const action = pendingNavAction;
      setPendingNavAction(null);
      executePendingNavAction(action);
    } finally {
      setSavingPendingNav(false);
    }
  };

  const handleConfirmDiscardAndNavigate = () => {
    if (!pendingNavAction) return;
    setPendingPanelDraft(null);
    const action = pendingNavAction;
    setPendingNavAction(null);
    executePendingNavAction(action);
  };

  const handleResetAmounts = async () => {
    if (!user || !householdUid || !config || !effectiveMonth) return;
    setSeeding(true);
    try {
      const zeroConfig: PendingDraft = {
        ...effectiveMonth.config,
        holder1Income: 0,
        holder1ExtraReserve: 0,
        holder1PersonalBudget: 0,
        holder2Income: 0,
        holder2ExtraReserve: 0,
        holder2PersonalBudget: 0,
        mortgageMonthly: 0,
        loansMonthly: 0,
        utilitiesMonthly: 0,
        fixedBillsMonthly: 0,
        weeklyGroceriesBudget: 0,
        investmentMonthly: 0,
        commonSavingsMonthly: 0,
        diningDaysPerMonth: 0,
        diningPricePerDay: 0,
        morningClubDays: 0,
        morningClubPricePerDay: 0,
        extracurricularCount: 0,
        extracurricularPrice: 0,
        otherChildrenMonthly: 0,
        fixedItems: [],
      };
      const alsoBase = monthlySnapshots.length <= 1 || shouldUpdateBaseConfig(selectedMonth);
      const saved = await saveMonthlySnapshot(householdUid, selectedMonth, zeroConfig, false);
      if (alsoBase) {
        await resetHouseholdAmounts(householdUid, config.sharedWithEmail);
      }
      setPendingPanelDraft(null);
      upsertSnapshotState(saved);
      await loadAll(user);
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveTicket = async (input: TicketInput, editingId?: string) => {
    if (!user || !householdUid) return;
    if (editingId) {
      await updateTransaction(householdUid, editingId, input);
    } else {
      await createTransaction(householdUid, input);
    }
    setTransactions(await listTransactions(householdUid));
    setSelectedMonth(input.date.slice(0, 7));
  };

  const handleDeleteTicket = async (txId: string) => {
    if (!user || !householdUid) return;
    await deleteTransaction(householdUid, txId);
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
  };

  const handleCreateBill = async (input: {
    name: string;
    amount: number;
    frequency: BillFrequency;
    dueMonth: string;
    category: string;
  }) => {
    if (!user || !householdUid) return;
    await createAnnualBill(householdUid, input);
    setAnnualBills(await listAnnualBills(householdUid));
  };

  const handleUpdateBill = async (
    billId: string,
    input: {
      name: string;
      amount: number;
      frequency: BillFrequency;
      dueMonth: string;
      category: string;
    }
  ) => {
    if (!user || !householdUid) return;
    await updateAnnualBill(householdUid, billId, input);
    setAnnualBills(await listAnnualBills(householdUid));
  };

  const handleDeleteBill = async (billId: string) => {
    if (!user || !householdUid) return;
    await deleteAnnualBill(householdUid, billId);
    setAnnualBills((prev) => prev.filter((b) => b.id !== billId));
  };

  const handleUpdateSchool = async (payload: SchoolUpdatePayload) => {
    if (!user || !householdUid || !effectiveMonth) return;
    const active = effectiveMonth.config;
    const next = {
      householdName: active.householdName,
      currency: active.currency,
      holder1Name: active.holder1Name,
      holder1Income: active.holder1Income,
      holder1PayPeriods: active.holder1PayPeriods,
      holder1ExtraReserve: active.holder1ExtraReserve,
      holder1PersonalBudget: active.holder1PersonalBudget,
      holder2Name: active.holder2Name,
      holder2Income: active.holder2Income,
      holder2PayPeriods: active.holder2PayPeriods,
      holder2ExtraReserve: active.holder2ExtraReserve,
      holder2PersonalBudget: active.holder2PersonalBudget,
      commonPctTarget: active.commonPctTarget,
      splitMode: active.splitMode,
      mortgageMonthly: active.mortgageMonthly,
      loansMonthly: active.loansMonthly,
      utilitiesMonthly: active.utilitiesMonthly,
      fixedBillsMonthly: active.fixedBillsMonthly,
      weeklyGroceriesBudget: active.weeklyGroceriesBudget,
      investmentMonthly: active.investmentMonthly,
      commonSavingsMonthly: active.commonSavingsMonthly,
      diningDaysPerMonth: payload.diningDaysPerMonth,
      diningPricePerDay: payload.diningPricePerDay,
      morningClubDays: payload.morningClubDays,
      morningClubPricePerDay: payload.morningClubPricePerDay,
      extracurricularCount: payload.extracurricularCount,
      extracurricularPrice: payload.extracurricularPrice,
      otherChildrenMonthly: payload.otherChildrenMonthly,
      fixedItems: active.fixedItems,
      sharedWithEmail: active.sharedWithEmail,
    };
    const alsoBase = shouldUpdateBaseConfig(selectedMonth);
    const saved = await saveMonthlySnapshot(householdUid, selectedMonth, next, alsoBase);
    upsertSnapshotState(saved);
    if (alsoBase) {
      setConfig((prev) => (prev ? { ...prev, ...next } : prev));
    }
  };

  const handleCreateExtraPay = async (input: Omit<ExtraPaycheck, 'id' | 'ownerId'>) => {
    if (!user || !householdUid) return;
    await createExtraPay(householdUid, input);
    setExtraPays(await listExtraPays(householdUid));
  };

  const handleDeleteExtraPay = async (extraId: string) => {
    if (!user || !householdUid) return;
    await deleteExtraPay(householdUid, extraId);
    setExtraPays((prev) => prev.filter((e) => e.id !== extraId));
  };

  const handleSaveGeneralSettings = async (householdName: string, currency: CurrencyCode) => {
    if (!user || !householdUid || !config) return;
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
      fixedItems: config.fixedItems,
      openingBalances: config.openingBalances,
      sharedWithEmail: config.sharedWithEmail,
    };
    await saveHouseholdConfig(householdUid, next);
    if (!isSharedPartner && config.sharedWithEmail) {
      await updateSharedPartnerEmail(user.uid, householdName, config.sharedWithEmail, user.email);
    }
    setConfig((prev) => (prev ? { ...prev, ...next } : prev));
  };

  const handleSaveOpeningBalances = async (balances: AccountOpeningBalances) => {
    if (!user || !householdUid) return;
    const saved = await saveOpeningBalances(householdUid, balances);
    setConfig((prev) => (prev ? { ...prev, openingBalances: saved } : prev));
  };

  const handleSaveSharedEmail = async (partnerEmail: string) => {
    if (!user || !config || isSharedPartner) return;
    const cleanEmail = await updateSharedPartnerEmail(
      user.uid,
      config.householdName,
      partnerEmail,
      user.email
    );
    setConfig((prev) => (prev ? { ...prev, sharedWithEmail: cleanEmail } : prev));
  };

  const handleImportTickets = async (items: TicketInput[]) => {
    if (!user || !householdUid) return 0;
    const count = await importTransactionsBatch(householdUid, items);
    setTransactions(await listTransactions(householdUid));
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
              {isSharedPartner
                ? 'Hogar compartido en tiempo real · Gastos conjuntos · Recibos anuales · Cuentas personales'
                : 'Gastos conjuntos · Recibos anuales · Ahorro e inversión · Paga extra · Cuentas personales'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-800">
              <button
                type="button"
                onClick={() => requestMonthChange(shiftMonthKey(selectedMonth, -1))}
                aria-label="Mes anterior"
                title="Mes anterior"
                className="flex h-9 w-8 items-center justify-center text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => e.target.value && requestMonthChange(e.target.value)}
                aria-label="Mes activo"
                className="h-9 bg-transparent px-1.5 font-mono text-xs tabular-nums text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => requestMonthChange(shiftMonthKey(selectedMonth, 1))}
                aria-label="Mes siguiente"
                title="Mes siguiente"
                className="flex h-9 w-8 items-center justify-center text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setQuickPreset(null);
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
                onClick={() => requestTabChange(tab.id)}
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
        {loading || !effectiveMonth ? (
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
                config={effectiveMonth.config}
                annualBills={annualBills}
                transactions={transactions}
                selectedMonth={selectedMonth}
                sourceMonthKey={effectiveMonth.sourceMonthKey}
                isExactSnapshot={effectiveMonth.isExactSnapshot}
                seeding={seeding}
                onSaveConfig={handleSaveConfig}
                onResetAmounts={handleResetAmounts}
                onOpenSchoolTab={() => requestTabChange('anuales')}
                onPendingDraftChange={setPendingPanelDraft}
              />
            )}

            {activeTab === 'presupuesto' && (
              <TicketsBudgetTab
                config={effectiveMonth.config}
                annualBills={annualBills}
                transactions={transactions}
                selectedMonth={selectedMonth}
                isSharedPartner={isSharedPartner}
                onNewTicket={(preset) => {
                  setEditingTx(null);
                  setQuickPreset(preset ?? null);
                  setModalOpen(true);
                }}
                onEditTicket={(tx) => {
                  setQuickPreset(null);
                  setEditingTx(tx);
                  setModalOpen(true);
                }}
                onDeleteTicket={handleDeleteTicket}
              />
            )}

            {activeTab === 'extras' && (
              <ExtraPaysTab
                config={effectiveMonth.config}
                extraPays={extraPays}
                onCreateExtraPay={handleCreateExtraPay}
                onDeleteExtraPay={handleDeleteExtraPay}
              />
            )}

            {activeTab === 'anuales' && (
              <AnnualBillsDiningTab
                config={effectiveMonth.config}
                annualBills={annualBills}
                onCreateBill={handleCreateBill}
                onUpdateBill={handleUpdateBill}
                onDeleteBill={handleDeleteBill}
                onUpdateSchool={handleUpdateSchool}
              />
            )}

            {activeTab === 'datos' && (
              <BackupConfigTab
                config={effectiveMonth.config}
                transactions={transactions}
                annualBills={annualBills}
                extraPays={extraPays}
                isSharedPartner={isSharedPartner}
                onSaveSettings={handleSaveGeneralSettings}
                onSaveSharedEmail={handleSaveSharedEmail}
                onImportTickets={handleImportTickets}
              />
            )}

            {activeTab === 'informes' && config && (
              <ReportsBudgetTab
                baseConfig={config}
                monthlySnapshots={monthlySnapshots}
                annualBills={annualBills}
                transactions={transactions}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
                onGoToTickets={() => setActiveTab('presupuesto')}
                onSaveOpeningBalances={handleSaveOpeningBalances}
              />
            )}
          </>
        )}
      </main>

      {effectiveMonth && (
        <TransactionModal
          isOpen={modalOpen}
          editingTransaction={editingTx}
          holder1Name={effectiveMonth.config.holder1Name}
          holder2Name={effectiveMonth.config.holder2Name}
          selectedMonth={selectedMonth}
          defaultHolder={isSharedPartner ? 'Titular 2' : 'Titular 1'}
          initialPreset={quickPreset}
          onClose={() => {
            setModalOpen(false);
            setEditingTx(null);
            setQuickPreset(null);
          }}
          onSave={handleSaveTicket}
        />
      )}

      {pendingNavAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 id="unsaved-dialog-title" className="text-base font-semibold text-slate-900">
                  Cambios sin guardar en {formatMonthLabel(selectedMonth)}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Has modificado los importes de este mes y todavía no se han guardado en la base de datos. ¿Qué quieres hacer antes de salir?
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingPendingNav}
                onClick={() => setPendingNavAction(null)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                Seguir editando
              </button>
              <button
                type="button"
                disabled={savingPendingNav}
                onClick={handleConfirmDiscardAndNavigate}
                className="h-9 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60"
              >
                Descartar cambios
              </button>
              <button
                type="button"
                disabled={savingPendingNav}
                onClick={() => void handleConfirmSaveAndNavigate()}
                className="h-9 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                {savingPendingNav ? 'Guardando...' : 'Guardar y continuar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
