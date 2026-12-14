import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Upload, Users } from 'lucide-react';
import {
  CURRENCIES,
  FIELD_LIMITS,
  getTodayIsoDate,
  type AnnualBill,
  type CurrencyCode,
  type ExtraPaycheck,
  type HouseholdConfig,
  type TicketTransaction,
} from '../types/finance';
import type { TicketInput } from '../services/financeService';

interface BackupConfigTabProps {
  config: HouseholdConfig;
  transactions: TicketTransaction[];
  annualBills: AnnualBill[];
  extraPays: ExtraPaycheck[];
  isSharedPartner: boolean;
  onSaveSettings: (householdName: string, currency: CurrencyCode) => Promise<void>;
  onSaveSharedEmail: (partnerEmail: string) => Promise<void>;
  onImportTickets: (items: TicketInput[]) => Promise<number>;
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (FIELD_LIMITS.datePattern.test(trimmed)) return trimmed;
  const slashMatch = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(trimmed);
  if (slashMatch) {
    const day = slashMatch[1].padStart(2, '0');
    const month = slashMatch[2].padStart(2, '0');
    const year = slashMatch[3].length === 2 ? `20${slashMatch[3]}` : slashMatch[3];
    return `${year}-${month}-${day}`;
  }
  return getTodayIsoDate();
}

function parseExpenseLines(rawText: string): TicketInput[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: TicketInput[] = [];

  for (const line of lines) {
    const delimiter = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
    const cols = line.split(delimiter).map((c) => c.replace(/^["']|["']$/g, '').trim());
    if (cols.length < 2) continue;

    // Skip obvious header rows
    const firstLower = cols[0].toLowerCase();
    if (
      firstLower === 'fecha' ||
      firstLower === 'concepto' ||
      firstLower === 'descripción' ||
      firstLower === 'descripcion'
    ) {
      continue;
    }

    // Find numeric column (search from end)
    let amountIdx = -1;
    let amountVal = 0;
    for (let i = cols.length - 1; i >= 0; i--) {
      const cleaned = cols[i].replace(/[€$\s]/g, '').replace(/\.(?=\d{3}(?:[,.]|$))/g, '').replace(',', '.');
      const num = Number(cleaned);
      if (Number.isFinite(num) && num !== 0) {
        amountIdx = i;
        amountVal = num;
        break;
      }
    }

    if (amountIdx === -1) continue;

    const maybeDate = cols.find((c) => /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/.test(c));
    const date = maybeDate ? normalizeDate(maybeDate) : getTodayIsoDate();

    const textCols = cols.filter((_, idx) => idx !== amountIdx && cols[idx] !== maybeDate);
    const description = (textCols[0] || 'Gasto importado').slice(0, FIELD_LIMITS.descriptionMax);
    const category = (textCols[1] || 'Otros').slice(0, FIELD_LIMITS.categoryMax);

    parsed.push({
      type: amountVal < 0 ? 'expense' : amountIdx === cols.length - 1 && cols.join(' ').toLowerCase().includes('nómina') ? 'income' : 'expense',
      amount: Math.abs(amountVal),
      category,
      description,
      date,
      paidBy: 'Cuenta Común',
      paymentMethod: 'Tarjeta',
    });
  }

  return parsed;
}

export function BackupConfigTab({
  config,
  transactions,
  annualBills,
  extraPays,
  isSharedPartner,
  onSaveSettings,
  onSaveSharedEmail,
  onImportTickets,
}: BackupConfigTabProps) {
  const [householdName, setHouseholdName] = useState(config.householdName);
  const [currency, setCurrency] = useState<CurrencyCode>(config.currency);
  const [savingCfg, setSavingCfg] = useState(false);
  const [savedCfg, setSavedCfg] = useState(false);

  const [partnerEmail, setPartnerEmail] = useState(config.sharedWithEmail);
  const [savingPartner, setSavingPartner] = useState(false);
  const [partnerStatus, setPartnerStatus] = useState<string | null>(null);
  const [partnerError, setPartnerError] = useState<string | null>(null);

  const [pasteText, setPasteText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleSaveCfg = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingCfg(true);
    setSavedCfg(false);
    try {
      await onSaveSettings(householdName, currency);
      setSavedCfg(true);
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSavePartner = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingPartner(true);
    setPartnerStatus(null);
    setPartnerError(null);
    try {
      await onSaveSharedEmail(partnerEmail);
      setPartnerStatus(
        partnerEmail.trim()
          ? `Acceso activado para ${partnerEmail.trim().toLowerCase()}. Ya puede entrar con su cuenta de Google.`
          : 'Acceso compartido desactivado.'
      );
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'No se pudo actualizar el acceso compartido.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleRevokePartner = async () => {
    setSavingPartner(true);
    setPartnerStatus(null);
    setPartnerError(null);
    try {
      await onSaveSharedEmail('');
      setPartnerEmail('');
      setPartnerStatus('Acceso compartido revocado.');
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'No se pudo revocar el acceso.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      model: 'Finanzas Hogar — Cuenta Conjunta y Cuentas Personales',
      config,
      annualBills,
      extraPays,
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `copia-finanzas-hogar-${getTodayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPasteText(text);
    setImportStatus(null);
    setImportError(null);
  };

  const handleImportSubmit = async () => {
    setImportStatus(null);
    setImportError(null);
    const items = parseExpenseLines(pasteText);
    if (items.length === 0) {
      setImportError(
        'No se detectaron líneas válidas. Usa formato: Fecha;Concepto;Categoría;Importe (o Concepto;Importe).'
      );
      return;
    }

    setImporting(true);
    try {
      const count = await onImportTickets(items);
      setImportStatus(`Se han importado ${count} movimientos a tu historial en la nube.`);
      setPasteText('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Error al importar los gastos.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* General Settings & JSON Backup */}
      <div className="space-y-6 lg:col-span-5">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Configuración general</h2>
          <form onSubmit={handleSaveCfg} className="mt-4 space-y-4">
            <div>
              <label htmlFor="cfg-hh-name" className="block text-xs font-medium text-slate-600">
                Nombre del hogar
              </label>
              <input
                id="cfg-hh-name"
                type="text"
                maxLength={FIELD_LIMITS.householdNameMax}
                value={householdName}
                onChange={(e) => setHouseholdName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-hh-curr" className="block text-xs font-medium text-slate-600">
                Moneda
              </label>
              <select
                id="cfg-hh-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingCfg}
                className="h-10 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
              >
                {savingCfg ? 'Guardando...' : 'Guardar preferencias'}
              </button>
              {savedCfg && <span className="text-xs font-medium text-emerald-700">Guardado</span>}
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">Hogar compartido en pareja</h2>
          </div>

          {isSharedPartner ? (
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Estás accediendo con tu cuenta de Google al hogar compartido{' '}
              <span className="font-semibold text-slate-900">{config.householdName}</span>. Todos los cambios se sincronizan en tiempo real con el titular principal.
            </p>
          ) : (
            <form onSubmit={handleSavePartner} className="mt-3 space-y-3">
              <p className="text-xs leading-relaxed text-slate-600">
                Autoriza el correo de Google (Gmail) de tu pareja para que ambos podáis entrar con vuestra propia cuenta y ver o editar los mismos datos del hogar.
              </p>

              <div>
                <label htmlFor="cfg-partner-email" className="block text-xs font-medium text-slate-600">
                  Correo de Google autorizado
                </label>
                <input
                  id="cfg-partner-email"
                  type="email"
                  maxLength={120}
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  placeholder="ejemplo@gmail.com"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              {partnerError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {partnerError}
                </p>
              )}
              {partnerStatus && (
                <p className="text-xs font-medium text-emerald-700">{partnerStatus}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingPartner}
                  className="h-10 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {savingPartner ? 'Guardando...' : 'Autorizar acceso'}
                </button>
                {config.sharedWithEmail && (
                  <button
                    type="button"
                    onClick={() => void handleRevokePartner()}
                    disabled={savingPartner}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    Revocar
                  </button>
                )}
              </div>
            </form>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Copia de seguridad completa</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Descarga toda tu configuración de la Cuenta Conjunta y Cuentas Personales, recibos anuales, pagas extras y tickets en un archivo JSON.
          </p>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Descargar copia JSON</span>
          </button>
        </section>
      </div>

      {/* Expense Document / CSV Importer */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Importar documento de gastos (CSV o tabla copiada)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Sube un archivo `.csv` / `.txt` o pega directamente filas de tu hoja de cálculo (ej.{' '}
            <span className="font-mono">2026-12-05;Mercadona;Supermercado;112,40</span> o{' '}
            <span className="font-mono">Alquiler;950</span>).
          </p>
        </div>

        <div className="mt-4 space-y-4">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100">
            <Upload className="h-4 w-4" />
            <span>Seleccionar archivo CSV / TXT</span>
            <input
              type="file"
              accept=".csv,.txt,.tsv"
              onChange={(e) => void handleFileUpload(e)}
              className="sr-only"
            />
          </label>

          <div>
            <label htmlFor="import-paste" className="block text-xs font-medium text-slate-600">
              Contenido a importar
            </label>
            <textarea
              id="import-paste"
              rows={7}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`2026-12-01;Alquiler piso;Hogar y Suministros;950,00\n2026-12-04;Compra semanal;Supermercado;128,50\n2026-12-06;Recibo luz;Hogar y Suministros;78,20`}
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {importError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {importError}
            </p>
          )}
          {importStatus && (
            <p className="text-xs font-medium text-emerald-700">{importStatus}</p>
          )}

          <button
            type="button"
            onClick={() => void handleImportSubmit()}
            disabled={importing || !pasteText.trim()}
            className="inline-flex h-10 items-center rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            {importing ? 'Importando...' : 'Importar movimientos'}
          </button>
        </div>
      </section>
    </div>
  );
}
