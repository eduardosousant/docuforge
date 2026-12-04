import React from 'react';
import {
  FileText,
  Layers,
  BookTemplate,
  Database,
  History,
  Building2,
  Users,
  Package,
  FileCheck,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type {
  AppUser,
  NavigationTab,
  ClientRecord,
  ServiceItem,
  DocumentTemplate,
  CompanyProfile,
} from '../types';
import { collectExpirationAlerts } from '../utils/documentExpiration';

interface SidebarProps {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  clients: ClientRecord[];
  templates: DocumentTemplate[];
  services: ServiceItem[];
  historyCount: number;
  activeCompany?: CompanyProfile;
  companiesCount?: number;
  currentUser: AppUser;
  expirationWarningDays: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  clients,
  templates,
  services,
  historyCount,
  activeCompany,
  companiesCount = 1,
  currentUser,
  expirationWarningDays,
}) => {
  const alertSummary = collectExpirationAlerts(clients, expirationWarningDays);

  return (
    <aside className="w-64 border-r border-neutral-200 bg-white flex flex-col justify-between shrink-0 min-h-[calc(100vh-3.5rem)] no-print">
      <div className="p-4 space-y-6">
        {/* Main Workflows */}
        <div>
          <span className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block mb-2 px-2">
            Fluxo de Geração
          </span>
          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab('generator')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded transition-colors text-left cursor-pointer ${
                activeTab === 'generator'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Gerador Individual</span>
              </span>
              <span className={`text-[10px] font-mono tabular-nums ${activeTab === 'generator' ? 'text-neutral-300' : 'text-neutral-500'}`}>
                1-a-1
              </span>
            </button>

            <button
              onClick={() => setActiveTab('batch')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded transition-colors text-left cursor-pointer ${
                activeTab === 'batch'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="w-4 h-4 shrink-0" />
                <span>Geração em Lote</span>
              </span>
              <span className={`text-[10px] font-mono tabular-nums ${activeTab === 'batch' ? 'text-neutral-300' : 'text-neutral-500'}`}>
                Multi
              </span>
            </button>
          </nav>
        </div>

        {/* Resources & Data */}
        <div>
          <span className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block mb-2 px-2">
            Ativos &amp; Integração
          </span>
          <nav className="space-y-1">
            <button
              onClick={() => setActiveTab('templates')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded transition-colors text-left cursor-pointer ${
                activeTab === 'templates'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookTemplate className="w-4 h-4 shrink-0" />
                <span>Modelos Predefinidos</span>
              </span>
              <span className={`text-[11px] font-mono tabular-nums ${activeTab === 'templates' ? 'text-neutral-300' : 'text-neutral-500'}`}>
                {templates.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('database')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded transition-colors text-left cursor-pointer ${
                activeTab === 'database'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Database className="w-4 h-4 shrink-0" />
                <span>Banco de Informações</span>
              </span>
              <span className="flex items-center gap-1.5 font-mono tabular-nums text-[11px]">
                {alertSummary.totalAlerts > 0 && (
                  <span
                    className={`font-bold ${
                      activeTab === 'database'
                        ? 'text-amber-300'
                        : alertSummary.expiredCount > 0
                          ? 'text-red-600'
                          : 'text-amber-600'
                    }`}
                    title={`${alertSummary.expiredCount} vencido(s) e ${alertSummary.expiringSoonCount} a vencer`}
                  >
                    !{alertSummary.totalAlerts}
                  </span>
                )}
                <span className={activeTab === 'database' ? 'text-neutral-300' : 'text-neutral-500'}>
                  {clients.length}
                </span>
              </span>
            </button>

            <button
              onClick={() => setActiveTab('history')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded transition-colors text-left cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <History className="w-4 h-4 shrink-0" />
                <span>Histórico &amp; Auditoria</span>
              </span>
              <span className={`text-[11px] font-mono tabular-nums ${activeTab === 'history' ? 'text-neutral-300' : 'text-neutral-500'}`}>
                {historyCount}
              </span>
            </button>

            {currentUser.role === 'admin' && (
              <button
                onClick={() => setActiveTab('users')}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded transition-colors text-left cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Usuários &amp; Acessos</span>
                </span>
                <span className={`text-[10px] font-mono ${activeTab === 'users' ? 'text-neutral-300' : 'text-neutral-500'}`}>
                  Admin
                </span>
              </button>
            )}
          </nav>
        </div>

        {/* Database Quick Summary Info (Unboxed text with typographic separators) */}
        <div className="pt-3 border-t border-neutral-200">
          <span className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block mb-2 px-2">
            Cabeçalho Ativo
          </span>
          {activeCompany && (
            <div 
              onClick={() => setActiveTab('database')}
              className="mx-2 p-2.5 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded cursor-pointer transition-colors space-y-1"
              title="Clique para gerenciar empresas e cabeçalhos"
            >
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-neutral-900 shrink-0" />
                <span className="font-bold text-neutral-900 text-xs truncate">
                  {activeCompany.tradeName || activeCompany.name}
                </span>
              </div>
              <p className="font-mono text-[10px] text-neutral-500">
                CNPJ: {activeCompany.cnpj}
              </p>
              <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Cabeçalho Institucional
              </span>
            </div>
          )}

          <span className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider block mt-4 mb-2 px-2">
            Base Conectada
          </span>
          <div className="px-2 space-y-2 text-xs text-neutral-600">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-neutral-500">
                <Building2 className="w-3.5 h-3.5" />
                <span>Empresas Cadastradas</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-neutral-900">
                {companiesCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-neutral-500">
                <Users className="w-3.5 h-3.5" />
                <span>Colaboradores & Clientes</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-neutral-900">
                {clients.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-neutral-500">
                <Package className="w-3.5 h-3.5" />
                <span>Catálogo de Serviços</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-neutral-900">
                {services.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-neutral-500">
                <FileCheck className="w-3.5 h-3.5" />
                <span>Normas NR-01 & NR-06</span>
              </span>
              <span className="text-[10px] text-emerald-700 font-medium">Ficha EPI Ativa</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="p-4 border-t border-neutral-200 bg-neutral-50 text-[11px] text-neutral-500 space-y-1">
        <div className="flex items-center gap-1.5 text-neutral-700 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Padronização Ativa</span>
        </div>
        <p className="text-neutral-500 leading-tight">
          Todos os documentos são renderizados em conformidade jurídica e técnica.
        </p>
      </div>
    </aside>
  );
};
