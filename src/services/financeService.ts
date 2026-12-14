import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_OPENING_BALANCES,
  FIELD_LIMITS,
  getCurrentMonthKey,
  type AccountOpeningBalances,
  type AnnualBill,
  type BillFrequency,
  type CurrencyCode,
  type ExtraPaycheck,
  type FixedExpenseGroup,
  type FixedExpenseItem,
  type HolderOption,
  type HouseholdConfig,
  type MonthlySnapshot,
  type PaidByOption,
  type PaymentMethod,
  type PayPeriods,
  type SplitMode,
  type TicketTransaction,
  type TransactionType,
} from '../types/finance';

function parseFixedItems(raw: unknown): FixedExpenseItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .slice(0, 30)
    .map((entry, idx) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const group: FixedExpenseGroup = obj.group === 'loans' ? 'loans' : 'utilities';
      const name = String(obj.name ?? '').trim().slice(0, 60);
      const amount = Math.max(0, Math.min(1000000, Math.round((Number(obj.amount) || 0) * 100) / 100));
      const id = String(obj.id ?? `item-${idx}`).trim().slice(0, 64) || `item-${idx}`;
      if (!name) return null;
      return { id, name, amount, group };
    })
    .filter((item): item is FixedExpenseItem => item !== null);
}

function sanitizeFixedItemsForSave(items?: FixedExpenseItem[]): FixedExpenseItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .slice(0, 30)
    .map((item, idx) => {
      const name = item.name.trim().slice(0, 60);
      if (!name) return null;
      const id = item.id.trim().slice(0, 64) || `fx-${idx}`;
      const amount = Math.max(0, Math.min(1000000, Math.round((Number(item.amount) || 0) * 100) / 100));
      const group: FixedExpenseGroup = item.group === 'loans' ? 'loans' : 'utilities';
      return { id, name, amount, group };
    })
    .filter((item): item is FixedExpenseItem => item !== null);
}

function sanitizeOpeningBalances(raw: unknown): AccountOpeningBalances {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const clampBal = (v: unknown) =>
    Math.max(0, Math.min(10000000, Math.round((Number(v) || 0) * 100) / 100));
  return {
    jointExpenses: clampBal(obj.jointExpenses),
    annualBills: clampBal(obj.annualBills),
    commonSavings: clampBal(obj.commonSavings),
    investment: clampBal(obj.investment),
    remunerated: clampBal(obj.remunerated),
    personal1: clampBal(obj.personal1),
    personal2: clampBal(obj.personal2),
  };
}

function parseOpeningBalances(raw: unknown): AccountOpeningBalances | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return sanitizeOpeningBalances(raw);
}

export const BLANK_DEFAULT_CONFIG: Omit<HouseholdConfig, 'ownerId' | 'seededDemo'> = {
  householdName: 'Mi Hogar',
  currency: 'EUR',
  holder1Name: 'Titular 1',
  holder1Income: 0,
  holder1PayPeriods: 12,
  holder1ExtraReserve: 0,
  holder1PersonalBudget: 0,
  holder2Name: 'Titular 2',
  holder2Income: 0,
  holder2PayPeriods: 14,
  holder2ExtraReserve: 0,
  holder2PersonalBudget: 0,
  commonPctTarget: 75,
  splitMode: 'proportional',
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
  sharedWithEmail: '',
};

export interface HouseholdAccessContext {
  householdUid: string;
  isSharedPartner: boolean;
  sharedHouseholdName?: string;
}

export async function resolveHouseholdContext(
  uid: string,
  userEmail: string | null | undefined
): Promise<HouseholdAccessContext> {
  const cleanEmail = (userEmail ?? '').trim().toLowerCase();
  if (!cleanEmail) {
    return { householdUid: uid, isSharedPartner: false };
  }

  try {
    const q = query(
      collection(db, 'householdInvites'),
      where('partnerEmail', '==', cleanEmail),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const data = snap.docs[0].data();
      const ownerId = String(data.ownerId ?? '').trim();
      if (ownerId && ownerId !== uid) {
        return {
          householdUid: ownerId,
          isSharedPartner: true,
          sharedHouseholdName: String(data.householdName ?? 'Hogar compartido'),
        };
      }
    }
  } catch (err) {
    console.warn('No se pudo consultar householdInvites:', err);
  }

  return { householdUid: uid, isSharedPartner: false };
}

export async function ensureHouseholdConfig(uid: string): Promise<HouseholdConfig> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data();
      const mortgageMonthly = Number(d.mortgageMonthly ?? 0);
      const loansMonthly = Number(d.loansMonthly ?? 0);
      const utilitiesMonthly = Number(d.utilitiesMonthly ?? 0);
      const splitMode: SplitMode = d.splitMode === 'equal' ? 'equal' : 'proportional';
      const holder1PayPeriods: PayPeriods = d.holder1PayPeriods === 14 ? 14 : 12;
      const holder2PayPeriods: PayPeriods = d.holder2PayPeriods === 12 ? 12 : 14;
      return {
        ownerId: String(d.ownerId ?? uid),
        householdName: String(d.householdName ?? BLANK_DEFAULT_CONFIG.householdName),
        currency: (d.currency as CurrencyCode) ?? 'EUR',
        holder1Name: String(d.holder1Name ?? BLANK_DEFAULT_CONFIG.holder1Name),
        holder1Income: Number(d.holder1Income ?? 0),
        holder1PayPeriods,
        holder1ExtraReserve: Number(d.holder1ExtraReserve ?? 0),
        holder1PersonalBudget: Number(d.holder1PersonalBudget ?? 0),
        holder2Name: String(d.holder2Name ?? BLANK_DEFAULT_CONFIG.holder2Name),
        holder2Income: Number(d.holder2Income ?? 0),
        holder2PayPeriods,
        holder2ExtraReserve: Number(d.holder2ExtraReserve ?? 0),
        holder2PersonalBudget: Number(d.holder2PersonalBudget ?? 0),
        commonPctTarget: Number(d.commonPctTarget ?? BLANK_DEFAULT_CONFIG.commonPctTarget),
        splitMode,
        mortgageMonthly,
        loansMonthly,
        utilitiesMonthly,
        fixedBillsMonthly: Number(
          d.fixedBillsMonthly ?? mortgageMonthly + loansMonthly + utilitiesMonthly
        ),
        weeklyGroceriesBudget: Number(d.weeklyGroceriesBudget ?? 0),
        investmentMonthly: Number(d.investmentMonthly ?? 0),
        commonSavingsMonthly: Number(d.commonSavingsMonthly ?? 0),
        diningDaysPerMonth: Number(d.diningDaysPerMonth ?? 0),
        diningPricePerDay: Number(d.diningPricePerDay ?? 0),
        morningClubDays: Number(d.morningClubDays ?? 0),
        morningClubPricePerDay: Number(d.morningClubPricePerDay ?? 0),
        extracurricularCount: Number(d.extracurricularCount ?? 0),
        extracurricularPrice: Number(d.extracurricularPrice ?? 0),
        otherChildrenMonthly: Number(d.otherChildrenMonthly ?? 0),
        fixedItems: parseFixedItems(d.fixedItems),
        openingBalances: parseOpeningBalances(d.openingBalances),
        sharedWithEmail: String(d.sharedWithEmail ?? '').trim().toLowerCase(),
        seededDemo: Boolean(d.seededDemo),
      };
    }

    await setDoc(userRef, {
      ownerId: uid,
      ...BLANK_DEFAULT_CONFIG,
      seededDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { ownerId: uid, ...BLANK_DEFAULT_CONFIG, seededDemo: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveHouseholdConfig(
  uid: string,
  config: Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>
): Promise<void> {
  const path = `users/${uid}`;
  const clamp = (val: number, max: number) =>
    Math.max(0, Math.min(max, Math.round((Number(val) || 0) * 100) / 100));

  const mortgageMonthly = clamp(config.mortgageMonthly, 1000000);
  const fixedItems = sanitizeFixedItemsForSave(config.fixedItems);
  const hasExplicitFixedItems = Array.isArray(config.fixedItems);
  const loansMonthly = hasExplicitFixedItems
    ? Math.round(
        fixedItems.filter((i) => i.group === 'loans').reduce((s, i) => s + i.amount, 0) * 100
      ) / 100
    : clamp(config.loansMonthly, 1000000);
  const utilitiesMonthly = hasExplicitFixedItems
    ? Math.round(
        fixedItems.filter((i) => i.group === 'utilities').reduce((s, i) => s + i.amount, 0) * 100
      ) / 100
    : clamp(config.utilitiesMonthly, 1000000);
  const fixedBillsMonthly =
    Math.round((mortgageMonthly + loansMonthly + utilitiesMonthly) * 100) / 100;

  try {
    await updateDoc(doc(db, 'users', uid), {
      householdName: config.householdName.trim().slice(0, FIELD_LIMITS.householdNameMax) || 'Mi Hogar',
      currency: config.currency,
      holder1Name: config.holder1Name.trim().slice(0, FIELD_LIMITS.holderNameMax) || 'Titular 1',
      holder1Income: clamp(config.holder1Income, FIELD_LIMITS.maxAmount),
      holder1PayPeriods: config.holder1PayPeriods === 14 ? 14 : 12,
      holder1ExtraReserve: clamp(config.holder1ExtraReserve, 1000000),
      holder1PersonalBudget: clamp(config.holder1PersonalBudget, 1000000),
      holder2Name: config.holder2Name.trim().slice(0, FIELD_LIMITS.holderNameMax) || 'Titular 2',
      holder2Income: clamp(config.holder2Income, FIELD_LIMITS.maxAmount),
      holder2PayPeriods: config.holder2PayPeriods === 12 ? 12 : 14,
      holder2ExtraReserve: clamp(config.holder2ExtraReserve, 1000000),
      holder2PersonalBudget: clamp(config.holder2PersonalBudget, 1000000),
      commonPctTarget: clamp(config.commonPctTarget, 100),
      splitMode: config.splitMode === 'equal' ? 'equal' : 'proportional',
      mortgageMonthly,
      loansMonthly,
      utilitiesMonthly,
      fixedBillsMonthly,
      weeklyGroceriesBudget: clamp(config.weeklyGroceriesBudget, 100000),
      investmentMonthly: clamp(config.investmentMonthly, 1000000),
      commonSavingsMonthly: clamp(config.commonSavingsMonthly, 1000000),
      diningDaysPerMonth: clamp(config.diningDaysPerMonth, 62),
      diningPricePerDay: clamp(config.diningPricePerDay, 1000),
      morningClubDays: clamp(config.morningClubDays, 62),
      morningClubPricePerDay: clamp(config.morningClubPricePerDay, 1000),
      extracurricularCount: Math.round(clamp(config.extracurricularCount, 30)),
      extracurricularPrice: clamp(config.extracurricularPrice, 10000),
      otherChildrenMonthly: clamp(config.otherChildrenMonthly, 1000000),
      ...(hasExplicitFixedItems ? { fixedItems } : {}),
      ...(config.openingBalances
        ? { openingBalances: sanitizeOpeningBalances(config.openingBalances) }
        : {}),
      sharedWithEmail: (config.sharedWithEmail ?? '').trim().toLowerCase().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveOpeningBalances(
  uid: string,
  balances: AccountOpeningBalances
): Promise<AccountOpeningBalances> {
  const clean = sanitizeOpeningBalances(balances ?? DEFAULT_OPENING_BALANCES);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      openingBalances: clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSharedPartnerEmail(
  ownerUid: string,
  householdName: string,
  partnerEmail: string,
  ownerEmail?: string | null
): Promise<string> {
  const cleanEmail = partnerEmail.trim().toLowerCase().slice(0, 120);
  const cleanOwner = (ownerEmail ?? '').trim().toLowerCase();

  if (cleanEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Introduce un correo electrónico válido (por ejemplo, pareja@gmail.com).');
    }
    if (cleanOwner && cleanEmail === cleanOwner) {
      throw new Error('Debes introducir el correo de tu pareja, distinto al tuyo.');
    }
  }

  const userRef = doc(db, 'users', ownerUid);
  const inviteRef = doc(db, 'householdInvites', ownerUid);
  const cleanHouseholdName =
    householdName.trim().slice(0, FIELD_LIMITS.householdNameMax) || 'Mi Hogar';

  try {
    const inviteSnap = await getDoc(inviteRef);
    const batch = writeBatch(db);

    batch.update(userRef, {
      sharedWithEmail: cleanEmail,
      updatedAt: serverTimestamp(),
    });

    if (cleanEmail) {
      if (inviteSnap.exists()) {
        batch.update(inviteRef, {
          partnerEmail: cleanEmail,
          householdName: cleanHouseholdName,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(inviteRef, {
          ownerId: ownerUid,
          partnerEmail: cleanEmail,
          householdName: cleanHouseholdName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (inviteSnap.exists()) {
      batch.delete(inviteRef);
    }

    await batch.commit();
    return cleanEmail;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerUid}`);
  }
}

// --- Monthly Snapshots (salarios y gastos fijos por mes heredables a meses futuros) ---

export async function listMonthlySnapshots(uid: string): Promise<MonthlySnapshot[]> {
  const path = `users/${uid}/monthlySnapshots`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const mortgageMonthly = Number(data.mortgageMonthly ?? 0);
        const loansMonthly = Number(data.loansMonthly ?? 0);
        const utilitiesMonthly = Number(data.utilitiesMonthly ?? 0);
        return {
          monthKey: String(data.monthKey ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          holder1Name: String(data.holder1Name ?? BLANK_DEFAULT_CONFIG.holder1Name),
          holder1Income: Number(data.holder1Income ?? 0),
          holder1PayPeriods: (data.holder1PayPeriods === 14 ? 14 : 12) as PayPeriods,
          holder1ExtraReserve: Number(data.holder1ExtraReserve ?? 0),
          holder1PersonalBudget: Number(data.holder1PersonalBudget ?? 0),
          holder2Name: String(data.holder2Name ?? BLANK_DEFAULT_CONFIG.holder2Name),
          holder2Income: Number(data.holder2Income ?? 0),
          holder2PayPeriods: (data.holder2PayPeriods === 12 ? 12 : 14) as PayPeriods,
          holder2ExtraReserve: Number(data.holder2ExtraReserve ?? 0),
          holder2PersonalBudget: Number(data.holder2PersonalBudget ?? 0),
          commonPctTarget: Number(data.commonPctTarget ?? BLANK_DEFAULT_CONFIG.commonPctTarget),
          splitMode: (data.splitMode === 'equal' ? 'equal' : 'proportional') as SplitMode,
          mortgageMonthly,
          loansMonthly,
          utilitiesMonthly,
          fixedBillsMonthly: Number(
            data.fixedBillsMonthly ?? mortgageMonthly + loansMonthly + utilitiesMonthly
          ),
          weeklyGroceriesBudget: Number(data.weeklyGroceriesBudget ?? 0),
          investmentMonthly: Number(data.investmentMonthly ?? 0),
          commonSavingsMonthly: Number(data.commonSavingsMonthly ?? 0),
          diningDaysPerMonth: Number(data.diningDaysPerMonth ?? 0),
          diningPricePerDay: Number(data.diningPricePerDay ?? 0),
          morningClubDays: Number(data.morningClubDays ?? 0),
          morningClubPricePerDay: Number(data.morningClubPricePerDay ?? 0),
          extracurricularCount: Number(data.extracurricularCount ?? 0),
          extracurricularPrice: Number(data.extracurricularPrice ?? 0),
          otherChildrenMonthly: Number(data.otherChildrenMonthly ?? 0),
          fixedItems: parseFixedItems(data.fixedItems),
        };
      })
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMonthlySnapshot(
  uid: string,
  monthKey: string,
  config: Omit<HouseholdConfig, 'ownerId' | 'seededDemo'>,
  alsoUpdateBase: boolean
): Promise<MonthlySnapshot> {
  if (!FIELD_LIMITS.monthKeyPattern.test(monthKey)) {
    throw new Error('Mes inválido.');
  }

  const clamp = (val: number, max: number) =>
    Math.max(0, Math.min(max, Math.round((Number(val) || 0) * 100) / 100));

  const mortgageMonthly = clamp(config.mortgageMonthly, 1000000);
  const hasExplicitFixedItems = Array.isArray(config.fixedItems);
  const fixedItems = sanitizeFixedItemsForSave(config.fixedItems);
  const loansMonthly = hasExplicitFixedItems
    ? Math.round(
        fixedItems.filter((i) => i.group === 'loans').reduce((s, i) => s + i.amount, 0) * 100
      ) / 100
    : clamp(config.loansMonthly, 1000000);
  const utilitiesMonthly = hasExplicitFixedItems
    ? Math.round(
        fixedItems.filter((i) => i.group === 'utilities').reduce((s, i) => s + i.amount, 0) * 100
      ) / 100
    : clamp(config.utilitiesMonthly, 1000000);
  const fixedBillsMonthly =
    Math.round((mortgageMonthly + loansMonthly + utilitiesMonthly) * 100) / 100;

  const cleanFields = {
    holder1Name: config.holder1Name.trim().slice(0, FIELD_LIMITS.holderNameMax) || 'Titular 1',
    holder1Income: clamp(config.holder1Income, FIELD_LIMITS.maxAmount),
    holder1PayPeriods: (config.holder1PayPeriods === 14 ? 14 : 12) as PayPeriods,
    holder1ExtraReserve: clamp(config.holder1ExtraReserve, 1000000),
    holder1PersonalBudget: clamp(config.holder1PersonalBudget, 1000000),
    holder2Name: config.holder2Name.trim().slice(0, FIELD_LIMITS.holderNameMax) || 'Titular 2',
    holder2Income: clamp(config.holder2Income, FIELD_LIMITS.maxAmount),
    holder2PayPeriods: (config.holder2PayPeriods === 12 ? 12 : 14) as PayPeriods,
    holder2ExtraReserve: clamp(config.holder2ExtraReserve, 1000000),
    holder2PersonalBudget: clamp(config.holder2PersonalBudget, 1000000),
    commonPctTarget: clamp(config.commonPctTarget, 100),
    splitMode: (config.splitMode === 'equal' ? 'equal' : 'proportional') as SplitMode,
    mortgageMonthly,
    loansMonthly,
    utilitiesMonthly,
    fixedBillsMonthly,
    weeklyGroceriesBudget: clamp(config.weeklyGroceriesBudget, 100000),
    investmentMonthly: clamp(config.investmentMonthly, 1000000),
    commonSavingsMonthly: clamp(config.commonSavingsMonthly, 1000000),
    diningDaysPerMonth: clamp(config.diningDaysPerMonth, 62),
    diningPricePerDay: clamp(config.diningPricePerDay, 1000),
    morningClubDays: clamp(config.morningClubDays, 62),
    morningClubPricePerDay: clamp(config.morningClubPricePerDay, 1000),
    extracurricularCount: Math.round(clamp(config.extracurricularCount, 30)),
    extracurricularPrice: clamp(config.extracurricularPrice, 10000),
    otherChildrenMonthly: clamp(config.otherChildrenMonthly, 1000000),
    ...(hasExplicitFixedItems ? { fixedItems } : {}),
  };

  const snapPath = `users/${uid}/monthlySnapshots/${monthKey}`;
  const snapRef = doc(db, 'users', uid, 'monthlySnapshots', monthKey);

  try {
    const existingSnap = await getDoc(snapRef);
    if (existingSnap.exists()) {
      await updateDoc(snapRef, {
        ...cleanFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(snapRef, {
        ownerId: uid,
        monthKey,
        ...cleanFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (alsoUpdateBase) {
      await saveHouseholdConfig(uid, {
        ...config,
        ...cleanFields,
      });
    }

    return {
      ownerId: uid,
      monthKey,
      ...cleanFields,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, snapPath);
  }
}

// --- Ticket Transactions ---

export interface TicketInput {
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  paidBy: PaidByOption;
  paymentMethod: PaymentMethod;
}

function sanitizeTicket(input: TicketInput) {
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > FIELD_LIMITS.maxAmount) {
    throw new Error('El importe debe estar entre 0,01 y 10.000.000.');
  }
  const category = input.category.trim().slice(0, FIELD_LIMITS.categoryMax) || 'Otros';
  const description = input.description.trim().slice(0, FIELD_LIMITS.descriptionMax);
  if (!description) throw new Error('La descripción es obligatoria.');
  const date = input.date.trim();
  if (!FIELD_LIMITS.datePattern.test(date)) {
    throw new Error('La fecha debe tener formato AAAA-MM-DD.');
  }

  return {
    type: input.type,
    amount,
    category,
    description,
    date,
    monthKey: date.slice(0, 7),
    paidBy: input.paidBy,
    paymentMethod: input.paymentMethod,
  };
}

export async function listTransactions(uid: string): Promise<TicketTransaction[]> {
  const path = `users/${uid}/transactions`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          type: data.type as TransactionType,
          amount: Number(data.amount),
          category: String(data.category),
          description: String(data.description),
          date: String(data.date),
          monthKey: String(data.monthKey),
          paidBy: (data.paidBy as PaidByOption) ?? 'Cuenta Común',
          paymentMethod: data.paymentMethod as PaymentMethod,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTransaction(uid: string, input: TicketInput): Promise<void> {
  const path = `users/${uid}/transactions`;
  const clean = sanitizeTicket(input);
  try {
    await setDoc(doc(collection(db, path)), {
      ownerId: uid,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  uid: string,
  transactionId: string,
  input: TicketInput
): Promise<void> {
  const path = `users/${uid}/transactions/${transactionId}`;
  const clean = sanitizeTicket(input);
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', transactionId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, transactionId: string): Promise<void> {
  const path = `users/${uid}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importTransactionsBatch(uid: string, items: TicketInput[]): Promise<number> {
  const path = `users/${uid}/transactions`;
  const capped = items.slice(0, 100);
  if (capped.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const item of capped) {
      const clean = sanitizeTicket(item);
      batch.set(doc(collection(db, path)), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return capped.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Annual Bills ---

export async function listAnnualBills(uid: string): Promise<AnnualBill[]> {
  const path = `users/${uid}/annualBills`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          name: String(data.name),
          amount: Number(data.amount),
          frequency: data.frequency as BillFrequency,
          dueMonth: String(data.dueMonth),
          category: String(data.category),
        };
      })
      .sort((a, b) => b.amount - a.amount);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnualBill(
  uid: string,
  input: { name: string; amount: number; frequency: BillFrequency; dueMonth: string; category: string }
): Promise<void> {
  const path = `users/${uid}/annualBills`;
  const name = input.name.trim().slice(0, FIELD_LIMITS.billNameMax);
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!name || !Number.isFinite(amount) || amount <= 0 || amount > FIELD_LIMITS.maxBillAmount) {
    throw new Error('Indica el concepto y un importe válido mayor que 0.');
  }

  try {
    await setDoc(doc(collection(db, path)), {
      ownerId: uid,
      name,
      amount,
      frequency: input.frequency,
      dueMonth: input.dueMonth.trim().slice(0, FIELD_LIMITS.dueMonthMax) || 'Enero',
      category: input.category.trim().slice(0, FIELD_LIMITS.categoryMax) || 'Otros',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnnualBill(
  uid: string,
  billId: string,
  input: { name: string; amount: number; frequency: BillFrequency; dueMonth: string; category: string }
): Promise<void> {
  const path = `users/${uid}/annualBills/${billId}`;
  const name = input.name.trim().slice(0, FIELD_LIMITS.billNameMax);
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!name || !Number.isFinite(amount) || amount <= 0 || amount > FIELD_LIMITS.maxBillAmount) {
    throw new Error('Indica el concepto y un importe válido mayor que 0.');
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'annualBills', billId), {
      name,
      amount,
      frequency: input.frequency,
      dueMonth: input.dueMonth.trim().slice(0, FIELD_LIMITS.dueMonthMax) || 'Enero',
      category: input.category.trim().slice(0, FIELD_LIMITS.categoryMax) || 'Otros',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnualBill(uid: string, billId: string): Promise<void> {
  const path = `users/${uid}/annualBills/${billId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'annualBills', billId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Extra Paychecks ---

export async function listExtraPays(uid: string): Promise<ExtraPaycheck[]> {
  const path = `users/${uid}/extraPays`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        holder: data.holder as HolderOption,
        label: String(data.label),
        amount: Number(data.amount),
        month: String(data.month),
        pctCommon: Number(data.pctCommon),
        pctInvestment: Number(data.pctInvestment),
        pctSavings: Number(data.pctSavings),
        pctPersonal: Number(data.pctPersonal),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createExtraPay(
  uid: string,
  input: Omit<ExtraPaycheck, 'id' | 'ownerId'>
): Promise<void> {
  const path = `users/${uid}/extraPays`;
  const label = input.label.trim().slice(0, FIELD_LIMITS.extraLabelMax);
  const amount = Math.round(Number(input.amount) * 100) / 100;
  const totalPct =
    Math.round(input.pctCommon) +
    Math.round(input.pctInvestment) +
    Math.round(input.pctSavings) +
    Math.round(input.pctPersonal);

  if (!label || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Completa el concepto y un importe válido.');
  }
  if (totalPct !== 100) {
    throw new Error('Los porcentajes de reparto deben sumar exactamente 100 %.');
  }

  try {
    await setDoc(doc(collection(db, path)), {
      ownerId: uid,
      holder: input.holder,
      label,
      amount,
      month: input.month.trim().slice(0, FIELD_LIMITS.dueMonthMax) || 'Junio',
      pctCommon: Math.round(input.pctCommon),
      pctInvestment: Math.round(input.pctInvestment),
      pctSavings: Math.round(input.pctSavings),
      pctPersonal: Math.round(input.pctPersonal),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExtraPay(uid: string, extraId: string): Promise<void> {
  const path = `users/${uid}/extraPays/${extraId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'extraPays', extraId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Reset all numeric amounts to 0 ---

export async function resetHouseholdAmounts(
  uid: string,
  sharedWithEmail = ''
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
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
      sharedWithEmail: sharedWithEmail.trim().toLowerCase().slice(0, 120),
      seededDemo: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
