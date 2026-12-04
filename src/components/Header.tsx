import React from 'react';
import { Plus, UploadCloud, LogOut } from 'lucide-react';
import type { AppUser, ClientRecord, NavigationTab } from '../types';
import { ExpirationAlertsPopover } from './ExpirationAlertsPopover';

interface HeaderProps {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  onOpenImportModal: () => void;
  onNewDocument: () => void;
  totalDocumentsCount: number;
  clients: ClientRecord[];
  expirationWarningDays: number;
  onUpdateWarningDays: (days: number) => void;
  onSelectExpirationAlert: (clientId: string) => void;
  currentUser: AppUser;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenImportModal,
  onNewDocument,
  totalDocumentsCount,
  clients,
  expirationWarningDays,
  onUpdateWarningDays,
  onSelectExpirationAlert,
  currentUser,
  onLogout,
}) => {
  const tabTitles: Record<NavigationTab, string> = {
    generator: 'Gerador Individual de Documentos',
    batch: 'Geração Automatizada em Lote',
    templates: 'Biblioteca & Editor de Modelos',
    database: 'Banco de Informações Integrado',
    history: 'Histórico & Documentos Emitidos',
    users: 'Gestão de Usuários & Acessos',
  };

  return (
    <header className="h-14 border-b border-neutral-200 bg-white px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
      {/* Zone 1: Single text element wordmark */}
      <div className="flex items-center gap-3 min-w-0">
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('generator');
          }}
          className="text-lg font-bold tracking-tight text-neutral-900 flex items-center gap-2 shrink-0"
        >
          <span className="w-7 h-7 bg-neutral-900 text-white rounded flex items-center justify-center font-mono text-xs font-semibold">
            DF
          </span>
          DocuForge
        </a>
        <span className="text-neutral-300 font-light hidden xl:inline">|</span>
        <span className="text-xs text-neutral-500 hidden xl:inline font-medium truncate">
          {tabTitles[activeTab]}
        </span>
      </div>

      {/* Zone 2: Navigation Links */}
      <nav className="hidden lg:flex items-center gap-5 text-xs font-medium text-neutral-600 shrink-0">
        <button
          onClick={() => setActiveTab('generator')}
          className={`transition-colors hover:text-neutral-900 cursor-pointer ${activeTab === 'generator' ? 'text-neutral-900 font-semibold' : ''}`}
        >
          Gerador
        </button>
        <button
          onClick={() => setActiveTab('batch')}
          className={`transition-colors hover:text-neutral-900 cursor-pointer ${activeTab === 'batch' ? 'text-neutral-900 font-semibold' : ''}`}
        >
          Geração em Lote
        </button>
        <button
          onClick={() => setActiveTab('templates')}
          className={`transition-colors hover:text-neutral-900 cursor-pointer ${activeTab === 'templates' ? 'text-neutral-900 font-semibold' : ''}`}
        >
          Modelos
        </button>
        <button
          onClick={() => setActiveTab('database')}
          className={`transition-colors hover:text-neutral-900 cursor-pointer ${activeTab === 'database' ? 'text-neutral-900 font-semibold' : ''}`}
        >
          Banco de Dados
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`transition-colors hover:text-neutral-900 cursor-pointer ${activeTab === 'history' ? 'text-neutral-900 font-semibold' : ''}`}
        >
          Histórico ({totalDocumentsCount})
        </button>
      </nav>

      {/* Zone 3: Alerts, Primary Actions & Account */}
      <div className="flex items-center gap-2 shrink-0">
        <ExpirationAlertsPopover
          clients={clients}
          warningDays={expirationWarningDays}
          onUpdateWarningDays={onUpdateWarningDays}
          onSelectAlert={onSelectExpirationAlert}
        />

        <button
          onClick={onOpenImportModal}
          className="hidden sm:flex h-8 px-2.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded transition-colors items-center gap-1.5 whitespace-nowrap cursor-pointer"
          title="Adicionar ou enviar novos modelos de documentos"
        >
          <UploadCloud className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Importar Modelo</span>
        </button>

        <button
          onClick={onNewDocument}
          className="h-8 px-3 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Criar Documento</span>
        </button>

        <div className="h-5 w-px bg-neutral-200 mx-0.5 hidden sm:block" />

        <div className="hidden md:flex flex-col items-end leading-tight mr-0.5 max-w-[130px]">
          <span className="text-[11px] font-semibold text-neutral-900 truncate w-full text-right">
            {currentUser.name}
          </span>
          <span className="text-[10px] text-neutral-500">
            {currentUser.role === 'admin' ? 'Administrador' : 'Operador'}
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="h-8 px-2 text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-colors flex items-center gap-1 cursor-pointer"
          title="Sair do sistema"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Sair</span>
        </button>
      </div>
    </header>
  );
};

