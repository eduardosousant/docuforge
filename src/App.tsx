/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  AppUser,
  NavigationTab,
  DocumentTemplate,
  ClientRecord,
  CompanyProfile,
  ServiceItem,
  EmployeeDocument,
} from './types';
import {
  defaultCompanies,
  defaultClients,
  defaultServiceItems,
  defaultTemplates,
  defaultGeneratedHistory,
} from './data/mockDatabase';
import {
  getAuthStatus,
  loadAppState,
  saveAppStateKey,
  setAuthToken,
  setOnUnauthorized,
} from './utils/apiClient';
import { LoginScreen } from './components/LoginScreen';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { DocumentGenerator } from './components/DocumentGenerator';
import { BatchGenerator } from './components/BatchGenerator';
import { TemplateManager } from './components/TemplateManager';
import { DatabaseManager } from './components/DatabaseManager';
import { HistoryManager } from './components/HistoryManager';
import { UserManagement } from './components/UserManagement';
import { TemplateImportModal } from './components/TemplateImportModal';

function normalizeCompanies(list: CompanyProfile[]): CompanyProfile[] {
  return list.map((comp) => {
    const def = defaultCompanies.find((d) => d.id === comp.id);
    let updated = { ...comp };
    if (def && !updated.logoUrl && def.logoUrl) {
      updated = {
        ...updated,
        logoUrl: def.logoUrl,
        logoHeight: def.logoHeight || 'md',
        logoPosition: def.logoPosition || 'left',
      };
    }
    if (updated.address?.complement?.includes('Pantanal')) {
      updated = {
        ...updated,
        address: {
          ...updated.address,
          street: def?.address.street || updated.address.street,
          number: def?.address.number || updated.address.number,
          complement: def?.address.complement || 'LT 04 QD',
          neighborhood: def?.address.neighborhood || updated.address.neighborhood,
          city: def?.address.city || updated.address.city,
          state: def?.address.state || updated.address.state,
          zipCode: def?.address.zipCode || updated.address.zipCode,
        },
      };
    }
    return updated;
  });
}

function normalizeClients(
  list: ClientRecord[],
  docsByClient: Record<string, EmployeeDocument[]> = {}
): ClientRecord[] {
  return list.map((cl) => {
    let updated = { ...cl };
    if (cl.id === 'worker-reginaldo' && cl.address?.street?.includes('CARLOS DE CASTILHO')) {
      const defReg = defaultClients.find((d) => d.id === 'worker-reginaldo');
      if (defReg) updated = { ...updated, address: defReg.address };
    }
    return {
      ...updated,
      documents: docsByClient[cl.id] ?? cl.documents ?? [],
    };
  });
}

function readLegacyLocalStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export default function App() {
  // Authentication state (token stays strictly in apiClient memory)
  const [authBootstrapping, setAuthBootstrapping] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [isHydratingState, setIsHydratingState] = useState(false);

  const [activeTab, setActiveTab] = useState<NavigationTab>('generator');

  // Application Data States (persisted in SQLite via /api/state)
  const [companies, setCompanies] = useState<CompanyProfile[]>(defaultCompanies);
  const [activeCompanyId, setActiveCompanyId] = useState<string>(
    defaultCompanies[0]?.id || 'company-mbros'
  );
  const [templates, setTemplates] = useState<DocumentTemplate[]>(defaultTemplates);
  const [clients, setClients] = useState<ClientRecord[]>(defaultClients);
  const [services, setServices] = useState<ServiceItem[]>(defaultServiceItems);
  const [history, setHistory] = useState<any[]>(defaultGeneratedHistory);
  const [expirationWarningDays, setExpirationWarningDays] = useState<number>(30);

  // Track whether initial server state hydration has finished before auto-saving
  const stateHydratedRef = useRef(false);

  // Preselection & quick navigation states
  const [generatorPreselect, setGeneratorPreselect] = useState<{
    templateId?: string;
    clientId?: string;
    companyId?: string;
  }>({});
  const [pendingDossierClientId, setPendingDossierClientId] = useState<string | null>(null);

  // Modal State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Notification Banner
  const [notification, setNotification] = useState<string | null>(null);
  const notificationTimerRef = useRef<number | null>(null);

  const showNotification = useCallback((msg: string) => {
    setNotification(msg);
    if (notificationTimerRef.current) {
      window.clearTimeout(notificationTimerRef.current);
    }
    notificationTimerRef.current = window.setTimeout(() => setNotification(null), 4000);
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setNeedsSetup(status.needsSetup);
    } catch {
      setNeedsSetup(false);
    } finally {
      setAuthBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    stateHydratedRef.current = false;
    setActiveTab('generator');
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  useEffect(() => {
    setOnUnauthorized(() => {
      setCurrentUser(null);
      stateHydratedRef.current = false;
      refreshAuthStatus();
    });
    return () => setOnUnauthorized(null);
  }, [refreshAuthStatus]);

  // Hydrate full app state from SQLite backend upon login
  const hydrateFromServer = useCallback(async () => {
    setIsHydratingState(true);
    stateHydratedRef.current = false;

    try {
      const { state, documentsByClient } = await loadAppState();

      // Companies: server -> legacy localStorage migration -> defaults
      let resolvedCompanies: CompanyProfile[];
      if (Array.isArray(state.companies) && state.companies.length > 0) {
        resolvedCompanies = normalizeCompanies(state.companies as CompanyProfile[]);
      } else {
        const legacy = readLegacyLocalStorage<CompanyProfile[]>('docuforge_companies');
        resolvedCompanies = normalizeCompanies(
          legacy && legacy.length > 0 ? legacy : defaultCompanies
        );
        saveAppStateKey('companies', resolvedCompanies).catch(() => {});
      }
      setCompanies(resolvedCompanies);

      // Active Company ID
      let resolvedActiveCompanyId: string;
      if (typeof state.activeCompanyId === 'string' && state.activeCompanyId) {
        resolvedActiveCompanyId = state.activeCompanyId;
      } else {
        const legacyActive = (() => {
          try {
            return localStorage.getItem('docuforge_active_company_id');
          } catch {
            return null;
          }
        })();
        resolvedActiveCompanyId =
          legacyActive || resolvedCompanies[0]?.id || defaultCompanies[0]?.id || 'company-mbros';
        saveAppStateKey('activeCompanyId', resolvedActiveCompanyId).catch(() => {});
      }
      setActiveCompanyId(resolvedActiveCompanyId);

      // Clients (merging server-stored employee_documents)
      let resolvedClients: ClientRecord[];
      if (Array.isArray(state.clients) && state.clients.length > 0) {
        resolvedClients = normalizeClients(state.clients as ClientRecord[], documentsByClient);
      } else {
        const legacyClients = readLegacyLocalStorage<ClientRecord[]>('docuforge_clients');
        resolvedClients = normalizeClients(
          legacyClients && legacyClients.length > 0 ? legacyClients : defaultClients,
          documentsByClient
        );
        saveAppStateKey('clients', resolvedClients).catch(() => {});
      }
      setClients(resolvedClients);

      // Templates
      if (Array.isArray(state.templates) && state.templates.length > 0) {
        setTemplates(state.templates as DocumentTemplate[]);
      } else {
        setTemplates(defaultTemplates);
        saveAppStateKey('templates', defaultTemplates).catch(() => {});
      }

      // Services
      if (Array.isArray(state.services) && state.services.length > 0) {
        setServices(state.services as ServiceItem[]);
      } else {
        setServices(defaultServiceItems);
        saveAppStateKey('services', defaultServiceItems).catch(() => {});
      }

      // History
      if (Array.isArray(state.history)) {
        setHistory(state.history);
      } else {
        setHistory(defaultGeneratedHistory);
        saveAppStateKey('history', defaultGeneratedHistory).catch(() => {});
      }

      // Settings
      const warningDays = Number(state.settings?.expirationWarningDays);
      setExpirationWarningDays(
        Number.isFinite(warningDays) && warningDays >= 1 ? warningDays : 30
      );
    } catch {
      showNotification('Aviso: não foi possível sincronizar todos os dados com o servidor.');
    } finally {
      stateHydratedRef.current = true;
      setIsHydratingState(false);
    }
  }, [showNotification]);

  const handleAuthenticated = (token: string, user: AppUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setNeedsSetup(false);
    hydrateFromServer();
  };

  // Persist changes back to SQLite after hydration
  useEffect(() => {
    if (!currentUser || !stateHydratedRef.current) return;
    saveAppStateKey('companies', companies).catch(() => {});
  }, [companies, currentUser]);

  useEffect(() => {
    if (!currentUser || !stateHydratedRef.current) return;
    saveAppStateKey('activeCompanyId', activeCompanyId).catch(() => {});
  }, [activeCompanyId, currentUser]);

  useEffect(() => {
    if (!currentUser || !stateHydratedRef.current) return;
    saveAppStateKey('clients', clients).catch(() => {});
  }, [clients, currentUser]);

  useEffect(() => {
    if (!currentUser || !stateHydratedRef.current) return;
    saveAppStateKey('templates', templates).catch(() => {});
  }, [templates, currentUser]);

  useEffect(() => {
    if (!currentUser || !stateHydratedRef.current) return;
    saveAppStateKey('services', services).catch(() => {});
  }, [services, currentUser]);

  useEffect(() => {
    if (!currentUser || !stateHydratedRef.current) return;
    saveAppStateKey('history', history).catch(() => {});
  }, [history, currentUser]);

  const handleUpdateWarningDays = (days: number) => {
    setExpirationWarningDays(days);
    saveAppStateKey('settings', { expirationWarningDays: days }).catch(() => {});
    showNotification(`Alerta de vencimento ajustado para ${days} dias de antecedência.`);
  };

  const handleUpdateClientDocuments = (clientId: string, updatedDocs: EmployeeDocument[]) => {
    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? { ...c, documents: updatedDocs } : c))
    );
  };

  const handleSelectExpirationAlert = (clientId: string) => {
    setPendingDossierClientId(clientId);
    setActiveTab('database');
  };

  // Loading state while checking auth status
  if (authBootstrapping) {
    return (
      <div className="min-h-screen bg-neutral-100/80 flex items-center justify-center text-neutral-600 text-xs gap-2 font-sans">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Inicializando DocuForge...</span>
      </div>
    );
  }

  // Unauthenticated -> Show Login or First-Run Setup
  if (!currentUser) {
    return <LoginScreen needsSetup={needsSetup} onAuthenticated={handleAuthenticated} />;
  }

  // Hydrating workspace from SQLite
  if (isHydratingState) {
    return (
      <div className="min-h-screen bg-neutral-100/80 flex items-center justify-center text-neutral-600 text-xs gap-2 font-sans">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Carregando base de dados e dossiês...</span>
      </div>
    );
  }

  const activeCompany =
    companies.find((c) => c.id === activeCompanyId) || companies[0] || defaultCompanies[0];

  const handleDocumentGenerated = (docData: any) => {
    setHistory((prev) => [docData, ...prev]);
    showNotification(`Documento ${docData.documentNumber} gerado e salvo no histórico.`);
  };

  const handleBatchGenerated = (batchDocs: any[]) => {
    setHistory((prev) => [...batchDocs, ...prev]);
    showNotification(`Lote de ${batchDocs.length} documentos gerado com sucesso.`);
  };

  const handleSaveTemplate = (newTemplate: DocumentTemplate) => {
    setTemplates((prev) => [newTemplate, ...prev]);
    showNotification(`Modelo "${newTemplate.title}" adicionado à biblioteca.`);
  };

  const handleAddCompany = (newCompany: CompanyProfile) => {
    setCompanies((prev) => [newCompany, ...prev]);
    showNotification(`Empresa "${newCompany.name}" cadastrada com sucesso.`);
  };

  const handleUpdateCompany = (updatedCompany: CompanyProfile) => {
    setCompanies((prev) =>
      prev.map((c) => (c.id === updatedCompany.id ? updatedCompany : c))
    );
    showNotification(`Dados e cabeçalho de "${updatedCompany.name}" atualizados.`);
  };

  const handleDeleteCompany = (companyId: string) => {
    if (companies.length <= 1) {
      showNotification('Não é possível remover a única empresa cadastrada.');
      return;
    }
    setCompanies((prev) => prev.filter((c) => c.id !== companyId));
    if (activeCompanyId === companyId) {
      const remaining = companies.filter((c) => c.id !== companyId);
      setActiveCompanyId(remaining[0].id);
    }
    showNotification('Empresa removida.');
  };

  const handleSetActiveCompany = (companyId: string) => {
    setActiveCompanyId(companyId);
    const comp = companies.find((c) => c.id === companyId);
    showNotification(
      `"${comp?.tradeName || comp?.name}" definida como Empresa Ativa. O cabeçalho desta empresa será aplicado nos documentos.`
    );
  };

  const handleQuickGenerate = (templateId: string, clientId: string, companyId: string) => {
    setActiveCompanyId(companyId);
    setGeneratorPreselect({ templateId, clientId, companyId });
    setActiveTab('generator');
    showNotification('Configuração do colaborador carregada no gerador.');
  };

  return (
    <div className="min-h-screen bg-neutral-100/70 text-neutral-900 flex flex-col font-sans">
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenImportModal={() => setIsImportModalOpen(true)}
        onNewDocument={() => {
          setGeneratorPreselect({});
          setActiveTab('generator');
        }}
        totalDocumentsCount={history.length}
        clients={clients}
        expirationWarningDays={expirationWarningDays}
        onUpdateWarningDays={handleUpdateWarningDays}
        onSelectExpirationAlert={handleSelectExpirationAlert}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Ephemeral Notification Banner */}
      {notification && (
        <div className="bg-neutral-900 text-white text-xs py-2 px-6 text-center font-medium sticky top-14 z-30 flex items-center justify-center gap-2 shadow-sm transition-all no-print">
          <span>✓ {notification}</span>
        </div>
      )}

      {/* Main Workspace: Sidebar + Content */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          clients={clients}
          templates={templates}
          services={services}
          historyCount={history.length}
          activeCompany={activeCompany}
          companiesCount={companies.length}
          currentUser={currentUser}
          expirationWarningDays={expirationWarningDays}
        />

        <main className="flex-1 p-6 lg:p-8 overflow-y-auto max-w-full">
          {activeTab === 'generator' && (
            <DocumentGenerator
              templates={templates}
              clients={clients}
              onUpdateClients={setClients}
              company={activeCompany}
              companies={companies}
              onSelectCompany={handleSetActiveCompany}
              onUpdateCompany={handleUpdateCompany}
              services={services}
              onDocumentGenerated={handleDocumentGenerated}
              onOpenImportModal={() => setIsImportModalOpen(true)}
              onOpenAddCollaborator={(compId) => {
                if (compId) setActiveCompanyId(compId);
                setActiveTab('database');
              }}
              onNavigateToBatch={() => setActiveTab('batch')}
              onNavigateToDatabase={() => setActiveTab('database')}
              initialTemplateId={generatorPreselect.templateId}
              initialClientId={generatorPreselect.clientId}
            />
          )}

          {activeTab === 'batch' && (
            <BatchGenerator
              templates={templates}
              clients={clients}
              company={activeCompany}
              companies={companies}
              onUpdateCompany={handleUpdateCompany}
              services={services}
              onBatchGenerated={handleBatchGenerated}
              expirationWarningDays={expirationWarningDays}
            />
          )}

          {activeTab === 'templates' && (
            <TemplateManager
              templates={templates}
              onSaveTemplate={handleSaveTemplate}
              onOpenImportModal={() => setIsImportModalOpen(true)}
            />
          )}

          {activeTab === 'database' && (
            <DatabaseManager
              companies={companies}
              activeCompanyId={activeCompanyId}
              onSetActiveCompany={handleSetActiveCompany}
              onAddCompany={handleAddCompany}
              onUpdateCompany={handleUpdateCompany}
              onDeleteCompany={handleDeleteCompany}
              clients={clients}
              onUpdateClients={setClients}
              services={services}
              onUpdateServices={setServices}
              onQuickGenerate={handleQuickGenerate}
              expirationWarningDays={expirationWarningDays}
              initialDossierClientId={pendingDossierClientId}
              onClearInitialDossierClientId={() => setPendingDossierClientId(null)}
              onUpdateClientDocuments={handleUpdateClientDocuments}
              onNotify={showNotification}
            />
          )}

          {activeTab === 'history' && (
            <HistoryManager
              history={history}
              templates={templates}
              clients={clients}
              company={activeCompany}
              companies={companies}
              onClearHistory={() => setHistory([])}
            />
          )}

          {activeTab === 'users' && currentUser.role === 'admin' && (
            <UserManagement currentUser={currentUser} onNotify={showNotification} />
          )}
        </main>
      </div>

      {/* Import / Forward Templates Modal */}
      <TemplateImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={(tpl) => {
          handleSaveTemplate(tpl);
          setActiveTab('generator');
        }}
      />
    </div>
  );
}
