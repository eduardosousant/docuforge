import React, { useEffect, useRef, useState } from 'react';
import { Bell, AlertCircle, AlertTriangle, CheckCircle2, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type { ClientRecord } from '../types';
import { collectExpirationAlerts, formatIsoDateBR } from '../utils/documentExpiration';

interface ExpirationAlertsPopoverProps {
  clients: ClientRecord[];
  warningDays: number;
  onUpdateWarningDays: (days: number) => void;
  onSelectAlert: (clientId: string) => void;
}

const WARNING_DAY_OPTIONS = [15, 30, 60, 90];

export const ExpirationAlertsPopover: React.FC<ExpirationAlertsPopoverProps> = ({
  clients,
  warningDays,
  onUpdateWarningDays,
  onSelectAlert,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const summary = collectExpirationAlerts(clients, warningDays);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const hasExpired = summary.expiredCount > 0;
  const hasAlerts = summary.totalAlerts > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
          hasExpired
            ? 'border-red-200 bg-red-50/80 text-red-700 hover:bg-red-100/70'
            : hasAlerts
              ? 'border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100/70'
              : 'border-neutral-200 bg-white text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50'
        }`}
        title="Alertas de vencimento de documentos"
      >
        <Bell className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Vencimentos</span>
        {hasAlerts && (
          <span
            className={`font-mono text-[11px] font-bold tabular-nums ${
              hasExpired ? 'text-red-700' : 'text-amber-700'
            }`}
          >
            {summary.totalAlerts}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-neutral-200 rounded-lg shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50/80">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-neutral-900">
                Alertas de Vencimento
              </h4>
              <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                {summary.expiredCount} vencido(s) · {summary.expiringSoonCount} a vencer
              </span>
            </div>

            {/* Antecedence selector */}
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-500 inline-flex items-center gap-1">
                <SlidersHorizontal className="w-3 h-3" />
                Avisar com antecedência:
              </span>
              <div className="inline-flex items-center rounded border border-neutral-200 bg-white overflow-hidden">
                {WARNING_DAY_OPTIONS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => onUpdateWarningDays(days)}
                    className={`px-2 py-0.5 text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                      warningDays === days
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Alerts List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-neutral-100">
            {summary.alerts.length === 0 ? (
              <div className="p-6 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-semibold text-neutral-800">
                  Tudo em dia nos próximos {warningDays} dias
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Nenhum ASO, Cartão de Vacina, CNH ou Certificado NR vencido ou próximo do vencimento.
                </p>
              </div>
            ) : (
              summary.alerts.map((alert) => {
                const isExpired = alert.evaluation.status === 'expired';
                return (
                  <button
                    key={`${alert.clientId}-${alert.document.id}`}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectAlert(alert.clientId);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-neutral-50 transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {isExpired ? (
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-neutral-900 truncate">
                          {alert.clientName}
                        </div>
                        <div className="text-[11px] text-neutral-600 truncate mt-0.5">
                          {alert.categoryLabel} · {alert.document.title}
                        </div>
                        <div className="text-[11px] mt-1 flex items-center gap-1.5">
                          <span
                            className={`font-semibold ${
                              isExpired ? 'text-red-600' : 'text-amber-700'
                            }`}
                          >
                            {alert.evaluation.label}
                          </span>
                          <span className="text-neutral-400 font-mono tabular-nums">
                            ({formatIsoDateBR(alert.document.expiresAt)})
                          </span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0 mt-1" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
