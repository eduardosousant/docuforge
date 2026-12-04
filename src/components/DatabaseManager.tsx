import React, { useState, useMemo, useEffect } from 'react';
import { 
  Database, 
  Users, 
  Building2, 
  Package, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  Download, 
  Upload, 
  Check, 
  ShieldCheck,
  Save,
  CheckCircle2,
  HardHat,
  Eye,
  FileCheck2,
  Sparkles,
  Layers,
  ArrowRight,
  Filter,
  Image as ImageIcon,
  MapPin,
  Loader2,
  AlertCircle,
  AlertTriangle,
  FolderOpen,
  X
} from 'lucide-react';
import { ClientRecord, CompanyProfile, EmployeeDocument, ServiceItem } from '../types';
import { formatCurrencyBRL } from '../utils/documentEngine';
import { CompanyLogoModal, LOGO_PRESETS } from './CompanyLogoModal';
import { fetchAddressByCep, formatCep } from '../utils/cepService';
import { CollaboratorDossierModal } from './CollaboratorDossierModal';
import { collectExpirationAlerts, getClientDocumentStats } from '../utils/documentExpiration';
import { deleteAllClientDocuments } from '../utils/apiClient';

interface DatabaseManagerProps {
  companies: CompanyProfile[];
  activeCompanyId: string;
  onSetActiveCompany: (companyId: string) => void;
  onAddCompany: (company: CompanyProfile) => void;
  onUpdateCompany: (company: CompanyProfile) => void;
  onDeleteCompany?: (companyId: string) => void;
  clients: ClientRecord[];
  onUpdateClients: (clients: ClientRecord[]) => void;
  services: ServiceItem[];
  onUpdateServices: (services: ServiceItem[]) => void;
  onQuickGenerate?: (templateId: string, clientId: string, companyId: string) => void;
  expirationWarningDays?: number;
  initialDossierClientId?: string | null;
  onClearInitialDossierClientId?: () => void;
  onUpdateClientDocuments?: (clientId: string, docs: EmployeeDocument[]) => void;
  onNotify?: (msg: string) => void;
}

export const DatabaseManager: React.FC<DatabaseManagerProps> = ({
  companies,
  activeCompanyId,
  onSetActiveCompany,
  onAddCompany,
  onUpdateCompany,
  onDeleteCompany,
  clients,
  onUpdateClients,
  services,
  onUpdateServices,
  onQuickGenerate,
  expirationWarningDays = 30,
  initialDossierClientId = null,
  onClearInitialDossierClientId,
  onUpdateClientDocuments,
  onNotify,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'companies' | 'collaborators' | 'clients' | 'services'>('companies');
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [alertFilter, setAlertFilter] = useState<'all' | 'alerts' | 'expired'>('all');
  const [dossierClientId, setDossierClientId] = useState<string | null>(null);
  const [confirmDeletePersonId, setConfirmDeletePersonId] = useState<string | null>(null);

  useEffect(() => {
    if (initialDossierClientId) {
      setActiveSubTab('collaborators');
      setDossierClientId(initialDossierClientId);
      onClearInitialDossierClientId?.();
    }
  }, [initialDossierClientId, onClearInitialDossierClientId]);
  
  // Active company object
  const activeCompany = useMemo(() => {
    return companies.find((c) => c.id === activeCompanyId) || companies[0];
  }, [companies, activeCompanyId]);

  // Company Form State (for Add or Edit)
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [companyForm, setCompanyForm] = useState<CompanyProfile>({
    id: '',
    name: '',
    tradeName: '',
    cnpj: '',
    stateRegistration: '',
    email: '',
    phone: '',
    website: '',
    address: {
      street: '',
      number: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: 'SP',
      zipCode: '',
    },
    signatureName: '',
    signatureRole: '',
    signatureDocument: '',
    bankName: '',
    bankAgency: '',
    bankAccount: '',
    pixKey: '',
    tagline: '',
    headerStyle: 'oficial',
    isDefault: false,
  });

  // Header Preview Modal State
  const [previewingCompany, setPreviewingCompany] = useState<CompanyProfile | null>(null);
  const [logoModalCompany, setLogoModalCompany] = useState<CompanyProfile | null>(null);

  // Collaborator / Client Form State
  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personForm, setPersonForm] = useState({
    companyId: activeCompanyId,
    name: '',
    tradeName: '',
    documentType: 'CPF' as 'CNPJ' | 'CPF',
    documentNumber: '',
    stateRegistration: '',
    rg: '',
    ctps: '',
    employeeCode: '',
    email: '',
    phone: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: 'MT',
    zipCode: '',
    legalRepresentative: '',
    representativeRole: '',
    representativeCpf: '',
    sector: '',
    jobRole: '',
    admissionDate: '',
    isEmployee: true,
  });

  // ViaCEP Loading and Feedback States
  const [isLoadingCompanyCep, setIsLoadingCompanyCep] = useState(false);
  const [companyCepError, setCompanyCepError] = useState<string | null>(null);
  const [companyCepSuccess, setCompanyCepSuccess] = useState<string | null>(null);

  const [isLoadingPersonCep, setIsLoadingPersonCep] = useState(false);
  const [personCepError, setPersonCepError] = useState<string | null>(null);
  const [personCepSuccess, setPersonCepSuccess] = useState<string | null>(null);

  // ViaCEP Lookup Handlers
  const handleLookupCompanyCep = async (cepToLookup?: string) => {
    const raw = cepToLookup !== undefined ? cepToLookup : companyForm.address.zipCode;
    const clean = raw.replace(/\D/g, '');
    if (clean.length !== 8) {
      setCompanyCepError('O CEP deve conter 8 dígitos numéricos.');
      return;
    }

    setIsLoadingCompanyCep(true);
    setCompanyCepError(null);
    setCompanyCepSuccess(null);

    try {
      const data = await fetchAddressByCep(clean);
      setCompanyForm((prev) => ({
        ...prev,
        address: {
          ...prev.address,
          zipCode: data.cep || formatCep(clean),
          street: data.logradouro || prev.address.street,
          neighborhood: data.bairro || prev.address.neighborhood,
          city: data.localidade || prev.address.city,
          state: data.uf || prev.address.state,
          complement: data.complemento ? (prev.address.complement ? `${prev.address.complement} (${data.complemento})` : data.complemento) : prev.address.complement,
        }
      }));
      setCompanyCepSuccess(`Endereço carregado: ${data.localidade}/${data.uf} (${data.bairro || 'Centro'})`);
    } catch (err: any) {
      setCompanyCepError(err?.message || 'Falha ao buscar CEP no ViaCEP.');
    } finally {
      setIsLoadingCompanyCep(false);
    }
  };

  const handleLookupPersonCep = async (cepToLookup?: string) => {
    const raw = cepToLookup !== undefined ? cepToLookup : personForm.zipCode;
    const clean = raw.replace(/\D/g, '');
    if (clean.length !== 8) {
      setPersonCepError('O CEP deve conter 8 dígitos numéricos.');
      return;
    }

    setIsLoadingPersonCep(true);
    setPersonCepError(null);
    setPersonCepSuccess(null);

    try {
      const data = await fetchAddressByCep(clean);
      setPersonForm((prev) => ({
        ...prev,
        zipCode: data.cep || formatCep(clean),
        street: data.logradouro || prev.street,
        neighborhood: data.bairro || prev.neighborhood,
        city: data.localidade || prev.city,
        state: data.uf || prev.state,
        complement: data.complemento ? (prev.complement ? `${prev.complement} (${data.complemento})` : data.complemento) : prev.complement,
      }));
      setPersonCepSuccess(`Endereço carregado: ${data.localidade}/${data.uf} (${data.bairro || 'Centro'})`);
    } catch (err: any) {
      setPersonCepError(err?.message || 'Falha ao buscar CEP no ViaCEP.');
    } finally {
      setIsLoadingPersonCep(false);
    }
  };

  // Alert Summary across collaborators
  const alertSummary = useMemo(
    () => collectExpirationAlerts(clients, expirationWarningDays),
    [clients, expirationWarningDays]
  );

  // Filtered Collaborators
  const collaborators = useMemo(() => {
    return clients.filter((c) => {
      const isCollab = !!c.isEmployee || c.jobRole;
      if (!isCollab) return false;
      if (companyFilter !== 'all' && c.companyId !== companyFilter) return false;
      if (alertFilter !== 'all') {
        const stats = getClientDocumentStats(c, expirationWarningDays);
        if (alertFilter === 'alerts' && !stats.hasAlerts) return false;
        if (alertFilter === 'expired' && stats.expired === 0) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.documentNumber.includes(q) ||
          (c.jobRole && c.jobRole.toLowerCase().includes(q)) ||
          (c.sector && c.sector.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [clients, companyFilter, alertFilter, expirationWarningDays, searchQuery]);

  // Filtered External Clients (Pessoa Jurídica ou terceiros para contratos/propostas)
  const externalClients = useMemo(() => {
    return clients.filter((c) => {
      const isExternal = !c.isEmployee && !c.jobRole;
      if (!isExternal) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          (c.tradeName && c.tradeName.toLowerCase().includes(q)) ||
          c.documentNumber.includes(q) ||
          c.address.city.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [clients, searchQuery]);

  // Count collaborators per company
  const collaboratorCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    companies.forEach((comp) => {
      counts[comp.id] = clients.filter((c) => c.companyId === comp.id && (c.isEmployee || c.jobRole)).length;
    });
    return counts;
  }, [companies, clients]);

  // Handle open add company
  const handleOpenAddCompany = () => {
    setEditingCompanyId(null);
    setCompanyForm({
      id: `company-${Date.now()}`,
      name: '',
      tradeName: '',
      cnpj: '',
      stateRegistration: '',
      email: '',
      phone: '',
      website: '',
      address: {
        street: '',
        number: '',
        complement: '',
        neighborhood: '',
        city: '',
        state: 'MT',
        zipCode: '',
      },
      signatureName: '',
      signatureRole: 'Diretor / Representante Legal',
      signatureDocument: '',
      bankName: 'Banco do Brasil (001)',
      bankAgency: '',
      bankAccount: '',
      pixKey: '',
      tagline: 'Consultoria e Serviços Especializados',
      headerStyle: 'oficial',
      isDefault: companies.length === 0,
    });
    setIsCompanyModalOpen(true);
  };

  // Handle open edit company
  const handleOpenEditCompany = (comp: CompanyProfile) => {
    setEditingCompanyId(comp.id);
    setCompanyForm({ ...comp });
    setIsCompanyModalOpen(true);
  };

  // Save Company Form
  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyForm.name || !companyForm.cnpj) return;

    if (editingCompanyId) {
      onUpdateCompany(companyForm);
    } else {
      const newComp: CompanyProfile = {
        ...companyForm,
        id: companyForm.id || `company-${Date.now()}`,
        createdAt: new Date().toISOString().split('T')[0],
      };
      onAddCompany(newComp);
      // If marked as active or first company, make it active
      if (companyForm.isDefault || companies.length === 0) {
        onSetActiveCompany(newComp.id);
      }
    }
    setIsCompanyModalOpen(false);
  };

  // Handle open add collaborator
  const handleOpenAddCollaborator = (preselectedCompanyId?: string) => {
    setEditingPersonId(null);
    const targetCompId = preselectedCompanyId || (companyFilter !== 'all' ? companyFilter : activeCompanyId);
    const targetComp = companies.find((c) => c.id === targetCompId) || activeCompany;

    setPersonForm({
      companyId: targetCompId,
      name: '',
      tradeName: '',
      documentType: 'CPF',
      documentNumber: '',
      stateRegistration: '',
      rg: '',
      ctps: '',
      employeeCode: `MB-00${clients.length + 10}`,
      email: '',
      phone: '',
      street: '',
      number: '',
      complement: '',
      neighborhood: '',
      city: 'Cuiabá',
      state: 'MT',
      zipCode: '',
      legalRepresentative: '',
      representativeRole: 'Colaborador',
      representativeCpf: '',
      sector: 'Operações & Monitoramento Ambiental',
      jobRole: 'Auxiliar de Produção e Monitoramento Ambiental',
      admissionDate: new Date().toLocaleDateString('pt-BR'),
      isEmployee: true,
    });
    setIsPersonModalOpen(true);
  };

  // Handle open edit collaborator/client
  const handleOpenEditPerson = (person: ClientRecord) => {
    setEditingPersonId(person.id);
    setPersonForm({
      companyId: person.companyId || activeCompanyId,
      name: person.name,
      tradeName: person.tradeName || '',
      documentType: person.documentType,
      documentNumber: person.documentNumber,
      stateRegistration: person.stateRegistration || '',
      rg: person.rg || '',
      ctps: person.ctps || '',
      employeeCode: person.employeeCode || '',
      email: person.email,
      phone: person.phone,
      street: person.address.street,
      number: person.address.number,
      complement: person.address.complement || '',
      neighborhood: person.address.neighborhood,
      city: person.address.city,
      state: person.address.state,
      zipCode: person.address.zipCode,
      legalRepresentative: person.legalRepresentative,
      representativeRole: person.representativeRole,
      representativeCpf: person.representativeCpf,
      sector: person.sector || '',
      jobRole: person.jobRole || '',
      admissionDate: person.admissionDate || '',
      isEmployee: !!person.isEmployee,
    });
    setIsPersonModalOpen(true);
  };

  // Save Person (Collaborator or Client)
  const handleSavePerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personForm.name || !personForm.documentNumber) return;

    if (editingPersonId) {
      const updated = clients.map((c) => {
        if (c.id === editingPersonId) {
          return {
            ...c,
            companyId: personForm.companyId,
            name: personForm.name,
            tradeName: personForm.tradeName,
            documentType: personForm.documentType,
            documentNumber: personForm.documentNumber,
            stateRegistration: personForm.stateRegistration,
            rg: personForm.rg,
            ctps: personForm.ctps,
            employeeCode: personForm.employeeCode,
            email: personForm.email,
            phone: personForm.phone,
            address: {
              street: personForm.street,
              number: personForm.number,
              complement: personForm.complement,
              neighborhood: personForm.neighborhood,
              city: personForm.city,
              state: personForm.state,
              zipCode: personForm.zipCode,
            },
            legalRepresentative: personForm.legalRepresentative || personForm.name,
            representativeRole: personForm.representativeRole || (personForm.isEmployee ? personForm.jobRole || 'Colaborador' : 'Representante Legal'),
            representativeCpf: personForm.representativeCpf || personForm.documentNumber,
            sector: personForm.sector,
            jobRole: personForm.jobRole,
            admissionDate: personForm.admissionDate,
            isEmployee: personForm.isEmployee,
          };
        }
        return c;
      });
      onUpdateClients(updated);
    } else {
      const newPerson: ClientRecord = {
        id: `person-${Date.now()}`,
        companyId: personForm.companyId,
        name: personForm.name,
        tradeName: personForm.tradeName,
        documentType: personForm.documentType,
        documentNumber: personForm.documentNumber,
        stateRegistration: personForm.stateRegistration,
        rg: personForm.rg,
        ctps: personForm.ctps,
        employeeCode: personForm.employeeCode,
        email: personForm.email,
        phone: personForm.phone,
        address: {
          street: personForm.street,
          number: personForm.number,
          complement: personForm.complement,
          neighborhood: personForm.neighborhood,
          city: personForm.city,
          state: personForm.state,
          zipCode: personForm.zipCode,
        },
        legalRepresentative: personForm.legalRepresentative || personForm.name,
        representativeRole: personForm.representativeRole || (personForm.isEmployee ? personForm.jobRole || 'Colaborador' : 'Representante Legal'),
        representativeCpf: personForm.representativeCpf || personForm.documentNumber,
        sector: personForm.sector,
        jobRole: personForm.jobRole,
        admissionDate: personForm.admissionDate,
        isEmployee: personForm.isEmployee,
        status: 'Ativo',
        createdAt: new Date().toISOString().split('T')[0],
      };
      onUpdateClients([newPerson, ...clients]);
    }
    setIsPersonModalOpen(false);
  };

  // Delete person (inline confirmation + cleanup server documents)
  const handleConfirmDeletePerson = async (id: string, name: string) => {
    try {
      await deleteAllClientDocuments(id);
    } catch {
      // Proceed removing record even if there were no server files
    }
    onUpdateClients(clients.filter((c) => c.id !== id));
    setConfirmDeletePersonId(null);
    onNotify?.(`Registro de "${name}" removido.`);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner explaining Company Header & Collaborators Link */}
      <div className="bg-white border border-neutral-200 rounded p-4 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase bg-neutral-900 text-white px-2 py-0.5 rounded font-bold">
              Cabeçalho Ativo
            </span>
            <span className="text-sm font-bold text-neutral-900">
              {activeCompany.name}
            </span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            CNPJ: <strong className="font-mono text-neutral-800">{activeCompany.cnpj}</strong> · {activeCompany.address.city}/{activeCompany.address.state} · {collaboratorCounts[activeCompany.id] || 0} colaboradores vinculados.
            <span className="block text-[11px] text-emerald-700 font-medium mt-0.5">
              ✓ Todos os documentos gerados utilizarão automaticamente este cabeçalho oficial institucional.
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setPreviewingCompany(activeCompany)}
            className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded transition-colors flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Ver Prévia do Cabeçalho</span>
          </button>

          <button
            onClick={handleOpenAddCompany}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Cadastrar Empresa</span>
          </button>
        </div>
      </div>

      {/* Main SubTabs */}
      <div className="border-b border-neutral-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 text-xs font-medium">
          <button
            onClick={() => setActiveSubTab('companies')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
              activeSubTab === 'companies'
                ? 'border-neutral-900 text-neutral-900 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Empresas & Cabeçalhos ({companies.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('collaborators')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
              activeSubTab === 'collaborators'
                ? 'border-neutral-900 text-neutral-900 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <HardHat className="w-4 h-4" />
            <span>Colaboradores da Empresa ({collaborators.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('clients')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
              activeSubTab === 'clients'
                ? 'border-neutral-900 text-neutral-900 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Clientes Externos ({externalClients.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('services')}
            className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
              activeSubTab === 'services'
                ? 'border-neutral-900 text-neutral-900 font-bold'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Catálogo de Serviços ({services.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: EMPRESAS & CABEÇALHOS */}
      {activeSubTab === 'companies' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                Empresas Emissoras Cadastradas
              </h3>
              <p className="text-xs text-neutral-500">
                Cada empresa possui seu próprio cabeçalho institucional oficial e sua própria equipe de colaboradores.
              </p>
            </div>

            <button
              onClick={handleOpenAddCompany}
              className="px-3 py-1.5 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Empresa</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {companies.map((comp) => {
              const isActive = comp.id === activeCompanyId;
              const collabCount = collaboratorCounts[comp.id] || 0;

              return (
                <div
                  key={comp.id}
                  className={`bg-white border rounded p-5 space-y-4 transition-all ${
                    isActive ? 'border-neutral-900 ring-2 ring-neutral-900/10 shadow-sm' : 'border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  {/* Company Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div 
                        onClick={() => setLogoModalCompany(comp)}
                        className="w-12 h-12 bg-white border border-neutral-300 rounded flex items-center justify-center font-bold text-base font-mono shrink-0 p-1 cursor-pointer hover:border-neutral-900 group/logo relative shadow-2xs"
                        title="Clique para alterar ou incluir logotipo desta empresa"
                      >
                        {comp.logoUrl ? (
                          <img src={comp.logoUrl} alt={comp.name} className="w-full h-full object-contain rounded" />
                        ) : (
                          <span className="w-full h-full bg-neutral-900 text-white rounded flex items-center justify-center">
                            {comp.name.charAt(0)}
                          </span>
                        )}
                        <span className="opacity-0 group-hover/logo:opacity-100 absolute -bottom-2 bg-neutral-900 text-white text-[9px] px-1 py-0.2 rounded font-medium shadow-xs transition-opacity">
                          Logo
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-black text-neutral-900 uppercase">
                            {comp.name}
                          </h4>
                          {isActive && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Empresa Ativa
                            </span>
                          )}
                        </div>
                        {comp.tradeName && comp.tradeName !== comp.name && (
                          <p className="text-[11px] text-neutral-500 font-medium">
                            {comp.tradeName}
                          </p>
                        )}
                        {comp.tagline && (
                          <p className="text-[10px] text-neutral-400 italic">
                            "{comp.tagline}"
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Company Details Grid */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-neutral-100 text-neutral-600">
                    <div>
                      <span className="text-[10px] text-neutral-400 block">CNPJ & Insc. Estadual</span>
                      <strong className="font-mono text-neutral-900">{comp.cnpj}</strong>
                      <span className="block text-[10px] text-neutral-500">IE: {comp.stateRegistration}</span>
                    </div>

                    <div>
                      <span className="text-[10px] text-neutral-400 block">Localização</span>
                      <span className="font-medium text-neutral-900">
                        {comp.address.city}/{comp.address.state}
                      </span>
                      <span className="block text-[10px] text-neutral-500 truncate">
                        {comp.address.street}, {comp.address.number}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-neutral-400 block">Signatário Oficial</span>
                      <span className="font-medium text-neutral-900">{comp.signatureName}</span>
                      <span className="block text-[10px] text-neutral-500">{comp.signatureRole}</span>
                    </div>

                    <div>
                      <span className="text-[10px] text-neutral-400 block">Colaboradores Vinculados</span>
                      <span className="font-bold text-neutral-900 font-mono text-xs">
                        {collabCount} {collabCount === 1 ? 'colaborador' : 'colaboradores'}
                      </span>
                      <span className="block text-[10px] text-neutral-500">Prontos para Ficha de EPI</span>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-100 text-xs">
                    <div className="flex items-center gap-1.5">
                      {!isActive && (
                        <button
                          onClick={() => onSetActiveCompany(comp.id)}
                          className="px-2.5 py-1 text-xs font-semibold text-neutral-900 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors"
                        >
                          Definir como Ativa
                        </button>
                      )}
                      
                      <button
                        onClick={() => setPreviewingCompany(comp)}
                        className="px-2.5 py-1 text-xs font-medium text-neutral-600 hover:text-neutral-900 bg-white hover:bg-neutral-50 border border-neutral-200 rounded transition-colors flex items-center gap-1"
                        title="Ver como o cabeçalho desta empresa aparece na folha A4"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Ver Cabeçalho</span>
                      </button>

                      <button
                        onClick={() => setLogoModalCompany(comp)}
                        className="px-2.5 py-1 text-xs font-semibold text-neutral-800 bg-white hover:bg-neutral-50 border border-neutral-300 rounded transition-colors flex items-center gap-1 shadow-2xs"
                        title="Alterar ou incluir logotipo no cabeçalho desta empresa"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-neutral-700" />
                        <span>{comp.logoUrl ? 'Logotipo' : '+ Logotipo'}</span>
                        {comp.logoUrl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenAddCollaborator(comp.id)}
                        className="px-2.5 py-1 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Cadastrar Colaborador</span>
                      </button>

                      <button
                        onClick={() => handleOpenEditCompany(comp)}
                        className="p-1 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-colors"
                        title="Editar dados da empresa"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: COLABORADORES DA EMPRESA */}
      {activeSubTab === 'collaborators' && (
        <div className="space-y-4">
          {/* Expiration Alerts Summary Banner */}
          {alertSummary.totalAlerts > 0 && (
            <div
              className={`border rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                alertSummary.expiredCount > 0
                  ? 'bg-red-50/70 border-red-200 text-red-900'
                  : 'bg-amber-50/70 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {alertSummary.expiredCount > 0 ? (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>
                  <strong>Controle de Validades ({expirationWarningDays} dias):</strong>{' '}
                  {alertSummary.expiredCount > 0 && (
                    <span className="font-semibold text-red-700">
                      {alertSummary.expiredCount} documento(s) vencido(s)
                    </span>
                  )}
                  {alertSummary.expiredCount > 0 && alertSummary.expiringSoonCount > 0 && ' · '}
                  {alertSummary.expiringSoonCount > 0 && (
                    <span className="font-semibold text-amber-800">
                      {alertSummary.expiringSoonCount} próximo(s) do vencimento
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAlertFilter(alertFilter === 'alerts' ? 'all' : 'alerts')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-neutral-300 rounded hover:bg-neutral-50 cursor-pointer"
                >
                  {alertFilter === 'alerts' ? 'Mostrar Todos' : 'Filtrar com Alertas'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar colaborador por nome, CPF ou função..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-300 rounded focus:outline-neutral-900"
                />
              </div>

              {/* Company Filter */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-neutral-500 text-[11px] whitespace-nowrap">Empresa:</span>
                <select
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  className="bg-white border border-neutral-300 rounded px-2.5 py-1.5 text-xs focus:outline-neutral-900"
                >
                  <option value="all">Todas as Empresas</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expiration Status Segmented Filter */}
              <div className="inline-flex items-center rounded border border-neutral-300 bg-white overflow-hidden text-[11px]">
                <button
                  type="button"
                  onClick={() => setAlertFilter('all')}
                  className={`px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                    alertFilter === 'all' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setAlertFilter('alerts')}
                  className={`px-2.5 py-1.5 font-medium border-l border-neutral-200 transition-colors cursor-pointer ${
                    alertFilter === 'alerts' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  Com Alertas
                </button>
                <button
                  type="button"
                  onClick={() => setAlertFilter('expired')}
                  className={`px-2.5 py-1.5 font-medium border-l border-neutral-200 transition-colors cursor-pointer ${
                    alertFilter === 'expired' ? 'bg-neutral-900 text-white' : 'text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  Vencidos
                </button>
              </div>
            </div>

            <button
              onClick={() => handleOpenAddCollaborator()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center justify-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Colaborador</span>
            </button>
          </div>

          {/* Collaborators Table */}
          <div className="bg-white border border-neutral-200 rounded overflow-x-auto text-xs shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-neutral-50 text-neutral-700 font-semibold border-b border-neutral-200 text-[11px]">
                  <th className="p-3 w-44">Colaborador</th>
                  <th className="p-3 w-36">Empresa Empregadora</th>
                  <th className="p-3">Cargo / Função &amp; Setor</th>
                  <th className="p-3 w-32">Documentos (CPF / RG)</th>
                  <th className="p-3 w-36">Dossiê &amp; Validades</th>
                  <th className="p-3 text-right w-56">Ações Rápidas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {collaborators.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-neutral-400">
                      Nenhum colaborador encontrado com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  collaborators.map((worker) => {
                    const workerCompany = companies.find((c) => c.id === worker.companyId) || activeCompany;
                    const docStats = getClientDocumentStats(worker, expirationWarningDays);

                    return (
                      <tr key={worker.id} className="hover:bg-neutral-50/50">
                        {/* Worker Name & Code */}
                        <td className="p-3">
                          <span className="font-bold text-neutral-900 block uppercase">
                            {worker.name}
                          </span>
                          <span className="font-mono text-[10px] text-neutral-500">
                            Matrícula: {worker.employeeCode || `MB-${worker.id.slice(-4).toUpperCase()}`}
                          </span>
                        </td>

                        {/* Linked Company */}
                        <td className="p-3">
                          <span className="text-[11px] font-bold text-neutral-900 block truncate max-w-[160px]" title={workerCompany.name}>
                            {workerCompany.tradeName || workerCompany.name}
                          </span>
                          <span className="font-mono text-[10px] text-neutral-500">
                            {workerCompany.cnpj}
                          </span>
                        </td>

                        {/* Job Role & Sector */}
                        <td className="p-3">
                          <span className="font-semibold text-neutral-900 block uppercase text-[11px]">
                            {worker.jobRole || 'Auxiliar Operacional'}
                          </span>
                          <span className="text-[10px] text-neutral-500 block">
                            Setor: {worker.sector || 'Operações'} · Adm: {worker.admissionDate || '23/03/2026'}
                          </span>
                        </td>

                        {/* CPF & RG */}
                        <td className="p-3 font-mono text-[11px]">
                          <span className="text-neutral-900 block">{worker.documentNumber}</span>
                          <span className="text-neutral-500 text-[10px] block">
                            RG: {worker.rg || worker.stateRegistration || 'SSP/MT'}
                          </span>
                        </td>

                        {/* Dossier & Validity Summary */}
                        <td className="p-3 text-[11px]">
                          <div className="font-mono text-neutral-800 font-medium tabular-nums">
                            {docStats.totalDocs} doc(s) · {docStats.attachedFiles} arq.
                          </div>
                          {docStats.expired > 0 ? (
                            <span className="text-[10px] font-semibold text-red-600 block">
                              {docStats.expired} vencido(s)
                              {docStats.expiringSoon > 0 ? ` · ${docStats.expiringSoon} a vencer` : ''}
                            </span>
                          ) : docStats.expiringSoon > 0 ? (
                            <span className="text-[10px] font-semibold text-amber-600 block">
                              {docStats.expiringSoon} a vencer
                            </span>
                          ) : docStats.totalDocs > 0 ? (
                            <span className="text-[10px] font-medium text-emerald-700 block">
                              Em dia
                            </span>
                          ) : (
                            <span className="text-[10px] text-neutral-400 block">
                              Sem anexos
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDossierClientId(worker.id)}
                              className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                                docStats.expired > 0
                                  ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                                  : docStats.expiringSoon > 0
                                    ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                    : 'text-neutral-900 bg-white border-neutral-300 hover:bg-neutral-100'
                              }`}
                              title="Abrir Dossiê de Documentos Pessoais, Vacinas, ASO e Exportação .ZIP"
                            >
                              <FolderOpen className="w-3 h-3" />
                              <span>Dossiê</span>
                            </button>

                            {onQuickGenerate && (
                              <button
                                onClick={() => onQuickGenerate('tpl-ficha-epi', worker.id, workerCompany.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-neutral-900 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded transition-colors whitespace-nowrap cursor-pointer"
                                title="Gerar Ficha de EPI para este colaborador"
                              >
                                Ficha EPI
                              </button>
                            )}

                            <button
                              onClick={() => handleOpenEditPerson(worker)}
                              className="p-1 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded cursor-pointer"
                              title="Editar colaborador"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            {confirmDeletePersonId === worker.id ? (
                              <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeletePerson(worker.id, worker.name)}
                                  className="p-0.5 text-red-700 hover:text-red-900 cursor-pointer"
                                  title="Confirmar exclusão"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePersonId(null)}
                                  className="p-0.5 text-neutral-500 hover:text-neutral-800 cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmDeletePersonId(worker.id)}
                                className="p-1 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Excluir colaborador"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CLIENTES EXTERNOS */}
      {activeSubTab === 'clients' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-neutral-400" />
              <input
                type="text"
                placeholder="Buscar clientes por Razão Social ou CNPJ..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-300 rounded focus:outline-neutral-900"
              />
            </div>

            <button
              onClick={() => {
                setEditingPersonId(null);
                setPersonForm({
                  companyId: activeCompanyId,
                  name: '',
                  tradeName: '',
                  documentType: 'CNPJ',
                  documentNumber: '',
                  stateRegistration: '',
                  rg: '',
                  ctps: '',
                  employeeCode: '',
                  email: '',
                  phone: '',
                  street: '',
                  number: '',
                  complement: '',
                  neighborhood: '',
                  city: 'São Paulo',
                  state: 'SP',
                  zipCode: '',
                  legalRepresentative: '',
                  representativeRole: 'Diretor / Representante Legal',
                  representativeCpf: '',
                  sector: '',
                  jobRole: '',
                  admissionDate: '',
                  isEmployee: false,
                });
                setIsPersonModalOpen(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Cliente Externo</span>
            </button>
          </div>

          <div className="bg-white border border-neutral-200 rounded overflow-hidden text-xs shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-neutral-50 text-neutral-700 font-semibold border-b border-neutral-200 text-[11px]">
                  <th className="p-3">Razão Social / Nome</th>
                  <th className="p-3 w-40">Documento (CNPJ/CPF)</th>
                  <th className="p-3 w-40">Cidade / UF</th>
                  <th className="p-3 w-48">Representante Legal</th>
                  <th className="p-3 text-right w-24">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {externalClients.map((cli) => (
                  <tr key={cli.id} className="hover:bg-neutral-50/50">
                    <td className="p-3">
                      <span className="font-bold text-neutral-900 block">{cli.name}</span>
                      {cli.tradeName && <span className="text-[11px] text-neutral-500 block">{cli.tradeName}</span>}
                    </td>
                    <td className="p-3 font-mono text-neutral-700">{cli.documentNumber}</td>
                    <td className="p-3 text-neutral-600">{cli.address.city}/{cli.address.state}</td>
                    <td className="p-3">
                      <span className="font-medium text-neutral-900 block">{cli.legalRepresentative}</span>
                      <span className="text-[10px] text-neutral-500 block">{cli.representativeRole}</span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditPerson(cli)}
                          className="p-1 text-neutral-500 hover:text-neutral-900 rounded"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeletePersonId === cli.id ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeletePerson(cli.id, cli.name)}
                              className="p-0.5 text-red-700 hover:text-red-900 cursor-pointer"
                              title="Confirmar exclusão"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePersonId(null)}
                              className="p-0.5 text-neutral-500 hover:text-neutral-800 cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeletePersonId(cli.id)}
                            className="p-1 text-neutral-400 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SERVICES */}
      {activeSubTab === 'services' && (
        <div className="bg-white border border-neutral-200 rounded overflow-hidden text-xs shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 text-neutral-700 font-semibold border-b border-neutral-200 text-[11px]">
                <th className="p-3 w-28">Código</th>
                <th className="p-3">Nome do Serviço / Produto</th>
                <th className="p-3">Categoria</th>
                <th className="p-3 text-center w-20">Unidade</th>
                <th className="p-3 text-right w-36">Preço Unitário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {services.map((srv) => (
                <tr key={srv.id} className="hover:bg-neutral-50/50">
                  <td className="p-3 font-mono text-[11px] text-neutral-600 font-semibold">
                    {srv.code}
                  </td>
                  <td className="p-3">
                    <span className="font-bold text-neutral-900 block">{srv.name}</span>
                    <span className="text-[11px] text-neutral-500 block">{srv.description}</span>
                  </td>
                  <td className="p-3 text-neutral-600">{srv.category}</td>
                  <td className="p-3 text-center text-neutral-600 font-mono">{srv.unit}</td>
                  <td className="p-3 text-right font-mono tabular-nums font-bold text-neutral-900">
                    {formatCurrencyBRL(srv.unitPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: CADASTRO / EDIÇÃO DE EMPRESA */}
      {isCompanyModalOpen && (
        <div className="fixed inset-0 bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg border border-neutral-300 shadow-xl max-w-3xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  {editingCompanyId ? 'Editar Empresa & Cabeçalho' : 'Cadastrar Nova Empresa Emissora'}
                </h3>
                <p className="text-xs text-neutral-500">
                  Os dados informados abaixo compõem o cabeçalho oficial e o rodapé de todos os documentos gerados.
                </p>
              </div>
              <button
                onClick={() => setIsCompanyModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-900 text-xs font-semibold"
              >
                ✕ Fechar
              </button>
            </div>

            <form onSubmit={handleSaveCompany} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1 md:col-span-2">
                  <label className="font-semibold text-neutral-700">Razão Social Oficial (Nome Jurídico) *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: M BROS CONSULTORIA E SERVIÇOS AMBIENTAIS LTDA"
                    value={companyForm.name}
                    onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 uppercase font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Nome Fantasia / Marca</label>
                  <input
                    type="text"
                    placeholder="Ex: M Bros Consultoria Ambiental"
                    value={companyForm.tradeName}
                    onChange={(e) => setCompanyForm({ ...companyForm, tradeName: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Slogan / Tagline do Cabeçalho</label>
                  <input
                    type="text"
                    placeholder="Ex: Consultoria Ambiental & Segurança Ocupacional"
                    value={companyForm.tagline || ''}
                    onChange={(e) => setCompanyForm({ ...companyForm, tagline: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                {/* Logotipo no Cabeçalho Oficial */}
                <div className="md:col-span-2 p-3.5 bg-neutral-50 border border-neutral-200 rounded space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      <ImageIcon className="w-3.5 h-3.5 text-neutral-700" />
                      Logotipo no Cabeçalho Oficial da Empresa
                    </span>
                    {companyForm.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setCompanyForm({ ...companyForm, logoUrl: undefined })}
                        className="text-red-600 hover:text-red-700 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remover Logotipo</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                    {/* Preview Box */}
                    <div className="p-2 bg-white border border-neutral-200 rounded flex items-center justify-center min-h-[64px]">
                      {companyForm.logoUrl ? (
                        <img src={companyForm.logoUrl} alt="Logo" className="max-h-12 max-w-full object-contain" />
                      ) : (
                        <div className="w-10 h-10 bg-neutral-900 text-white rounded flex items-center justify-center font-bold text-sm">
                          {companyForm.name ? companyForm.name.charAt(0) : '?'}
                        </div>
                      )}
                    </div>

                    {/* Upload & Presets */}
                    <div className="sm:col-span-3 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="px-3 py-1.5 bg-white border border-neutral-300 hover:border-neutral-900 text-neutral-800 rounded text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors shadow-2xs">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Selecionar Imagem do Computador</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                const reader = new FileReader();
                                reader.onload = (evt) => {
                                  if (evt.target?.result) {
                                    setCompanyForm({ ...companyForm, logoUrl: evt.target.result as string });
                                  }
                                };
                                reader.readAsDataURL(f);
                              }
                            }}
                          />
                        </label>
                        <span className="text-[11px] text-neutral-500">ou selecione um modelo pronto:</span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {LOGO_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setCompanyForm({ ...companyForm, logoUrl: p.dataUri })}
                            className={`px-2 py-1 text-[10px] rounded border font-semibold transition-colors ${
                              companyForm.logoUrl === p.dataUri
                                ? 'bg-neutral-900 text-white border-neutral-900'
                                : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                            }`}
                          >
                            {p.title.split(' ')[0]} {p.title.split(' ')[1] || ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">CNPJ *</label>
                  <input
                    type="text"
                    required
                    placeholder="00.000.000/0001-00"
                    value={companyForm.cnpj}
                    onChange={(e) => setCompanyForm({ ...companyForm, cnpj: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Inscrição Estadual (IE)</label>
                  <input
                    type="text"
                    placeholder="13.590.281-9 ou Isento"
                    value={companyForm.stateRegistration}
                    onChange={(e) => setCompanyForm({ ...companyForm, stateRegistration: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Telefone de Contato</label>
                  <input
                    type="text"
                    placeholder="(00) 0000-0000"
                    value={companyForm.phone}
                    onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">E-mail Corporativo</label>
                  <input
                    type="email"
                    placeholder="contato@empresa.com.br"
                    value={companyForm.email}
                    onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                {/* Address with ViaCEP */}
                <div className="md:col-span-2 pt-2 border-t border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-neutral-900" />
                      <span>Endereço da Sede da Empresa</span>
                    </span>
                    <span className="text-[10px] text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 font-medium">
                      ViaCEP Integrado
                    </span>
                  </div>

                  {/* CEP Input with search button */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-neutral-700 text-xs">CEP</label>
                      <span className="text-[10px] text-neutral-500">Digite 8 dígitos para preenchimento automático</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="00000-000"
                        value={companyForm.address.zipCode}
                        maxLength={9}
                        onChange={(e) => {
                          const formatted = formatCep(e.target.value);
                          setCompanyForm({ ...companyForm, address: { ...companyForm.address, zipCode: formatted } });
                          if (formatted.replace(/\D/g, '').length === 8) {
                            handleLookupCompanyCep(formatted);
                          }
                        }}
                        onBlur={() => {
                          if (companyForm.address.zipCode.replace(/\D/g, '').length === 8) {
                            handleLookupCompanyCep();
                          }
                        }}
                        className="w-48 border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleLookupCompanyCep()}
                        disabled={isLoadingCompanyCep || companyForm.address.zipCode.replace(/\D/g, '').length !== 8}
                        className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-300 text-white rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {isLoadingCompanyCep ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Consultando...</span>
                          </>
                        ) : (
                          <>
                            <Search className="w-3.5 h-3.5" />
                            <span>Buscar no ViaCEP</span>
                          </>
                        )}
                      </button>
                    </div>
                    {companyCepSuccess && (
                      <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{companyCepSuccess}</span>
                      </p>
                    )}
                    {companyCepError && (
                      <p className="text-[11px] text-red-600 font-medium flex items-center gap-1 mt-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{companyCepError}</span>
                      </p>
                    )}
                  </div>

                  {/* Logradouro e Número */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Logradouro (Rua / Avenida)</label>
                      <input
                        type="text"
                        placeholder="Rua / Avenida"
                        value={companyForm.address.street}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: { ...companyForm.address, street: e.target.value } })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Número</label>
                      <input
                        type="text"
                        placeholder="Número ou S/N"
                        value={companyForm.address.number}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: { ...companyForm.address, number: e.target.value } })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                  </div>

                  {/* Bairro e Complemento */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Bairro</label>
                      <input
                        type="text"
                        placeholder="Bairro (ex: Centro Sul)"
                        value={companyForm.address.neighborhood}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: { ...companyForm.address, neighborhood: e.target.value } })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Complemento / Sala / Lote</label>
                      <input
                        type="text"
                        placeholder="Ex: Sala 402, LT 04 QD (opcional)"
                        value={companyForm.address.complement || ''}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: { ...companyForm.address, complement: e.target.value } })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                  </div>

                  {/* Cidade e UF */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Cidade</label>
                      <input
                        type="text"
                        placeholder="Cidade"
                        value={companyForm.address.city}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: { ...companyForm.address, city: e.target.value } })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">UF</label>
                      <input
                        type="text"
                        placeholder="UF"
                        maxLength={2}
                        value={companyForm.address.state}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: { ...companyForm.address, state: e.target.value.toUpperCase() } })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 uppercase font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Signer */}
                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Signatário Oficial (Nome do Representante)</label>
                  <input
                    type="text"
                    placeholder="Ex: Eng. Marcus Vinícius Bros"
                    value={companyForm.signatureName}
                    onChange={(e) => setCompanyForm({ ...companyForm, signatureName: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-neutral-700">Cargo & CPF / Registro do Signatário</label>
                    <span className="text-[10px] text-amber-800 bg-amber-100 font-mono px-1.5 py-0.2 rounded">
                      empresa_signatario_doc
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Cargo (ex: SÓCIO-ADMINISTRADOR)"
                      value={companyForm.signatureRole}
                      onChange={(e) => setCompanyForm({ ...companyForm, signatureRole: e.target.value })}
                      className="border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                    <input
                      type="text"
                      placeholder="CPF do Signatário (ex: 015.661.571-10)"
                      value={companyForm.signatureDocument}
                      onChange={(e) => setCompanyForm({ ...companyForm, signatureDocument: e.target.value })}
                      className="border-2 border-amber-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono font-bold"
                      title="Preenche a tag CPF n.º [A PREENCHER: empresa_signatario_doc] nos contratos"
                    />
                  </div>
                  <p className="text-[10px] text-neutral-500">
                    O CPF do Signatário preenche automaticamente o campo <code>CPF n.º [A PREENCHER: empresa_signatario_doc]</code> na qualificação de todos os contratos.
                  </p>
                </div>
              </div>

              {/* Set as active immediately checkbox */}
              <div className="p-3 bg-neutral-50 border border-neutral-200 rounded flex items-center gap-2">
                <input
                  type="checkbox"
                  id="setDefaultCompanyCheckbox"
                  checked={companyForm.isDefault}
                  onChange={(e) => setCompanyForm({ ...companyForm, isDefault: e.target.checked })}
                  className="rounded border-neutral-300 text-neutral-900 focus:ring-0"
                />
                <label htmlFor="setDefaultCompanyCheckbox" className="font-semibold text-neutral-800 text-xs cursor-pointer">
                  Definir esta empresa como a Empresa Ativa para a emissão de todos os documentos imediatamente
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsCompanyModalOpen(false)}
                  className="px-4 py-2 text-xs text-neutral-600 hover:text-neutral-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Empresa</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CADASTRO / EDIÇÃO DE COLABORADOR OU CLIENTE */}
      {isPersonModalOpen && (
        <div className="fixed inset-0 bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg border border-neutral-300 shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  {editingPersonId
                    ? personForm.isEmployee ? 'Editar Colaborador da Empresa' : 'Editar Cliente'
                    : personForm.isEmployee ? 'Cadastrar Novo Colaborador na Empresa' : 'Cadastrar Novo Cliente'}
                </h3>
                <p className="text-xs text-neutral-500">
                  {personForm.isEmployee
                    ? 'O colaborador fica vinculado à empresa e seu nome, cargo e setor serão integrados na Ficha de EPI e NRs.'
                    : 'Dados cadastrais do cliente ou parceiro contratual.'}
                </p>
              </div>
              <button
                onClick={() => setIsPersonModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-900 text-xs font-semibold"
              >
                ✕ Fechar
              </button>
            </div>

            <form onSubmit={handleSavePerson} className="space-y-4 text-xs">
              {/* Select Company */}
              <div className="space-y-1 p-3 bg-neutral-50 border border-neutral-200 rounded">
                <label className="font-bold text-neutral-900 block">
                  Empresa Empregadora Vinculada *
                </label>
                <p className="text-[11px] text-neutral-500 mb-2">
                  O cabeçalho desta empresa será aplicado nos documentos deste colaborador.
                </p>
                <select
                  value={personForm.companyId}
                  onChange={(e) => setPersonForm({ ...personForm, companyId: e.target.value })}
                  className="w-full border border-neutral-300 rounded p-2 text-xs bg-white font-semibold text-neutral-900 focus:outline-neutral-900"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (CNPJ: {c.cnpj})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1 md:col-span-2">
                  <label className="font-semibold text-neutral-700">Nome Completo do Colaborador *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: KAIQUE SOUZA DE MAGALHÃES"
                    value={personForm.name}
                    onChange={(e) => setPersonForm({ ...personForm, name: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 uppercase font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">CPF do Colaborador *</label>
                  <input
                    type="text"
                    required
                    placeholder="000.000.000-00"
                    value={personForm.documentNumber}
                    onChange={(e) => setPersonForm({ ...personForm, documentNumber: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">RG / Órgão Emissor</label>
                  <input
                    type="text"
                    placeholder="Ex: 2.490.812 SSP/MT"
                    value={personForm.rg}
                    onChange={(e) => setPersonForm({ ...personForm, rg: e.target.value, stateRegistration: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">CTPS e Série</label>
                  <input
                    type="text"
                    placeholder="Ex: 489123 Série 0040-MT"
                    value={personForm.ctps}
                    onChange={(e) => setPersonForm({ ...personForm, ctps: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Matrícula / Registro Interno</label>
                  <input
                    type="text"
                    placeholder="Ex: MB-0014"
                    value={personForm.employeeCode}
                    onChange={(e) => setPersonForm({ ...personForm, employeeCode: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono uppercase"
                  />
                </div>

                <div className="space-y-1 md:col-span-2">
                  <label className="font-semibold text-neutral-700">Função / Cargo Oficial *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: AUXILIAR DE PRODUÇÃO E MONITORAMENTO AMBIENTAL"
                    value={personForm.jobRole}
                    onChange={(e) => setPersonForm({ ...personForm, jobRole: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 uppercase font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Setor / Departamento</label>
                  <input
                    type="text"
                    placeholder="Ex: Operações & Monitoramento Ambiental"
                    value={personForm.sector}
                    onChange={(e) => setPersonForm({ ...personForm, sector: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Data de Admissão</label>
                  <input
                    type="text"
                    placeholder="DD/MM/AAAA"
                    value={personForm.admissionDate}
                    onChange={(e) => setPersonForm({ ...personForm, admissionDate: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="(00) 00000-0000"
                    value={personForm.phone}
                    onChange={(e) => setPersonForm({ ...personForm, phone: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                  />
                </div>

                {/* Endereço Residencial do Colaborador / Pessoa Física com ViaCEP */}
                <div className="md:col-span-2 pt-3 border-t border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-neutral-900" />
                      <span>Endereço Residencial do Colaborador / Cliente</span>
                    </span>
                    <span className="text-[10px] text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 font-medium">
                      ViaCEP Integrado
                    </span>
                  </div>

                  {/* CEP Input with search button */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-neutral-700 text-xs">CEP Residencial</label>
                      <span className="text-[10px] text-neutral-500">Digite 8 dígitos para preenchimento automático</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="00000-000"
                        value={personForm.zipCode}
                        maxLength={9}
                        onChange={(e) => {
                          const formatted = formatCep(e.target.value);
                          setPersonForm({ ...personForm, zipCode: formatted });
                          if (formatted.replace(/\D/g, '').length === 8) {
                            handleLookupPersonCep(formatted);
                          }
                        }}
                        onBlur={() => {
                          if (personForm.zipCode.replace(/\D/g, '').length === 8) {
                            handleLookupPersonCep();
                          }
                        }}
                        className="w-48 border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleLookupPersonCep()}
                        disabled={isLoadingPersonCep || personForm.zipCode.replace(/\D/g, '').length !== 8}
                        className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-300 text-white rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {isLoadingPersonCep ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Consultando...</span>
                          </>
                        ) : (
                          <>
                            <Search className="w-3.5 h-3.5" />
                            <span>Buscar no ViaCEP</span>
                          </>
                        )}
                      </button>
                    </div>
                    {personCepSuccess && (
                      <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{personCepSuccess}</span>
                      </p>
                    )}
                    {personCepError && (
                      <p className="text-[11px] text-red-600 font-medium flex items-center gap-1 mt-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{personCepError}</span>
                      </p>
                    )}
                  </div>

                  {/* Rua e Número */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Rua / Logradouro</label>
                      <input
                        type="text"
                        placeholder="Ex: Rua 4 ou R Carlos de Castilho"
                        value={personForm.street}
                        onChange={(e) => setPersonForm({ ...personForm, street: e.target.value })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Número</label>
                      <input
                        type="text"
                        placeholder="588 ou S/N"
                        value={personForm.number}
                        onChange={(e) => setPersonForm({ ...personForm, number: e.target.value })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                  </div>

                  {/* Bairro e Complemento */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Bairro</label>
                      <input
                        type="text"
                        placeholder="Ex: Centro Sul ou Osmar Cabral"
                        value={personForm.neighborhood}
                        onChange={(e) => setPersonForm({ ...personForm, neighborhood: e.target.value })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Complemento / Quadra / Lote</label>
                      <input
                        type="text"
                        placeholder="Ex: QUADRA 04, LT 04 QD (opcional)"
                        value={personForm.complement}
                        onChange={(e) => setPersonForm({ ...personForm, complement: e.target.value })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                  </div>

                  {/* Cidade e UF */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">Cidade</label>
                      <input
                        type="text"
                        placeholder="Cidade"
                        value={personForm.city}
                        onChange={(e) => setPersonForm({ ...personForm, city: e.target.value })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700 text-xs">UF</label>
                      <input
                        type="text"
                        placeholder="UF"
                        maxLength={2}
                        value={personForm.state}
                        onChange={(e) => setPersonForm({ ...personForm, state: e.target.value.toUpperCase() })}
                        className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 uppercase font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setIsPersonModalOpen(false)}
                  className="px-4 py-2 text-xs text-neutral-600 hover:text-neutral-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Colaborador</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRÉVIA OFICIAL DO CABEÇALHO DA FOLHA A4 */}
      {previewingCompany && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg border border-neutral-300 shadow-2xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  Prévia Oficial do Cabeçalho A4
                </h3>
                <p className="text-xs text-neutral-500">
                  Assim é como o cabeçalho de <strong>{previewingCompany.name}</strong> será impresso no topo de todos os documentos gerados.
                </p>
              </div>
              <button
                onClick={() => setPreviewingCompany(null)}
                className="text-neutral-400 hover:text-neutral-900 text-xs font-semibold"
              >
                ✕ Fechar
              </button>
            </div>

            {/* Simulated A4 Paper Top */}
            <div className="bg-neutral-100 p-6 rounded border border-neutral-200 flex justify-center">
              <div className="bg-white p-8 rounded shadow-md border border-neutral-300 w-full max-w-[700px]">
                <header className="pb-4 border-b-2 border-neutral-900 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 bg-neutral-900 text-white rounded flex items-center justify-center font-bold text-xl font-mono shrink-0 shadow-xs">
                      {previewingCompany.name.charAt(0)}
                    </div>
                    <div>
                      <h2 className="text-sm font-black tracking-tight text-neutral-900 uppercase">
                        {previewingCompany.name}
                      </h2>
                      {previewingCompany.tagline && (
                        <p className="text-[10px] text-neutral-600 font-medium italic mt-0.5">
                          {previewingCompany.tagline}
                        </p>
                      )}
                      <p className="text-[11px] text-neutral-700 font-medium mt-1">
                        CNPJ: <span className="font-mono font-bold text-neutral-900">{previewingCompany.cnpj}</span>
                        <span className="mx-1.5 text-neutral-300">·</span>
                        Insc. Estadual: <span className="font-mono">{previewingCompany.stateRegistration}</span>
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {previewingCompany.address.street}, {previewingCompany.address.number} · {previewingCompany.address.city}/{previewingCompany.address.state} · CEP {previewingCompany.address.zipCode}
                      </p>
                    </div>
                  </div>

                  <div className="text-right text-xs space-y-1 shrink-0 pl-3 border-l-2 border-neutral-200 min-w-[130px]">
                    <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-bold block">
                      Controle Documental
                    </span>
                    <p className="font-mono font-extrabold text-neutral-900 text-xs">
                      DOC-2026-9412
                    </p>
                    <div className="text-[10px] text-neutral-500 space-y-0.5">
                      <p>{previewingCompany.phone}</p>
                      <p className="truncate max-w-[140px]">{previewingCompany.email}</p>
                    </div>
                  </div>
                </header>

                <div className="mt-6 pt-4 text-center text-neutral-400 text-xs italic border-t border-dashed border-neutral-200">
                  [ Corpo do documento com texto formatado, normas NR-01 / NR-06 e dados dos colaboradores ]
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-neutral-500">
                Signatário: <strong>{previewingCompany.signatureName}</strong> ({previewingCompany.signatureRole})
              </span>

              <div className="flex gap-2">
                {previewingCompany.id !== activeCompanyId && (
                  <button
                    onClick={() => {
                      onSetActiveCompany(previewingCompany.id);
                      setPreviewingCompany(null);
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors"
                  >
                    Tornar Empresa Ativa
                  </button>
                )}
                <button
                  onClick={() => setPreviewingCompany(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Company Logo Customization Modal */}
      {logoModalCompany && (
        <CompanyLogoModal
          isOpen={!!logoModalCompany}
          onClose={() => setLogoModalCompany(null)}
          company={logoModalCompany}
          onUpdateCompany={(updated) => {
            onUpdateCompany(updated);
            setLogoModalCompany(null);
          }}
        />
      )}

      {/* Collaborator Dossier & Attachments Modal */}
      {dossierClientId && (() => {
        const targetClient = clients.find((c) => c.id === dossierClientId);
        if (!targetClient) return null;
        const workerCompany =
          companies.find((c) => c.id === targetClient.companyId) || activeCompany;
        return (
          <CollaboratorDossierModal
            client={targetClient}
            companyName={workerCompany.name}
            warningDays={expirationWarningDays}
            onClose={() => setDossierClientId(null)}
            onDocumentsChanged={(clientId, updatedDocs) => {
              if (onUpdateClientDocuments) {
                onUpdateClientDocuments(clientId, updatedDocs);
              } else {
                onUpdateClients(
                  clients.map((c) => (c.id === clientId ? { ...c, documents: updatedDocs } : c))
                );
              }
            }}
            onNotify={(msg) => onNotify?.(msg)}
          />
        );
      })()}
    </div>
  );
};
