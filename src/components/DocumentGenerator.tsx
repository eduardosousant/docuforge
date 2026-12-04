import React, { useState, useMemo, useEffect } from 'react';
import { 
  Check, 
  Search, 
  ArrowRight, 
  Building2, 
  FileText, 
  CheckCircle2, 
  AlertCircle, 
  Sliders, 
  Plus, 
  Trash2, 
  Eye, 
  EyeOff,
  Sparkles,
  Layers,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  HardHat,
  Edit3,
  Save,
  X,
  User,
  FolderArchive,
  Image as ImageIcon,
  Calendar,
  MapPin,
  Loader2
} from 'lucide-react';
import { 
  DocumentTemplate, 
  ClientRecord, 
  CompanyProfile, 
  ServiceItem, 
  TemplateCategory,
  EpiItem 
} from '../types';
import { defaultEpiList } from '../data/mockDatabase';
import { fetchAddressByCep, formatCep, formatFullAddressFromViaCep } from '../utils/cepService';
import { 
  buildVariableMap, 
  interpolateContent, 
  generateDocumentNumber, 
  formatCurrencyBRL, 
  numberToCurrencyWordsPT,
  formatShortDatePT,
  formatLongDatePT,
  formatDateStringToLongPT,
  STANDARD_CONTRACT_TERMS
} from '../utils/documentEngine';
import { DocumentPreview } from './DocumentPreview';
import { CompanyLogoModal } from './CompanyLogoModal';

interface DocumentGeneratorProps {
  templates: DocumentTemplate[];
  clients: ClientRecord[];
  onUpdateClients?: (clients: ClientRecord[]) => void;
  company: CompanyProfile;
  companies?: CompanyProfile[];
  onSelectCompany?: (companyId: string) => void;
  onUpdateCompany?: (company: CompanyProfile) => void;
  services: ServiceItem[];
  onDocumentGenerated: (docData: any) => void;
  onOpenImportModal: () => void;
  onOpenAddCollaborator?: (companyId?: string) => void;
  onNavigateToBatch?: (mode?: 'one_client_many_templates' | 'one_template_many_clients') => void;
  onNavigateToDatabase?: () => void;
  initialTemplateId?: string;
  initialClientId?: string;
}

export const DocumentGenerator: React.FC<DocumentGeneratorProps> = ({
  templates,
  clients,
  onUpdateClients,
  company,
  companies = [company],
  onSelectCompany,
  onUpdateCompany,
  services,
  onDocumentGenerated,
  onOpenImportModal,
  onOpenAddCollaborator,
  onNavigateToBatch,
  onNavigateToDatabase,
  initialTemplateId,
  initialClientId,
}) => {
  // Wizard steps: 1 = Template, 2 = Client/Entity, 3 = Review & Parameters, 4 = Preview/Export
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);

  // Selected Emitting Company (for Header & Variables)
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(company.id);
  const currentCompany = useMemo(() => {
    return companies.find((c) => c.id === selectedCompanyId) || company;
  }, [companies, selectedCompanyId, company]);

  // Selections
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(initialTemplateId || templates[0]?.id || '');
  const [selectedClientId, setSelectedClientId] = useState<string>(initialClientId || clients[0]?.id || '');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todos');
  const [searchTemplate, setSearchTemplate] = useState<string>('');
  const [searchClient, setSearchClient] = useState<string>('');
  const [clientTypeFilter, setClientTypeFilter] = useState<'all' | 'employees' | 'companies'>('all');
  const [filterByCompanyOnly, setFilterByCompanyOnly] = useState<boolean>(true);

  // Quick edit modal for collaborator
  const [editingClientModal, setEditingClientModal] = useState<ClientRecord | null>(null);
  const [collaboratorSaveMsg, setCollaboratorSaveMsg] = useState<string | null>(null);
  const [isCompanyLogoModalOpen, setIsCompanyLogoModalOpen] = useState<boolean>(false);

  // Selected Service Items for proposals or invoices
  const [selectedItems, setSelectedItems] = useState<{ item: ServiceItem; quantity: number; total: number }[]>([
    { item: services[0], quantity: 1, total: services[0]?.unitPrice || 0 },
    { item: services[1], quantity: 1, total: services[1]?.unitPrice || 0 },
  ]);

  // Selected EPI Items for SST / Ficha de EPI
  const [epiList, setEpiList] = useState<EpiItem[]>(defaultEpiList);
  const [newEpiForm, setNewEpiForm] = useState({
    descricao: '',
    quantidade: '01',
    caNumber: '',
    dataEntrega: formatShortDatePT(new Date()),
  });

  // Helper to format full collaborator residential address
  const formatCollaboratorAddress = (client?: ClientRecord): string => {
    if (!client || !client.address || !client.address.street) return '';
    const street = client.address.street;
    const num = client.address.number || 'S/N';
    const comp = client.address.complement ? `, ${client.address.complement}` : '';
    const neigh = client.address.neighborhood ? `, ${client.address.neighborhood}` : '';
    const city = client.address.city ? `, ${client.address.city}` : '';
    const state = client.address.state ? `, ${client.address.state}` : '';
    const cep = client.address.zipCode ? `, - CEP: ${client.address.zipCode}` : '';
    return `${street}, ${num}${comp}${neigh}${city}${state}${cep}`;
  };

  // Overrides for specific parameters
  const [documentNumber, setDocumentNumber] = useState<string>(() => generateDocumentNumber('EPI'));
  const [customParams, setCustomParams] = useState<Record<string, string>>({
    dia_dois_digitos: new Date().getDate().toString().padStart(2, '0'),
    mes_dois_digitos: (new Date().getMonth() + 1).toString().padStart(2, '0'),
    ano_atual: new Date().getFullYear().toString(),
    trabalhador_nome: '',
    trabalhador_cpf: '',
    trabalhador_rg: '',
    trabalhador_ctps: '',
    trabalhador_matricula: '',
    trabalhador_cargo: '',
    trabalhador_setor: '',
    trabalhador_admissao: '',
    trabalhador_profissao: 'autônomo',
    trabalhador_endereco_completo: '',
    empresa_cidade_uf: '',
    empresa_signatario: company.signatureName || 'Marcus Vinicius Ferreira Marques',
    empresa_signatario_cargo: company.signatureRole || 'SÓCIO-ADMINISTRADOR',
    empresa_signatario_doc: company.signatureDocument || '015.661.571-10',
    exibir_cabecalho_empresa: 'false',
    servicos_atividades_detalhadas: 'coleta de dados ambientais e realiza o levantamento e coleta de dados de campo em diversas áreas ambientais, como fauna, flora, qualidade da água , solos e outros indicadores ambientais, auxiliar na montagem e desmontagem de equipamentos de perfuração, preparar e organizar ferramentas, tubulações e materiais no local de trabalho, apoia o poceiro na operação de bombas, sondas, guinchos e compressores, realizar limpeza e organização da área após a execução do serviço.',
    prazo_contrato_extenso: '2 (dois) meses',
    data_inicio_contrato: formatDateStringToLongPT(clients[0]?.admissionDate || '23/03/2026'),
    valor_diaria_extenso: 'R$ 200,00 (duzentos reais)',
    periodicidade_pagamento: 'semanalmente',
    data_assinatura_contrato: formatDateStringToLongPT(clients[0]?.admissionDate || '23/03/2026'),
    objeto_contrato: 'Prestação de serviços continuados de consultoria técnica e suporte analítico especializado.',
    prazo_vigencia: '12 (doze) meses a contar da data de assinatura deste instrumento.',
    condicoes_pagamento: 'Em até 10 (dez) dias corridos após a emissão da competente Nota Fiscal de Serviços via PIX ou boleto bancário.',
    foro_comarca: 'São Paulo',
    validade_proposta: '15 (quinze) dias corridos',
    prazo_entrega: 'Imediato, com cronograma de implantação em até 10 dias úteis.',
    nota_fiscal_numero: '009.412/E',
    referencia_pagamento: 'serviços prestados referentes ao mês de competência anterior',
    metodo_pagamento: 'Transferência Bancária Eletrônica / PIX',
    data_pagamento: formatShortDatePT(new Date()),
    titulo_laudo: 'Laudo Pericial de Integridade Estrutural e Conformidade Operacional',
    data_vistoria: formatShortDatePT(new Date()),
    responsavel_tecnico: company.signatureName,
    registro_profissional: 'CREA-MT 120489/D',
    escopo_analise: 'Vistoria detalhada in loco com ensaios não destrutivos e conferência de conformidade normativa.',
    parecer_conclusivo: 'Os sistemas inspecionados encontram-se em pleno atendimento aos requisitos normativos vigentes, não apresentando inconformidades críticas.',
    finalidade_revelacao: 'Avaliação técnica e negociação de parceria comercial estratégica.',
    prazo_sigilo: '5 (cinco) anos',
    multa_descumprimento: 'R$ 50.000,00 (cinquenta mil reais)',
    descricao_servico: 'Execução de rotina de diagnóstico preditivo, calibração de instrumentos e homologação do ambiente produtivo.',
    data_inicio: formatShortDatePT(new Date()),
    data_conclusao: formatShortDatePT(new Date()),
    responsavel_execucao: 'Equipe Técnica Operacional Especializada',
  });

  // Current selections
  const currentTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  const currentClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || clients[0],
    [clients, selectedClientId]
  );

  // Keep characterization customParams in sync when selected client changes
  useEffect(() => {
    if (currentClient) {
      const clientAddr = formatCollaboratorAddress(currentClient);
      const admDate = currentClient.admissionDate || '23/03/2026';
      const admDateLong = formatDateStringToLongPT(admDate);
      setCustomParams((prev) => ({
        ...prev,
        trabalhador_nome: currentClient.name || '',
        trabalhador_profissao: currentClient.profession || 'autônomo',
        trabalhador_cpf: currentClient.documentNumber || '',
        trabalhador_rg: currentClient.rg || currentClient.stateRegistration || '',
        trabalhador_ctps: currentClient.ctps || '',
        trabalhador_matricula: currentClient.employeeCode || `MB-${currentClient.id.slice(-4).toUpperCase()}`,
        trabalhador_cargo: currentClient.jobRole || currentClient.representativeRole || '',
        trabalhador_setor: currentClient.sector || '',
        trabalhador_admissao: admDate,
        data_inicio_contrato: admDateLong,
        data_assinatura_contrato: admDateLong,
        trabalhador_endereco_completo: clientAddr,
        empresa_cidade_uf: `${currentCompany.address.city}-${currentCompany.address.state}`,
        empresa_signatario: currentCompany.signatureName || prev.empresa_signatario || 'Marcus Vinicius Ferreira Marques',
        empresa_signatario_cargo: currentCompany.signatureRole || prev.empresa_signatario_cargo || 'SÓCIO-ADMINISTRADOR',
        empresa_signatario_doc: currentCompany.signatureDocument || prev.empresa_signatario_doc || '015.661.571-10',
        foro_comarca: currentCompany.address.city || currentClient.address.city || 'Várzea Grande',
      }));
    }
  }, [currentClient, currentCompany]);

  // Handler to persist changes made in Step 3 back to the collaborator database record
  const handleSaveToCollaboratorProfile = () => {
    if (!onUpdateClients || !currentClient) return;

    const updatedClient: ClientRecord = {
      ...currentClient,
      name: customParams.trabalhador_nome || currentClient.name,
      profession: customParams.trabalhador_profissao || currentClient.profession,
      documentNumber: customParams.trabalhador_cpf || currentClient.documentNumber,
      rg: customParams.trabalhador_rg !== undefined ? customParams.trabalhador_rg : currentClient.rg,
      ctps: customParams.trabalhador_ctps !== undefined ? customParams.trabalhador_ctps : currentClient.ctps,
      employeeCode: customParams.trabalhador_matricula !== undefined ? customParams.trabalhador_matricula : currentClient.employeeCode,
      jobRole: customParams.trabalhador_cargo || currentClient.jobRole,
      sector: customParams.trabalhador_setor || currentClient.sector,
      admissionDate: customParams.trabalhador_admissao || currentClient.admissionDate,
      address: customParams.trabalhador_endereco_completo
        ? {
            ...currentClient.address,
            street: customParams.trabalhador_endereco_completo,
          }
        : currentClient.address,
    };

    const newClients = clients.map((c) => (c.id === currentClient.id ? updatedClient : c));
    onUpdateClients(newClients);
    setCollaboratorSaveMsg(`Ficha cadastral de "${updatedClient.name}" atualizada no banco de dados.`);
    setTimeout(() => setCollaboratorSaveMsg(null), 4000);
  };

  // ViaCEP integration states
  const [quickContractorCep, setQuickContractorCep] = useState('');
  const [isLoadingQuickContractorCep, setIsLoadingQuickContractorCep] = useState(false);
  const [quickContractorCepMsg, setQuickContractorCepMsg] = useState<string | null>(null);

  const [isLoadingEditClientCep, setIsLoadingEditClientCep] = useState(false);
  const [editClientCepMsg, setEditClientCepMsg] = useState<string | null>(null);
  const [editClientCepError, setEditClientCepError] = useState<string | null>(null);

  // Quick ViaCEP lookup for Step 3 contractor address field
  const handleLookupQuickContractorCep = async (cepValue?: string) => {
    const raw = cepValue !== undefined ? cepValue : quickContractorCep;
    const clean = raw.replace(/\D/g, '');
    if (clean.length !== 8) {
      alert('Por favor, informe um CEP válido com 8 dígitos numéricos.');
      return;
    }

    setIsLoadingQuickContractorCep(true);
    setQuickContractorCepMsg(null);

    try {
      const data = await fetchAddressByCep(clean);
      const fullAddress = formatFullAddressFromViaCep(data, 'S/N');
      setCustomParams((prev) => ({
        ...prev,
        trabalhador_endereco_completo: fullAddress,
      }));
      setQuickContractorCepMsg(`Endereço inserido: ${data.localidade}/${data.uf} (${data.bairro || 'Centro'})`);
      setTimeout(() => setQuickContractorCepMsg(null), 5000);
    } catch (err: any) {
      alert(err?.message || 'Falha ao buscar CEP no ViaCEP.');
    } finally {
      setIsLoadingQuickContractorCep(false);
    }
  };

  // ViaCEP lookup inside editingClientModal
  const handleLookupEditClientCep = async (cepValue?: string) => {
    if (!editingClientModal) return;
    const raw = cepValue !== undefined ? cepValue : (editingClientModal.address?.zipCode || '');
    const clean = raw.replace(/\D/g, '');
    if (clean.length !== 8) {
      setEditClientCepError('O CEP deve conter 8 dígitos numéricos.');
      return;
    }

    setIsLoadingEditClientCep(true);
    setEditClientCepError(null);
    setEditClientCepMsg(null);

    try {
      const data = await fetchAddressByCep(clean);
      setEditingClientModal((prev) => {
        if (!prev) return null;
        const currentAddr = prev.address || {
          street: '',
          number: '',
          complement: '',
          neighborhood: '',
          city: '',
          state: '',
          zipCode: '',
        };
        return {
          ...prev,
          address: {
            ...currentAddr,
            zipCode: data.cep || formatCep(clean),
            street: data.logradouro || currentAddr.street,
            neighborhood: data.bairro || currentAddr.neighborhood,
            city: data.localidade || currentAddr.city,
            state: data.uf || currentAddr.state,
            complement: data.complemento ? (currentAddr.complement ? `${currentAddr.complement} (${data.complemento})` : data.complemento) : currentAddr.complement,
          },
        };
      });
      setEditClientCepMsg(`Endereço carregado: ${data.localidade}/${data.uf} (${data.bairro || 'Centro'})`);
      setTimeout(() => setEditClientCepMsg(null), 4000);
    } catch (err: any) {
      setEditClientCepError(err?.message || 'Falha ao consultar CEP no ViaCEP.');
    } finally {
      setIsLoadingEditClientCep(false);
    }
  };

  // Calculate items total
  const calculatedGrandTotal = useMemo(() => {
    return selectedItems.reduce((acc, row) => acc + row.total, 0);
  }, [selectedItems]);

  // Interpolation result
  const interpolation = useMemo(() => {
    if (!currentTemplate || !currentClient) return { result: '', missingVars: [] };

    // Format currency
    const totalAmount = currentTemplate.requiresItemsTable
      ? calculatedGrandTotal
      : 35000.0; // standard value for simple contracts
    
    const overrides: Record<string, string> = {
      ...customParams,
      numero_documento: documentNumber,
      valor_total_formatado: formatCurrencyBRL(totalAmount),
      valor_total_extenso: numberToCurrencyWordsPT(totalAmount),
      foro_comarca: customParams.foro_comarca || currentClient.address.city,
      trabalhador_endereco_completo: customParams.trabalhador_endereco_completo || formatCollaboratorAddress(currentClient),
      empresa_signatario: customParams.empresa_signatario || currentCompany.signatureName || 'Marcus Vinicius Ferreira Marques',
      empresa_signatario_cargo: customParams.empresa_signatario_cargo || currentCompany.signatureRole || 'SÓCIO-ADMINISTRADOR',
      empresa_signatario_doc: customParams.empresa_signatario_doc || currentCompany.signatureDocument || '015.661.571-10',
      dia_dois_digitos: customParams.dia_dois_digitos || new Date().getDate().toString().padStart(2, '0'),
      mes_dois_digitos: customParams.mes_dois_digitos || (new Date().getMonth() + 1).toString().padStart(2, '0'),
      ano_atual: customParams.ano_atual || new Date().getFullYear().toString(),
    };

    const variableMap = buildVariableMap(currentClient, currentCompany, overrides);
    return interpolateContent(currentTemplate.content, variableMap);
  }, [currentTemplate, currentClient, currentCompany, customParams, documentNumber, calculatedGrandTotal]);

  // Handle item addition
  const handleAddItem = (serviceId: string) => {
    const srv = services.find((s) => s.id === serviceId);
    if (!srv) return;
    setSelectedItems((prev) => [
      ...prev,
      { item: srv, quantity: 1, total: srv.unitPrice },
    ]);
  };

  const handleUpdateItemQuantity = (index: number, quantity: number) => {
    if (quantity < 1) return;
    setSelectedItems((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        quantity,
        total: copy[index].item.unitPrice * quantity,
      };
      return copy;
    });
  };

  const handleRemoveItem = (index: number) => {
    setSelectedItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Filter templates
  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      const matchesCategory = categoryFilter === 'Todos' || tpl.category === categoryFilter;
      const matchesSearch = 
        tpl.title.toLowerCase().includes(searchTemplate.toLowerCase()) ||
        tpl.description.toLowerCase().includes(searchTemplate.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [templates, categoryFilter, searchTemplate]);

  // Filter clients
  const filteredClients = useMemo(() => {
    return clients.filter((cli) => {
      const q = searchClient.toLowerCase();
      const matchesSearch = (
        cli.name.toLowerCase().includes(q) ||
        (cli.tradeName && cli.tradeName.toLowerCase().includes(q)) ||
        cli.documentNumber.includes(q) ||
        cli.address.city.toLowerCase().includes(q) ||
        (cli.jobRole && cli.jobRole.toLowerCase().includes(q))
      );
      if (!matchesSearch) return false;
      
      // Filter by company collaborators if enabled
      if (filterByCompanyOnly && cli.isEmployee && cli.companyId && cli.companyId !== currentCompany.id) {
        return false;
      }

      if (clientTypeFilter === 'employees') return !!cli.isEmployee;
      if (clientTypeFilter === 'companies') return !cli.isEmployee;
      return true;
    });
  }, [clients, searchClient, clientTypeFilter, filterByCompanyOnly, currentCompany.id]);

  const handleSaveToHistory = () => {
    onDocumentGenerated({
      id: `doc-${Date.now()}`,
      documentNumber,
      templateId: currentTemplate.id,
      templateTitle: currentTemplate.title,
      category: currentTemplate.category,
      clientId: currentClient.id,
      clientName: currentClient.name,
      clientDocument: currentClient.documentNumber,
      generatedAt: `${formatShortDatePT(new Date())} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
      status: 'Gerado',
      variablesUsed: customParams,
      totalValue: currentTemplate.requiresItemsTable ? calculatedGrandTotal : 35000.0,
      renderedHtml: interpolation.result,
    });
  };

  return (
    <div className="space-y-6">
      {/* Institutional Header & Emitting Company Bar */}
      <div className="bg-white border border-neutral-200 rounded p-3.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div 
            onClick={() => onUpdateCompany && setIsCompanyLogoModalOpen(true)}
            className={`w-12 h-12 bg-white border border-neutral-300 rounded flex items-center justify-center font-bold text-sm font-mono shrink-0 shadow-2xs p-1 ${onUpdateCompany ? 'cursor-pointer hover:border-neutral-900 group/bar relative' : ''}`}
            title={onUpdateCompany ? "Clique para alterar o logotipo desta empresa no cabeçalho" : undefined}
          >
            {currentCompany.logoUrl ? (
              <img src={currentCompany.logoUrl} alt={currentCompany.name} className="w-full h-full object-contain rounded" />
            ) : (
              <span className="w-full h-full bg-neutral-900 text-white rounded flex items-center justify-center">
                {currentCompany.name.charAt(0)}
              </span>
            )}
            {onUpdateCompany && (
              <span className="opacity-0 group-hover/bar:opacity-100 absolute -bottom-2 bg-neutral-900 text-white text-[9px] px-1 py-0.2 rounded font-medium shadow-xs transition-opacity">
                Logo
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-neutral-100 text-neutral-700 px-2 py-0.5 rounded border border-neutral-200">
                Cabeçalho Institucional Oficial
              </span>
              <strong className="text-xs text-neutral-900 uppercase">
                {currentCompany.name}
              </strong>
              {currentCompany.tradeName && currentCompany.tradeName !== currentCompany.name && (
                <span className="text-[11px] text-neutral-500 font-medium">
                  ({currentCompany.tradeName})
                </span>
              )}
            </div>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              CNPJ: <span className="font-mono text-neutral-700 font-bold">{currentCompany.cnpj}</span> · IE: {currentCompany.stateRegistration} · {currentCompany.address.city}/{currentCompany.address.state} · Signatário: {currentCompany.signatureName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onUpdateCompany && (
            <button
              type="button"
              onClick={() => setIsCompanyLogoModalOpen(true)}
              className="px-2.5 py-1 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded transition-colors flex items-center gap-1.5 shadow-2xs"
              title="Personalizar, trocar ou incluir logotipo no cabeçalho desta empresa"
            >
              <ImageIcon className="w-3.5 h-3.5 text-neutral-700" />
              <span>{currentCompany.logoUrl ? 'Logotipo do Cabeçalho' : '+ Incluir Logotipo'}</span>
              {currentCompany.logoUrl && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Logotipo ativo"></span>
              )}
            </button>
          )}

          {companies && companies.length > 1 && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-neutral-500 text-[11px] whitespace-nowrap">Trocar Cabeçalho:</span>
              <select
                value={selectedCompanyId}
                onChange={(e) => {
                  setSelectedCompanyId(e.target.value);
                  onSelectCompany?.(e.target.value);
                }}
                className="bg-neutral-50 border border-neutral-300 rounded px-2.5 py-1 text-xs font-semibold text-neutral-900 focus:outline-neutral-900"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.tradeName || c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Informative Guidance & Batch Mode Shortcuts Banner */}
      <div className="bg-gradient-to-r from-neutral-900 to-neutral-800 text-white rounded p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-white/10 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className="text-xs font-bold block">
              Deseja gerar vários documentos para 1 colaborador ou 1 documento para vários colaboradores?
            </span>
            <p className="text-[11px] text-neutral-300">
              Utilize a aba <strong>Emissão em Lote</strong> para gerar um Kit Admissional/SST completo de uma só vez ou emitir um mesmo modelo para toda a equipe.
            </p>
          </div>
        </div>

        {onNavigateToBatch && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateToBatch('one_client_many_templates')}
              className="px-3 py-1.5 bg-white text-neutral-900 hover:bg-neutral-100 rounded text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Kit para 1 Colaborador</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateToBatch('one_template_many_clients')}
              className="px-3 py-1.5 bg-neutral-700 hover:bg-neutral-600 text-white rounded text-xs font-semibold transition-all border border-neutral-600 flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>1 Doc para Vários</span>
            </button>
          </div>
        )}
      </div>

      {collaboratorSaveMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2.5 rounded text-xs font-semibold flex items-center gap-2 shadow-xs transition-all">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{collaboratorSaveMsg}</span>
        </div>
      )}

      {/* Wizard Step Indicator (Clean segmented progress) */}
      <div className="bg-white border border-neutral-200 rounded p-4 flex items-center justify-between no-print">
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto text-xs">
          <button
            onClick={() => setCurrentStep(1)}
            className={`flex items-center gap-2 pb-1 border-b-2 font-medium transition-colors ${
              currentStep === 1
                ? 'border-neutral-900 text-neutral-900'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono ${
              currentStep >= 1 ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}>
              1
            </span>
            <span>1. Escolher Modelo</span>
          </button>

          <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />

          <button
            onClick={() => setCurrentStep(2)}
            className={`flex items-center gap-2 pb-1 border-b-2 font-medium transition-colors ${
              currentStep === 2
                ? 'border-neutral-900 text-neutral-900'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono ${
              currentStep >= 2 ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}>
              2
            </span>
            <span>2. Conectar Registro do Banco</span>
          </button>

          <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />

          <button
            onClick={() => setCurrentStep(3)}
            className={`flex items-center gap-2 pb-1 border-b-2 font-medium transition-colors ${
              currentStep === 3
                ? 'border-neutral-900 text-neutral-900'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono ${
              currentStep >= 3 ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}>
              3
            </span>
            <span>3. Validação de Dados & Escopo</span>
          </button>

          <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />

          <button
            onClick={() => setCurrentStep(4)}
            className={`flex items-center gap-2 pb-1 border-b-2 font-medium transition-colors ${
              currentStep === 4
                ? 'border-neutral-900 text-neutral-900'
                : 'border-transparent text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono ${
              currentStep === 4 ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}>
              4
            </span>
            <span>4. Visualização & PDF</span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-3 text-xs text-neutral-500">
          <span>Modelo: <strong className="text-neutral-900 truncate max-w-[140px] inline-block align-bottom">{currentTemplate?.title}</strong></span>
          <span aria-hidden="true">·</span>
          <span>Cliente: <strong className="text-neutral-900 truncate max-w-[140px] inline-block align-bottom">{currentClient?.tradeName || currentClient?.name}</strong></span>
        </div>
      </div>

      {/* STEP 1: Select Template */}
      {currentStep === 1 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                Selecione o Modelo de Documento
              </h2>
              <p className="text-xs text-neutral-500">
                Modelos estruturados com cláusulas normativas e campos dinâmicos padronizados.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Pesquisar modelos..."
                  value={searchTemplate}
                  onChange={(e) => setSearchTemplate(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs border border-neutral-300 rounded bg-white w-48 sm:w-60 focus:outline-neutral-900"
                />
              </div>

              <button
                onClick={onOpenImportModal}
                className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded whitespace-nowrap"
              >
                + Adicionar Modelo Próprio
              </button>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs">
            {['Todos', 'SST & EPI', 'Contratos', 'Propostas', 'Financeiro', 'Técnico', 'Operacional'].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap font-medium ${
                  categoryFilter === cat
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Template Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredTemplates.map((tpl) => {
              const isSelected = tpl.id === selectedTemplateId;
              return (
                <div
                  key={tpl.id}
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`p-4 rounded border text-left cursor-pointer transition-all relative flex flex-col justify-between ${
                    isSelected
                      ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-neutral-500">
                      <span>{tpl.category}</span>
                      <span className="font-mono text-[11px]">v{tpl.version}</span>
                    </div>

                    <h3 className="text-sm font-bold text-neutral-900 leading-snug">
                      {tpl.title}
                    </h3>

                    <p className="text-xs text-neutral-600 line-clamp-3 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-neutral-200/60 flex items-center justify-between text-[11px] text-neutral-500">
                    <span>{tpl.variables.length} campos integráveis</span>
                    {isSelected && (
                      <span className="text-neutral-900 font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        Selecionado
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-4">
            <button
              onClick={() => setCurrentStep(2)}
              className="px-5 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-2"
            >
              <span>Avançar: Conectar Registro do Banco</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Select Client / Database Record */}
      {currentStep === 2 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                Selecione o Destinatário do Banco de Informações
              </h2>
              <p className="text-xs text-neutral-500">
                Os dados cadastrais, fiscais e de representação legal serão mapeados automaticamente.
              </p>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar por nome, cargo, CPF/CNPJ..."
                value={searchClient}
                onChange={(e) => setSearchClient(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-neutral-300 rounded bg-white w-64 sm:w-80 focus:outline-neutral-900"
              />
            </div>
          </div>

          {/* Quick Segmented Filter for Entity Type */}
          <div className="flex items-center gap-1.5 text-xs flex-wrap">
            <button
              type="button"
              onClick={() => setClientTypeFilter('all')}
              className={`px-2.5 py-1 rounded transition-colors font-medium ${
                clientTypeFilter === 'all'
                  ? 'bg-neutral-900 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Todos ({clients.length})
            </button>
            <button
              type="button"
              onClick={() => setClientTypeFilter('employees')}
              className={`px-2.5 py-1 rounded transition-colors font-medium flex items-center gap-1.5 ${
                clientTypeFilter === 'employees'
                  ? 'bg-neutral-900 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <HardHat className="w-3.5 h-3.5" />
              <span>Colaboradores da Empresa</span>
              <span className="font-mono text-[10px]">({clients.filter(c => c.isEmployee).length})</span>
            </button>
            <button
              type="button"
              onClick={() => setClientTypeFilter('companies')}
              className={`px-2.5 py-1 rounded transition-colors font-medium flex items-center gap-1.5 ${
                clientTypeFilter === 'companies'
                  ? 'bg-neutral-900 text-white'
                  : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Empresas & Clientes PJ</span>
              <span className="font-mono text-[10px]">({clients.filter(c => !c.isEmployee).length})</span>
            </button>

            {onOpenAddCollaborator && (
              <button
                type="button"
                onClick={() => onOpenAddCollaborator(currentCompany.id)}
                className="ml-auto px-2.5 py-1 text-xs font-semibold text-neutral-900 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded transition-colors flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>+ Novo Colaborador para {currentCompany.tradeName || currentCompany.name}</span>
              </button>
            )}
          </div>

          {/* Company Filter Notification for SST */}
          {currentTemplate.category === 'SST & EPI' && (
            <div className="bg-neutral-50 border border-neutral-200 p-2.5 rounded flex items-center justify-between text-xs text-neutral-700">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  O cabeçalho emitido será de <strong>{currentCompany.name}</strong>. Exibindo colaboradores desta empresa.
                </span>
              </div>
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-neutral-600">
                <input
                  type="checkbox"
                  checked={filterByCompanyOnly}
                  onChange={(e) => setFilterByCompanyOnly(e.target.checked)}
                  className="rounded border-neutral-300 text-neutral-900"
                />
                <span>Filtrar apenas desta empresa</span>
              </label>
            </div>
          )}

          {/* Database Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredClients.map((cli) => {
              const isSelected = cli.id === selectedClientId;
              const cliCompany = companies.find(c => c.id === cli.companyId) || currentCompany;

              return (
                <div
                  key={cli.id}
                  onClick={() => setSelectedClientId(cli.id)}
                  className={`p-4 rounded border text-left cursor-pointer transition-all ${
                    isSelected
                      ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900'
                      : 'border-neutral-200 bg-white hover:border-neutral-400'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] text-neutral-500 font-mono">
                          {cli.documentType}: {cli.documentNumber}
                        </span>
                        {cli.isEmployee && (
                          <span className="text-[10px] text-emerald-800 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            Colaborador de {cliCompany.tradeName || cliCompany.name}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-neutral-900 mt-0.5">
                        {cli.name}
                      </h3>
                      {cli.jobRole && (
                        <p className="text-xs text-neutral-700 font-semibold mt-0.5">
                          Função: {cli.jobRole}
                        </p>
                      )}
                      {cli.tradeName && cli.tradeName !== cli.name && !cli.jobRole && (
                        <p className="text-xs text-neutral-600 font-medium">
                          {cli.tradeName}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 bg-neutral-900 text-white rounded-full flex items-center justify-center text-xs">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-neutral-200 text-xs text-neutral-600 space-y-1">
                    {cli.isEmployee ? (
                      <>
                        <p className="truncate">
                          <strong>Setor:</strong> {cli.sector || 'Operações'} · <strong>Admissão:</strong> {cli.admissionDate || '23/03/2026'}
                        </p>
                        <p className="truncate font-mono text-[11px] text-neutral-500">
                          CTPS: {cli.ctps || 'Série 0040-MT'} · Matrícula: {cli.employeeCode || `MB-${cli.id.slice(-4).toUpperCase()}`}
                        </p>
                        <p className="truncate">
                          <strong>Local:</strong> {cli.address.city}/{cli.address.state}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="truncate">
                          <strong>Representante:</strong> {cli.legalRepresentative} ({cli.representativeRole})
                        </p>
                        <p className="truncate">
                          <strong>Endereço:</strong> {cli.address.city}/{cli.address.state} — {cli.address.street}, {cli.address.number}
                        </p>
                      </>
                    )}
                    <div className="flex items-center justify-between text-neutral-500 pt-2 border-t border-neutral-100 text-[11px]">
                      <div className="flex items-center gap-2 truncate">
                        <span>{cli.email || cli.phone}</span>
                      </div>
                      {cli.isEmployee && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClientId(cli.id);
                            setEditingClientModal(cli);
                          }}
                          className="px-2 py-0.5 text-[11px] font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                          title="Preencher ou editar os dados cadastrais deste colaborador"
                        >
                          <Edit3 className="w-3 h-3 text-neutral-600" />
                          <span>Editar Dados</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-4">
            <button
              onClick={() => setCurrentStep(1)}
              className="px-4 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors"
            >
              Voltar aos Modelos
            </button>

            <button
              onClick={() => setCurrentStep(3)}
              className="px-5 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-2"
            >
              <span>Avançar: Validação de Variáveis</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Review & Custom Parameters */}
      {currentStep === 3 && (
        <div className="space-y-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                Conferência de Precisão & Ajuste de Parâmetros
              </h2>
              <p className="text-xs text-neutral-500">
                Verifique o mapeamento das variáveis do banco de dados antes da emissão padronizada.
              </p>
            </div>

            <div className="text-right">
              <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1.5 justify-end">
                <CheckCircle2 className="w-3.5 h-3.5" />
                100% dos dados integrados com sucesso
              </span>
              <span className="text-[10px] text-neutral-500 font-mono">
                {currentTemplate.variables.length} variáveis mapeadas
              </span>
            </div>
          </div>

          {/* Summary Box */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-white border border-neutral-200 rounded text-xs">
            <div>
              <span className="text-neutral-400 uppercase text-[10px] font-semibold">Modelo Selecionado</span>
              <p className="font-bold text-neutral-900 mt-0.5">{currentTemplate.title}</p>
              <p className="text-neutral-500">Categoria: {currentTemplate.category}</p>
            </div>
            <div>
              <span className="text-neutral-400 uppercase text-[10px] font-semibold">Cliente / Tomador Vinculado</span>
              <p className="font-bold text-neutral-900 mt-0.5">{currentClient.name}</p>
              <p className="text-neutral-500 font-mono">{currentClient.documentNumber}</p>
            </div>
            <div>
              <span className="text-neutral-400 uppercase text-[10px] font-semibold">Protocolo de Emissão</span>
              <div className="flex items-center gap-2 mt-0.5">
                <input
                  type="text"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  className="font-mono font-bold text-neutral-900 border border-neutral-300 rounded px-2 py-0.5 text-xs bg-neutral-50 focus:outline-neutral-900"
                />
                <button
                  onClick={() => setDocumentNumber(generateDocumentNumber('DOC'))}
                  className="text-[11px] text-neutral-600 hover:text-neutral-900 underline"
                >
                  Gerar Novo
                </button>
              </div>
            </div>
          </div>

          {/* If the template requires items table (Propostas / Orçamentos), show item selection */}
          {currentTemplate.requiresItemsTable && (
            <div className="bg-white border border-neutral-200 rounded p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">
                    Composição de Serviços e Valores Orçados
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Itens puxados do catálogo de produtos e serviços cadastrados no banco.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAddItem(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    defaultValue=""
                    className="text-xs border border-neutral-300 rounded px-2.5 py-1.5 bg-white text-neutral-800"
                  >
                    <option value="" disabled>+ Adicionar item do catálogo...</option>
                    {services.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.code} - {srv.name} ({formatCurrencyBRL(srv.unitPrice)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-neutral-200 rounded overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-neutral-50 text-neutral-700 font-semibold border-b border-neutral-200">
                    <tr>
                      <th className="p-2.5">Código / Descrição</th>
                      <th className="p-2.5 text-center w-20">Unidade</th>
                      <th className="p-2.5 text-center w-24">Quantidade</th>
                      <th className="p-2.5 text-right w-28">Vlr. Unitário</th>
                      <th className="p-2.5 text-right w-32">Subtotal</th>
                      <th className="p-2.5 text-center w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {selectedItems.map((row, idx) => (
                      <tr key={idx} className="hover:bg-neutral-50/50">
                        <td className="p-2.5">
                          <span className="font-semibold text-neutral-900 block">{row.item.name}</span>
                          <span className="text-[11px] text-neutral-500 font-mono">{row.item.code}</span>
                        </td>
                        <td className="p-2.5 text-center text-neutral-600">{row.item.unit}</td>
                        <td className="p-2.5 text-center">
                          <input
                            type="number"
                            min="1"
                            value={row.quantity}
                            onChange={(e) => handleUpdateItemQuantity(idx, parseInt(e.target.value) || 1)}
                            className="w-16 border border-neutral-300 rounded text-center py-1 font-mono text-xs"
                          />
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums">
                          {formatCurrencyBRL(row.item.unitPrice)}
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums font-semibold text-neutral-900">
                          {formatCurrencyBRL(row.total)}
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            onClick={() => handleRemoveItem(idx)}
                            className="text-neutral-400 hover:text-red-600 transition-colors p-1"
                            title="Remover item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-neutral-50 border-t border-neutral-200 font-bold">
                    <tr>
                      <td colSpan={4} className="p-2.5 text-right uppercase tracking-wider text-neutral-600">
                        Valor Total Consolidado:
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums text-sm text-neutral-900">
                        {formatCurrencyBRL(calculatedGrandTotal)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* If the template requires EPI table (Ficha de EPI - NR-01 e NR-06) */}
          {(currentTemplate.requiresEpiTable || currentTemplate.id === 'tpl-ficha-epi' || currentTemplate.category === 'SST & EPI') && (
            <div className="bg-white border border-neutral-300 rounded p-4 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-neutral-200">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span>Tabela Oficial de Equipamentos de Proteção Individual (EPIs com C.A.)</span>
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Itens registrados na ficha conforme NR-01 e NR-06 da Portaria MTE nº 3.214/78. Esta tabela será impressa com os números de C.A. e campo de assinatura.
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
                  {epiList.length} EPIs Registrados
                </span>
              </div>

              {/* Date synchronization control for EPI table */}
              <div className="p-3 bg-emerald-50/90 border border-emerald-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-emerald-950 block">
                      Data de Entrega dos EPIs (Sincronizada com o Termo):
                    </span>
                    <span className="text-[11px] text-emerald-800">
                      A data na coluna <strong>Data Entrega</strong> é automaticamente a mesma data de assinatura: <code className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-emerald-200 text-emerald-900">{customParams.dia_dois_digitos || new Date().getDate().toString().padStart(2, '0')} / {customParams.mes_dois_digitos || (new Date().getMonth() + 1).toString().padStart(2, '0')} / {customParams.ano_atual || new Date().getFullYear()}</code>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 bg-white border border-emerald-300 rounded px-2 py-1 text-xs font-mono font-bold text-neutral-900 shadow-2xs">
                    <input
                      type="text"
                      maxLength={2}
                      value={customParams.dia_dois_digitos || new Date().getDate().toString().padStart(2, '0')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomParams(prev => {
                          const updated: Record<string, string> = { ...prev, dia_dois_digitos: val };
                          const d = val.padStart(2, '0');
                          const m = (updated.mes_dois_digitos || (new Date().getMonth() + 1).toString()).padStart(2, '0');
                          const y = updated.ano_atual || new Date().getFullYear().toString();
                          const newDateStr = `${d}/${m}/${y}`;
                          setEpiList(epiPrev => epiPrev.map(item => ({ ...item, dataEntrega: newDateStr })));
                          return updated;
                        });
                      }}
                      className="w-7 text-center focus:outline-emerald-600 border-b border-emerald-200"
                      title="Dia (dois dígitos - dia_dois_digitos)"
                    />
                    <span>/</span>
                    <input
                      type="text"
                      maxLength={2}
                      value={customParams.mes_dois_digitos || (new Date().getMonth() + 1).toString().padStart(2, '0')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomParams(prev => {
                          const updated: Record<string, string> = { ...prev, mes_dois_digitos: val };
                          const d = (updated.dia_dois_digitos || new Date().getDate().toString()).padStart(2, '0');
                          const m = val.padStart(2, '0');
                          const y = updated.ano_atual || new Date().getFullYear().toString();
                          const newDateStr = `${d}/${m}/${y}`;
                          setEpiList(epiPrev => epiPrev.map(item => ({ ...item, dataEntrega: newDateStr })));
                          return updated;
                        });
                      }}
                      className="w-7 text-center focus:outline-emerald-600 border-b border-emerald-200"
                      title="Mês (dois dígitos - mes_dois_digitos)"
                    />
                    <span>/</span>
                    <input
                      type="text"
                      maxLength={4}
                      value={customParams.ano_atual || new Date().getFullYear().toString()}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomParams(prev => {
                          const updated: Record<string, string> = { ...prev, ano_atual: val };
                          const d = (updated.dia_dois_digitos || new Date().getDate().toString()).padStart(2, '0');
                          const m = (updated.mes_dois_digitos || (new Date().getMonth() + 1).toString()).padStart(2, '0');
                          const y = val;
                          const newDateStr = `${d}/${m}/${y}`;
                          setEpiList(epiPrev => epiPrev.map(item => ({ ...item, dataEntrega: newDateStr })));
                          return updated;
                        });
                      }}
                      className="w-12 text-center focus:outline-emerald-600 border-b border-emerald-200"
                      title="Ano (quatro dígitos - ano_atual)"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const today = new Date();
                      const d = today.getDate().toString().padStart(2, '0');
                      const m = (today.getMonth() + 1).toString().padStart(2, '0');
                      const y = today.getFullYear().toString();
                      setCustomParams(prev => ({
                        ...prev,
                        dia_dois_digitos: d,
                        mes_dois_digitos: m,
                        ano_atual: y,
                      }));
                      const newDateStr = `${d}/${m}/${y}`;
                      setEpiList(prev => prev.map(item => ({ ...item, dataEntrega: newDateStr })));
                    }}
                    className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 px-2.5 py-1 rounded transition-colors"
                  >
                    Hoje
                  </button>
                </div>
              </div>

              {/* EPI Table */}
              <div className="border border-neutral-300 rounded overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-neutral-100 text-neutral-900 font-extrabold border-b border-neutral-300 text-[10px]">
                    <tr>
                      <th className="p-2 w-28 text-center">Data Entrega</th>
                      <th className="p-2 w-24 text-center">Quantidade</th>
                      <th className="p-2">Descrição do EPI</th>
                      <th className="p-2 w-36 text-center">Certificado de Aprovação (C.A.)</th>
                      <th className="p-2 text-center w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {epiList.map((row, idx) => (
                      <tr key={idx} className="hover:bg-neutral-50/50">
                        <td className="p-2 text-center font-mono text-[11px] font-bold">{row.dataEntrega}</td>
                        <td className="p-2 text-center font-bold text-[11px]">{row.quantidade}</td>
                        <td className="p-2 font-bold uppercase text-neutral-900 text-xs">{row.descricao}</td>
                        <td className="p-2 text-center font-mono font-bold text-neutral-800 text-[11px]">{row.caNumber}</td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => setEpiList(prev => prev.filter((_, i) => i !== idx))}
                            className="text-neutral-400 hover:text-red-600 transition-colors p-1"
                            title="Remover EPI"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add EPI Mini-Form */}
              <div className="p-3 bg-neutral-50 border border-neutral-200 rounded text-xs space-y-2">
                <span className="font-semibold text-neutral-700 block text-[11px]">
                  + Adicionar Novo EPI ao Termo de Entrega:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    placeholder="Descrição do EPI (ex: MÁSCARA PFF2)"
                    value={newEpiForm.descricao}
                    onChange={(e) => setNewEpiForm({ ...newEpiForm, descricao: e.target.value })}
                    className="sm:col-span-2 border border-neutral-300 rounded p-1.5 bg-white text-xs uppercase"
                  />
                  <input
                    type="text"
                    placeholder="C.A. (ex: 38504)"
                    value={newEpiForm.caNumber}
                    onChange={(e) => setNewEpiForm({ ...newEpiForm, caNumber: e.target.value })}
                    className="border border-neutral-300 rounded p-1.5 bg-white text-xs font-mono"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Qtd (01 PAR)"
                      value={newEpiForm.quantidade}
                      onChange={(e) => setNewEpiForm({ ...newEpiForm, quantidade: e.target.value })}
                      className="w-24 border border-neutral-300 rounded p-1.5 bg-white text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newEpiForm.descricao) return;
                        setEpiList(prev => [
                          ...prev,
                          {
                            id: `epi-${Date.now()}`,
                            descricao: newEpiForm.descricao.toUpperCase(),
                            caNumber: newEpiForm.caNumber || '-',
                            quantidade: newEpiForm.quantidade || '01',
                            dataEntrega: newEpiForm.dataEntrega || formatShortDatePT(new Date()),
                          }
                        ]);
                        setNewEpiForm({
                          descricao: '',
                          quantidade: '01',
                          caNumber: '',
                          dataEntrega: formatShortDatePT(new Date()),
                        });
                      }}
                      className="px-3 py-1.5 bg-neutral-900 text-white rounded font-medium text-xs hover:bg-neutral-800 whitespace-nowrap cursor-pointer"
                    >
                      Inserir
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Worker Characterization Section (For SST, EPI, or any Employee) */}
          {(currentTemplate.category === 'SST & EPI' || currentClient.isEmployee) && (
            <div className="bg-white border-2 border-neutral-900 rounded p-5 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded bg-neutral-900 text-white flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <span>Caracterização Completa do Colaborador</span>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded">
                        Campos Oficiais NR-01 & NR-06
                      </span>
                    </h3>
                    <p className="text-xs text-neutral-500">
                      Preencha ou ajuste os dados do colaborador abaixo. Eles serão impressos diretamente no cabeçalho e corpo do documento.
                    </p>
                  </div>
                </div>

                {onUpdateClients && (
                  <button
                    type="button"
                    onClick={handleSaveToCollaboratorProfile}
                    className="px-3.5 py-1.5 bg-neutral-900 text-white hover:bg-neutral-800 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs shrink-0 self-start sm:self-auto cursor-pointer"
                    title="Salvar estes dados no perfil permanente do colaborador no banco de dados"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar no Cadastro Permanente</span>
                  </button>
                )}
              </div>

              {/* Informative Tip Box */}
              <div className="bg-neutral-50 border border-neutral-200 rounded p-3 text-xs text-neutral-700 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-neutral-900">
                    Onde preencher e salvar a caracterização do colaborador?
                  </p>
                  <p className="text-[11px] text-neutral-600 leading-relaxed">
                    Você pode preencher qualquer campo pendente (CTPS, RG, Matrícula, Cargo, Setor, Admissão) diretamente nos campos abaixo para a emissão deste documento. Para manter salvo para as próximas emissões, clique no botão <strong>"Salvar no Cadastro Permanente"</strong> acima ou acesse a aba <strong>"Banco de Dados" &gt; "Colaboradores"</strong>.
                  </p>
                </div>
              </div>

              {/* Characterization Form Fields Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                {/* Nome */}
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    Nome Completo do Trabalhador *
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_nome}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_nome: e.target.value })}
                    placeholder="Nome completo..."
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-bold uppercase"
                  />
                </div>

                {/* CPF */}
                <div className="space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    CPF *
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_cpf}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_cpf: e.target.value })}
                    placeholder="000.000.000-00"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono font-bold"
                  />
                </div>

                {/* RG */}
                <div className="space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    RG e Órgão Emissor
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_rg}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_rg: e.target.value })}
                    placeholder="Ex: 2.889.012 SSP/MT"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                {/* Cargo */}
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    Cargo / Função Formal *
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_cargo}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_cargo: e.target.value })}
                    placeholder="Ex: AUXILIAR DE PRODUÇÃO E MONITORAMENTO"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 uppercase font-semibold"
                  />
                </div>

                {/* Setor */}
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    Setor Operacional *
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_setor}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_setor: e.target.value })}
                    placeholder="Ex: Operações & Monitoramento Ambiental"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-semibold"
                  />
                </div>

                {/* CTPS */}
                <div className="space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    CTPS e Série
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_ctps}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_ctps: e.target.value })}
                    placeholder="Ex: 914428 Série 0040-MT"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                {/* Matrícula */}
                <div className="space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    Matrícula / Registro
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_matricula}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_matricula: e.target.value })}
                    placeholder="Ex: MB-0016"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                </div>

                {/* Data Admissão */}
                <div className="space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    Data de Admissão *
                  </label>
                  <input
                    type="text"
                    value={customParams.trabalhador_admissao}
                    onChange={(e) => {
                      const newAdm = e.target.value;
                      const formattedLong = formatDateStringToLongPT(newAdm);
                      setCustomParams({ 
                        ...customParams, 
                        trabalhador_admissao: newAdm,
                        data_inicio_contrato: formattedLong,
                        data_assinatura_contrato: formattedLong
                      });
                    }}
                    placeholder="DD/MM/AAAA"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                  />
                  <p className="text-[10px] text-neutral-500">
                    Sincroniza o início e a assinatura do contrato ({formatDateStringToLongPT(customParams.trabalhador_admissao)}).
                  </p>
                </div>

                {/* Cidade / UF Emissão */}
                <div className="space-y-1">
                  <label className="font-bold text-neutral-700 text-[11px] uppercase tracking-wider block">
                    Cidade / UF de Emissão
                  </label>
                  <input
                    type="text"
                    value={customParams.empresa_cidade_uf}
                    onChange={(e) => setCustomParams({ ...customParams, empresa_cidade_uf: e.target.value })}
                    placeholder="Ex: Várzea Grande-MT"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-semibold"
                  />
                </div>

                {/* Endereço Residencial do Colaborador / Contratado */}
                <div className="sm:col-span-2 md:col-span-4 space-y-2 pt-2 border-t border-neutral-200">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-neutral-800 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-neutral-900" />
                      <span>🏠 Endereço Residencial do Colaborador (Contratado)</span>
                      <span className="text-[9px] bg-neutral-200 text-neutral-700 font-mono px-1.5 py-0.2 rounded font-normal">
                        trabalhador_endereco_completo
                      </span>
                    </label>
                    {currentClient?.address?.street && (
                      <button
                        type="button"
                        onClick={() => setCustomParams({ ...customParams, trabalhador_endereco_completo: formatCollaboratorAddress(currentClient) })}
                        className="text-[10px] text-neutral-600 hover:text-black underline cursor-pointer"
                      >
                        Restaurar endereço do cadastro
                      </button>
                    )}
                  </div>

                  {/* Quick ViaCEP Bar */}
                  <div className="flex items-center gap-2 p-2 bg-neutral-50 border border-neutral-200 rounded text-xs flex-wrap">
                    <span className="text-[11px] font-semibold text-neutral-700 whitespace-nowrap flex items-center gap-1">
                      <Search className="w-3 h-3 text-neutral-500" />
                      <span>Consulta rápida de CEP:</span>
                    </span>
                    <input
                      type="text"
                      placeholder="00000-000"
                      value={quickContractorCep}
                      maxLength={9}
                      onChange={(e) => setQuickContractorCep(formatCep(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleLookupQuickContractorCep();
                        }
                      }}
                      className="bg-white border border-neutral-300 rounded px-2 py-1 text-xs font-mono w-28 focus:outline-neutral-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleLookupQuickContractorCep()}
                      disabled={isLoadingQuickContractorCep || quickContractorCep.replace(/\D/g, '').length !== 8}
                      className="px-2.5 py-1 bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-300 text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {isLoadingQuickContractorCep ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Consultando...</span>
                        </>
                      ) : (
                        <span>Preencher Endereço via CEP</span>
                      )}
                    </button>
                    {quickContractorCepMsg && (
                      <span className="text-[11px] font-medium text-emerald-700 ml-1">
                        ✓ {quickContractorCepMsg}
                      </span>
                    )}
                  </div>

                  <input
                    type="text"
                    value={customParams.trabalhador_endereco_completo}
                    onChange={(e) => setCustomParams({ ...customParams, trabalhador_endereco_completo: e.target.value })}
                    placeholder="Ex: R CARLOS DE CASTILHO S N LT 04 QD, S/N, Centro Sul, Várzea Grande, MT, - CEP: 78125-722"
                    className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-medium text-neutral-900 bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Specific Parameters Form for this Template (Contratos, Propostas, Relatórios, etc.) */}
          <div className="bg-white border border-neutral-200 rounded p-4 space-y-4">
            <h3 className="text-sm font-bold text-neutral-900">
              Personalização das Cláusulas Específicas do Instrumento
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {currentTemplate.id === 'tpl-contrato-servicos' && (
                <>
                  <div className="md:col-span-2 space-y-1">
                    <label className="font-semibold text-neutral-700">Objeto do Contrato</label>
                    <textarea
                      rows={2}
                      value={customParams.objeto_contrato}
                      onChange={(e) => setCustomParams({ ...customParams, objeto_contrato: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Prazo de Vigência</label>
                    <input
                      type="text"
                      value={customParams.prazo_vigencia}
                      onChange={(e) => setCustomParams({ ...customParams, prazo_vigencia: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Foro / Comarca Eleita</label>
                    <input
                      type="text"
                      value={customParams.foro_comarca}
                      onChange={(e) => setCustomParams({ ...customParams, foro_comarca: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <label className="font-semibold text-neutral-700">Condições de Pagamento</label>
                    <input
                      type="text"
                      value={customParams.condicoes_pagamento}
                      onChange={(e) => setCustomParams({ ...customParams, condicoes_pagamento: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                </>
              )}

              {currentTemplate.id === 'tpl-contrato-servicos-temporario' && (
                <>
                  {/* OPÇÃO DE CABEÇALHO DA EMPRESA */}
                  <div className="md:col-span-2 p-3.5 bg-neutral-50 rounded-lg border border-neutral-300 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                          🏛️ Cabeçalho da Empresa no Documento
                        </span>
                        <span className="text-[10px] bg-neutral-200 text-neutral-800 font-semibold px-2 py-0.5 rounded">
                          Configuração de Layout
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-neutral-600">
                      Você pode gerar o contrato totalmente <strong>sem cabeçalho</strong> (formato formal bilateral, direto no título) ou com o <strong>cabeçalho institucional completo</strong> (com logotipo, razão social e endereço).
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setCustomParams({ ...customParams, exibir_cabecalho_empresa: 'false' })}
                        className={`p-3 rounded-lg border text-left text-xs transition-all flex items-start gap-2.5 ${
                          customParams.exibir_cabecalho_empresa !== 'true'
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                            : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                        }`}
                      >
                        <EyeOff className="w-4 h-4 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-bold flex items-center gap-1.5">
                            <span>📄 Sem Cabeçalho da Empresa</span>
                            {customParams.exibir_cabecalho_empresa !== 'true' && (
                              <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.2 rounded font-normal">Ativo</span>
                            )}
                          </div>
                          <div className="text-[10px] opacity-80 mt-0.5">
                            Recomendado para contratos. O documento inicia diretamente com o título formal e a qualificação das partes.
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCustomParams({ ...customParams, exibir_cabecalho_empresa: 'true' })}
                        className={`p-3 rounded-lg border text-left text-xs transition-all flex items-start gap-2.5 ${
                          customParams.exibir_cabecalho_empresa === 'true'
                            ? 'bg-neutral-900 text-white border-neutral-900 shadow-sm'
                            : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                        }`}
                      >
                        <Eye className="w-4 h-4 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-bold flex items-center gap-1.5">
                            <span>🏛️ Com Cabeçalho Institucional</span>
                            {customParams.exibir_cabecalho_empresa === 'true' && (
                              <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.2 rounded font-normal">Ativo</span>
                            )}
                          </div>
                          <div className="text-[10px] opacity-80 mt-0.5">
                            Imprime logotipo, razão social, CNPJ, telefone e endereço oficial da empresa no topo da folha.
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* SIGNATÁRIO DA EMPRESA (CONTRATANTE) - ONDE PREENCHER O CPF */}
                  <div className="md:col-span-2 p-3.5 bg-amber-50/80 border-2 border-amber-300 rounded-lg space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                          ✍️ Signatário da Empresa Contratante (Representante Legal)
                        </span>
                        <span className="text-[10px] bg-amber-200 text-amber-900 font-mono font-bold px-2 py-0.5 rounded border border-amber-300">
                          empresa_signatario_doc
                        </span>
                      </div>

                      {onUpdateCompany && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCompany({
                              ...currentCompany,
                              signatureName: customParams.empresa_signatario,
                              signatureRole: customParams.empresa_signatario_cargo,
                              signatureDocument: customParams.empresa_signatario_doc,
                            });
                            setCollaboratorSaveMsg('Signatário e CPF salvos permanentemente no cadastro da empresa!');
                            setTimeout(() => setCollaboratorSaveMsg(null), 3500);
                          }}
                          className="text-[11px] font-bold text-amber-900 hover:text-black bg-amber-200 hover:bg-amber-300 px-2.5 py-1 rounded transition-colors border border-amber-300 flex items-center gap-1"
                        >
                          <Save className="w-3 h-3" />
                          <span>Salvar no Cadastro da Empresa</span>
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      💡 <strong>Onde preencher:</strong> Digite abaixo os dados de quem assina pela Contratante. O campo <strong>CPF do Signatário</strong> substitui exatamente a marcação <code>CPF n.º [A PREENCHER: empresa_signatario_doc]</code> na qualificação do contrato.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-800">
                          Nome do Signatário (Contratante)
                        </label>
                        <input
                          type="text"
                          value={customParams.empresa_signatario}
                          onChange={(e) => setCustomParams({ ...customParams, empresa_signatario: e.target.value })}
                          placeholder="Ex: Marcus Vinicius Ferreira Marques"
                          className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-800">
                          Cargo / Qualidade do Signatário
                        </label>
                        <input
                          type="text"
                          value={customParams.empresa_signatario_cargo}
                          onChange={(e) => setCustomParams({ ...customParams, empresa_signatario_cargo: e.target.value })}
                          placeholder="Ex: SÓCIO-ADMINISTRADOR"
                          className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-900 flex items-center justify-between">
                          <span>CPF do Signatário</span>
                          <span className="text-[9px] bg-emerald-600 text-white font-mono px-1.5 py-0.2 rounded">empresa_signatario_doc</span>
                        </label>
                        <input
                          type="text"
                          value={customParams.empresa_signatario_doc}
                          onChange={(e) => setCustomParams({ ...customParams, empresa_signatario_doc: e.target.value })}
                          placeholder="Ex: 015.661.571-10"
                          className="w-full border-2 border-amber-400 bg-white rounded p-2 text-xs focus:outline-neutral-900 font-mono font-bold text-neutral-900"
                        />
                      </div>
                    </div>
                  </div>

                  {/* QUALIFICAÇÃO E ENDEREÇO RESIDENCIAL DO CONTRATADO */}
                  <div className="md:col-span-2 p-3.5 bg-sky-50/80 border-2 border-sky-300 rounded-lg space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-sky-950 flex items-center gap-1.5">
                          🏠 Qualificação & Endereço Residencial do CONTRATADO
                        </span>
                        <span className="text-[10px] bg-sky-200 text-sky-900 font-mono font-bold px-2 py-0.5 rounded border border-sky-300">
                          trabalhador_endereco_completo
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingClientModal(currentClient)}
                          className="text-[11px] font-medium text-sky-900 hover:text-black bg-white hover:bg-sky-100 px-2.5 py-1 rounded transition-colors border border-sky-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar Cadastro Completo</span>
                        </button>

                        {onUpdateClients && (
                          <button
                            type="button"
                            onClick={() => {
                              const updatedClient: ClientRecord = {
                                ...currentClient,
                                name: customParams.trabalhador_nome || currentClient.name,
                                profession: customParams.trabalhador_profissao || currentClient.profession,
                                documentNumber: customParams.trabalhador_cpf || currentClient.documentNumber,
                                address: {
                                  ...currentClient.address,
                                  street: customParams.trabalhador_endereco_completo || currentClient.address.street,
                                },
                              };
                              const newClients = clients.map((c) => (c.id === currentClient.id ? updatedClient : c));
                              onUpdateClients(newClients);
                              setCollaboratorSaveMsg(`Endereço residencial e dados de "${updatedClient.name}" salvos no cadastro permanente!`);
                              setTimeout(() => setCollaboratorSaveMsg(null), 3500);
                            }}
                            className="text-[11px] font-bold text-sky-900 hover:text-black bg-sky-200 hover:bg-sky-300 px-2.5 py-1 rounded transition-colors border border-sky-300 flex items-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                            <span>Salvar no Cadastro do Colaborador</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-sky-900 leading-relaxed">
                      💡 <strong>Endereço do Contratado:</strong> Preencha ou edite abaixo o endereço residencial do prestador. Este campo substitui exatamente no contrato o trecho: <code>residente em: [Endereço do Contratado], doravante denominado CONTRATADO</code>.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-800">
                          Nome do Contratado
                        </label>
                        <input
                          type="text"
                          value={customParams.trabalhador_nome}
                          onChange={(e) => setCustomParams({ ...customParams, trabalhador_nome: e.target.value })}
                          placeholder="Ex: REGINALDO DE CAMPOS SILVA"
                          className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 bg-white font-bold uppercase"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-800">
                          Profissão do Contratado
                        </label>
                        <input
                          type="text"
                          value={customParams.trabalhador_profissao}
                          onChange={(e) => setCustomParams({ ...customParams, trabalhador_profissao: e.target.value })}
                          placeholder="Ex: autônomo, técnico de campo"
                          className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-800">
                          CPF do Contratado
                        </label>
                        <input
                          type="text"
                          value={customParams.trabalhador_cpf}
                          onChange={(e) => setCustomParams({ ...customParams, trabalhador_cpf: e.target.value })}
                          placeholder="Ex: 735.702.731-72"
                          className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 bg-white font-mono"
                        />
                      </div>

                      <div className="md:col-span-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-neutral-900 flex items-center gap-1.5">
                            <span>Endereço Residencial do Contratado (Rua, nº, Bairro, Cidade/UF, CEP)</span>
                            <span className="text-[9px] bg-sky-700 text-white font-mono px-1.5 py-0.2 rounded font-normal">
                              trabalhador_endereco_completo
                            </span>
                          </label>
                          {currentClient?.address?.street && (
                            <button
                              type="button"
                              onClick={() => setCustomParams({ ...customParams, trabalhador_endereco_completo: formatCollaboratorAddress(currentClient) })}
                              className="text-[10px] text-sky-800 hover:underline cursor-pointer"
                            >
                              Restaurar endereço original do cadastro
                            </button>
                          )}
                        </div>

                        {/* Quick ViaCEP Bar for Contract */}
                        <div className="flex items-center gap-2 p-2 bg-white/90 border border-sky-300 rounded text-xs flex-wrap shadow-2xs">
                          <span className="text-[11px] font-semibold text-sky-950 whitespace-nowrap flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-sky-700" />
                            <span>Preenchimento rápido via CEP:</span>
                          </span>
                          <input
                            type="text"
                            placeholder="00000-000"
                            value={quickContractorCep}
                            maxLength={9}
                            onChange={(e) => setQuickContractorCep(formatCep(e.target.value))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleLookupQuickContractorCep();
                              }
                            }}
                            className="bg-white border border-sky-300 rounded px-2 py-1 text-xs font-mono w-28 focus:outline-sky-800"
                          />
                          <button
                            type="button"
                            onClick={() => handleLookupQuickContractorCep()}
                            disabled={isLoadingQuickContractorCep || quickContractorCep.replace(/\D/g, '').length !== 8}
                            className="px-2.5 py-1 bg-sky-900 hover:bg-sky-800 disabled:bg-sky-300 text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {isLoadingQuickContractorCep ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>Consultando...</span>
                              </>
                            ) : (
                              <span>Preencher Endereço do Contrato</span>
                            )}
                          </button>
                          {quickContractorCepMsg && (
                            <span className="text-[11px] font-medium text-emerald-800 ml-1">
                              ✓ {quickContractorCepMsg}
                            </span>
                          )}
                        </div>

                        <input
                          type="text"
                          value={customParams.trabalhador_endereco_completo}
                          onChange={(e) => setCustomParams({ ...customParams, trabalhador_endereco_completo: e.target.value })}
                          placeholder="Ex: R CARLOS DE CASTILHO S N LT 04 QD, S/N, Centro Sul, Várzea Grande, MT, - CEP: 78125-722"
                          className="w-full border-2 border-sky-400 bg-white rounded p-2.5 text-xs focus:outline-neutral-900 font-medium text-neutral-900 shadow-2xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-1">
                    <label className="font-semibold text-neutral-700">
                      Atividades Detalhadas / Escopo dos Serviços (Cláusula 1ª)
                    </label>
                    <textarea
                      rows={3}
                      value={customParams.servicos_atividades_detalhadas}
                      onChange={(e) => setCustomParams({ ...customParams, servicos_atividades_detalhadas: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 leading-relaxed"
                      placeholder="Descrição detalhada das tarefas e atividades executadas..."
                    />
                  </div>
                  {/* Prazo de Conclusão / Vigência (Cláusula 2ª) */}
                  <div className="space-y-2 p-3 bg-neutral-50 rounded border border-neutral-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <label className="font-bold text-neutral-800 text-xs flex items-center gap-1.5">
                        <span>⏱️ Prazo de Conclusão / Vigência (Cláusula 2ª)</span>
                        <span className="text-[9px] bg-neutral-200 text-neutral-700 font-mono px-1.5 py-0.2 rounded font-normal">
                          prazo_contrato_extenso
                        </span>
                      </label>
                      <span className="text-[10px] text-neutral-500 font-medium">
                        Selecione um prazo padrão ou digite livremente
                      </span>
                    </div>

                    {/* Quick selection pills for standard terms */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {STANDARD_CONTRACT_TERMS.map((term) => {
                        const isSelected = customParams.prazo_contrato_extenso === term.value;
                        return (
                          <button
                            key={term.value}
                            type="button"
                            onClick={() => setCustomParams({ ...customParams, prazo_contrato_extenso: term.value })}
                            className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-neutral-900 text-white font-bold border-neutral-900 shadow-2xs'
                                : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100 hover:border-neutral-400 font-medium'
                            }`}
                          >
                            {term.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customParams.prazo_contrato_extenso}
                        onChange={(e) => setCustomParams({ ...customParams, prazo_contrato_extenso: e.target.value })}
                        placeholder="Ex: 2 (dois) meses, 60 (sessenta) dias, etc."
                        className="w-full border border-neutral-300 bg-white rounded p-2 text-xs focus:outline-neutral-900 font-semibold"
                      />
                    </div>

                    {/* Preview box for Cláusula 2ª */}
                    <div className="p-2 bg-amber-50/70 border border-amber-200/80 rounded text-[11px] text-amber-950 leading-relaxed">
                      <span className="font-semibold text-amber-900">Prévia no Contrato (Cláusula 2ª): </span>
                      <span>...entregues no prazo máximo de </span>
                      <strong className="text-amber-900 underline">{customParams.prazo_contrato_extenso || '2 (dois) meses'}</strong>
                      <span>, contados a partir de </span>
                      <strong className="text-amber-900 underline">{customParams.data_inicio_contrato || formatDateStringToLongPT(customParams.trabalhador_admissao)}</strong>.
                    </div>
                  </div>

                  {/* Data de Início da Empreitada (Cláusula 2ª) */}
                  <div className="space-y-1.5 p-3 bg-neutral-50 rounded border border-neutral-200">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-neutral-800 text-xs flex items-center gap-1.5">
                        <span>📅 Data de Início da Empreitada (Cláusula 2ª)</span>
                        <span className="text-[9px] bg-sky-100 text-sky-800 font-mono px-1.5 py-0.2 rounded font-normal">
                          A partir da Admissão
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomParams({
                            ...customParams,
                            data_inicio_contrato: formatDateStringToLongPT(customParams.trabalhador_admissao),
                          })
                        }
                        className="text-[10px] text-sky-700 hover:text-sky-900 underline cursor-pointer"
                        title="Restaurar a partir da Data de Admissão informada"
                      >
                        Sincronizar com Admissão ({formatDateStringToLongPT(customParams.trabalhador_admissao)})
                      </button>
                    </div>
                    <input
                      type="text"
                      value={customParams.data_inicio_contrato}
                      onChange={(e) => setCustomParams({ ...customParams, data_inicio_contrato: e.target.value })}
                      placeholder="Ex: 23 de março de 2026"
                      className="w-full border border-neutral-300 bg-white rounded p-2 text-xs focus:outline-neutral-900 font-semibold"
                    />
                    <p className="text-[10px] text-neutral-500">
                      Sempre sincronizada automaticamente com a data de admissão do colaborador.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Valor da Diária por Extenso (Cláusula 3ª)</label>
                    <input
                      type="text"
                      value={customParams.valor_diaria_extenso}
                      onChange={(e) => setCustomParams({ ...customParams, valor_diaria_extenso: e.target.value })}
                      placeholder="Ex: R$ 200,00 (duzentos reais)"
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-semibold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Periodicidade do Pagamento (Cláusula 3ª)</label>
                    <input
                      type="text"
                      value={customParams.periodicidade_pagamento}
                      onChange={(e) => setCustomParams({ ...customParams, periodicidade_pagamento: e.target.value })}
                      placeholder="Ex: semanalmente, quinzenalmente, mensalmente"
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>

                  {/* Data de Assinatura do Contrato */}
                  <div className="space-y-1.5 p-3 bg-neutral-50 rounded border border-neutral-200">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-neutral-800 text-xs flex items-center gap-1.5">
                        <span>📍 Data de Assinatura do Contrato (Fechamento)</span>
                        <span className="text-[9px] bg-sky-100 text-sky-800 font-mono px-1.5 py-0.2 rounded font-normal">
                          A partir da Admissão
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomParams({
                            ...customParams,
                            data_assinatura_contrato: formatDateStringToLongPT(customParams.trabalhador_admissao),
                          })
                        }
                        className="text-[10px] text-sky-700 hover:text-sky-900 underline cursor-pointer"
                        title="Restaurar a partir da Data de Admissão informada"
                      >
                        Sincronizar com Admissão ({formatDateStringToLongPT(customParams.trabalhador_admissao)})
                      </button>
                    </div>
                    <input
                      type="text"
                      value={customParams.data_assinatura_contrato}
                      onChange={(e) => setCustomParams({ ...customParams, data_assinatura_contrato: e.target.value })}
                      placeholder="Ex: 23 de março de 2026"
                      className="w-full border border-neutral-300 bg-white rounded p-2 text-xs focus:outline-neutral-900 font-semibold"
                    />
                    <div className="p-2 bg-neutral-100/80 rounded text-[11px] text-neutral-700">
                      <span className="font-semibold text-neutral-800">Assinatura no Contrato: </span>
                      <span className="font-mono text-neutral-900">
                        {customParams.empresa_cidade || currentCompany.address.city}, {customParams.empresa_estado || currentCompany.address.state}, {customParams.data_assinatura_contrato}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Foro / Comarca Eleita (Cláusula 9ª)</label>
                    <input
                      type="text"
                      value={customParams.foro_comarca}
                      onChange={(e) => setCustomParams({ ...customParams, foro_comarca: e.target.value })}
                      placeholder="Ex: Várzea Grande"
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                </>
              )}

              {currentTemplate.id === 'tpl-proposta-comercial' && (
                <>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Validade da Proposta</label>
                    <input
                      type="text"
                      value={customParams.validade_proposta}
                      onChange={(e) => setCustomParams({ ...customParams, validade_proposta: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Prazo de Entrega / Mobilização</label>
                    <input
                      type="text"
                      value={customParams.prazo_entrega}
                      onChange={(e) => setCustomParams({ ...customParams, prazo_entrega: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                </>
              )}

              {currentTemplate.id === 'tpl-termo-quitacao' && (
                <>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Número da Nota Fiscal (NF-e)</label>
                    <input
                      type="text"
                      value={customParams.nota_fiscal_numero}
                      onChange={(e) => setCustomParams({ ...customParams, nota_fiscal_numero: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Data da Liquidação / Pagamento</label>
                    <input
                      type="text"
                      value={customParams.data_pagamento}
                      onChange={(e) => setCustomParams({ ...customParams, data_pagamento: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <label className="font-semibold text-neutral-700">Referência do Pagamento</label>
                    <input
                      type="text"
                      value={customParams.referencia_pagamento}
                      onChange={(e) => setCustomParams({ ...customParams, referencia_pagamento: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                </>
              )}

              {currentTemplate.id === 'tpl-relatorio-tecnico' && (
                <>
                  <div className="md:col-span-2 space-y-1">
                    <label className="font-semibold text-neutral-700">Título do Laudo / Objeto de Vistoria</label>
                    <input
                      type="text"
                      value={customParams.titulo_laudo}
                      onChange={(e) => setCustomParams({ ...customParams, titulo_laudo: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Responsável Técnico</label>
                    <input
                      type="text"
                      value={customParams.responsavel_tecnico}
                      onChange={(e) => setCustomParams({ ...customParams, responsavel_tecnico: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-neutral-700">Registro Profissional (CREA / CAU)</label>
                    <input
                      type="text"
                      value={customParams.registro_profissional}
                      onChange={(e) => setCustomParams({ ...customParams, registro_profissional: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 font-mono"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <label className="font-semibold text-neutral-700">Parecer Conclusivo</label>
                    <textarea
                      rows={2}
                      value={customParams.parecer_conclusivo}
                      onChange={(e) => setCustomParams({ ...customParams, parecer_conclusivo: e.target.value })}
                      className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4">
            <button
              onClick={() => setCurrentStep(2)}
              className="px-4 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors"
            >
              Voltar ao Destinatário
            </button>

            <button
              onClick={() => setCurrentStep(4)}
              className="px-6 py-2.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-2 shadow-xs"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Gerar e Visualizar Documento Padronizado</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Realistic Document Preview & PDF Export */}
      {currentStep === 4 && (
        <DocumentPreview
          template={currentTemplate}
          client={currentClient}
          company={currentCompany}
          onUpdateCompany={onUpdateCompany}
          documentNumber={documentNumber}
          interpolatedHtml={interpolation.result}
          items={currentTemplate.requiresItemsTable ? selectedItems : undefined}
          epiItems={epiList}
          totalValue={currentTemplate.requiresItemsTable ? calculatedGrandTotal : 0}
          initialShowHeader={
            currentTemplate.id === 'tpl-contrato-servicos-temporario'
              ? customParams.exibir_cabecalho_empresa === 'true'
              : true
          }
          onBack={() => setCurrentStep(3)}
          onSaveToHistory={handleSaveToHistory}
        />
      )}

      {/* Quick Edit Modal for Collaborator Characterization */}
      {editingClientModal && (
        <div className="fixed inset-0 bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Editar Cadastro e Caracterização do Colaborador
                </h3>
                <p className="text-xs text-neutral-500">
                  Atualize os dados ocupacionais e pessoais para este e futuros documentos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingClientModal(null)}
                className="text-neutral-400 hover:text-neutral-700 p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!onUpdateClients || !editingClientModal) return;
                const newClients = clients.map((c) =>
                  c.id === editingClientModal.id ? editingClientModal : c
                );
                onUpdateClients(newClients);
                const updatedAddr = formatCollaboratorAddress(editingClientModal);
                setCustomParams((prev) => ({
                  ...prev,
                  trabalhador_nome: editingClientModal.name,
                  trabalhador_cpf: editingClientModal.documentNumber,
                  trabalhador_rg: editingClientModal.rg || prev.trabalhador_rg,
                  trabalhador_ctps: editingClientModal.ctps || prev.trabalhador_ctps,
                  trabalhador_matricula: editingClientModal.employeeCode || prev.trabalhador_matricula,
                  trabalhador_cargo: editingClientModal.jobRole || prev.trabalhador_cargo,
                  trabalhador_setor: editingClientModal.sector || prev.trabalhador_setor,
                  trabalhador_admissao: editingClientModal.admissionDate || prev.trabalhador_admissao,
                  trabalhador_endereco_completo: updatedAddr || prev.trabalhador_endereco_completo,
                }));
                setCollaboratorSaveMsg(`Cadastro e endereço de "${editingClientModal.name}" atualizados com sucesso!`);
                setTimeout(() => setCollaboratorSaveMsg(null), 4000);
                setEditingClientModal(null);
              }}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-semibold text-neutral-700">Nome Completo do Colaborador</label>
                  <input
                    type="text"
                    required
                    value={editingClientModal.name}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, name: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 uppercase font-bold text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">CPF</label>
                  <input
                    type="text"
                    required
                    value={editingClientModal.documentNumber}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, documentNumber: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">RG e Órgão Emissor</label>
                  <input
                    type="text"
                    value={editingClientModal.rg || ''}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, rg: e.target.value })}
                    placeholder="Ex: 2.889.012 SSP/MT"
                    className="w-full border border-neutral-300 rounded p-2 font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">CTPS e Série</label>
                  <input
                    type="text"
                    value={editingClientModal.ctps || ''}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, ctps: e.target.value })}
                    placeholder="Ex: 914428 Série 0040-MT"
                    className="w-full border border-neutral-300 rounded p-2 font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Matrícula / Código</label>
                  <input
                    type="text"
                    value={editingClientModal.employeeCode || ''}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, employeeCode: e.target.value })}
                    placeholder="Ex: MB-0016"
                    className="w-full border border-neutral-300 rounded p-2 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="font-semibold text-neutral-700">Cargo / Função Formal</label>
                  <input
                    type="text"
                    value={editingClientModal.jobRole || ''}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, jobRole: e.target.value })}
                    placeholder="Ex: AUXILIAR DE PRODUÇÃO E MONITORAMENTO"
                    className="w-full border border-neutral-300 rounded p-2 uppercase font-semibold text-xs"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="font-semibold text-neutral-700">Setor Operacional / Departamento</label>
                  <input
                    type="text"
                    value={editingClientModal.sector || ''}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, sector: e.target.value })}
                    placeholder="Ex: Operações & Monitoramento Ambiental"
                    className="w-full border border-neutral-300 rounded p-2 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Data de Admissão</label>
                  <input
                    type="text"
                    value={editingClientModal.admissionDate || ''}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, admissionDate: e.target.value })}
                    placeholder="DD/MM/AAAA"
                    className="w-full border border-neutral-300 rounded p-2 font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-neutral-700">Telefone / Contato</label>
                  <input
                    type="text"
                    value={editingClientModal.phone}
                    onChange={(e) => setEditingClientModal({ ...editingClientModal, phone: e.target.value })}
                    className="w-full border border-neutral-300 rounded p-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-neutral-900" />
                      <span>Endereço Residencial do Colaborador (Contratado)</span>
                    </span>
                    <span className="text-[10px] text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 font-medium">
                      ViaCEP Integrado
                    </span>
                  </div>

                  {/* CEP Input with ViaCEP */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-neutral-700 text-xs">CEP Residencial</label>
                      <span className="text-[10px] text-neutral-500">Digite 8 dígitos para preencher o endereço</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingClientModal.address?.zipCode || ''}
                        onChange={(e) => {
                          const formatted = formatCep(e.target.value);
                          setEditingClientModal({
                            ...editingClientModal,
                            address: { ...(editingClientModal.address || { street: '', number: '', complement: '', neighborhood: '', city: '', state: '' }), zipCode: formatted }
                          });
                          if (formatted.replace(/\D/g, '').length === 8) {
                            handleLookupEditClientCep(formatted);
                          }
                        }}
                        onBlur={() => {
                          if ((editingClientModal.address?.zipCode || '').replace(/\D/g, '').length === 8) {
                            handleLookupEditClientCep();
                          }
                        }}
                        placeholder="Ex: 78093-570"
                        className="w-48 border border-neutral-300 rounded p-2 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleLookupEditClientCep()}
                        disabled={isLoadingEditClientCep || (editingClientModal.address?.zipCode || '').replace(/\D/g, '').length !== 8}
                        className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-300 text-white rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {isLoadingEditClientCep ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Buscando...</span>
                          </>
                        ) : (
                          <>
                            <Search className="w-3.5 h-3.5" />
                            <span>Buscar no ViaCEP</span>
                          </>
                        )}
                      </button>
                    </div>
                    {editClientCepMsg && (
                      <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{editClientCepMsg}</span>
                      </p>
                    )}
                    {editClientCepError && (
                      <p className="text-[11px] text-red-600 font-medium flex items-center gap-1 mt-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>{editClientCepError}</span>
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="font-semibold text-neutral-700">Rua / Logradouro</label>
                      <input
                        type="text"
                        value={editingClientModal.address?.street || ''}
                        onChange={(e) => setEditingClientModal({
                          ...editingClientModal,
                          address: { ...(editingClientModal.address || { number: '', complement: '', neighborhood: '', city: '', state: '', zipCode: '' }), street: e.target.value }
                        })}
                        placeholder="Ex: Rua 4"
                        className="w-full border border-neutral-300 rounded p-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700">Número</label>
                      <input
                        type="text"
                        value={editingClientModal.address?.number || ''}
                        onChange={(e) => setEditingClientModal({
                          ...editingClientModal,
                          address: { ...(editingClientModal.address || { street: '', complement: '', neighborhood: '', city: '', state: '', zipCode: '' }), number: e.target.value }
                        })}
                        placeholder="Ex: 588 ou S/N"
                        className="w-full border border-neutral-300 rounded p-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700">Complemento / Quadra</label>
                      <input
                        type="text"
                        value={editingClientModal.address?.complement || ''}
                        onChange={(e) => setEditingClientModal({
                          ...editingClientModal,
                          address: { ...(editingClientModal.address || { street: '', number: '', neighborhood: '', city: '', state: '', zipCode: '' }), complement: e.target.value }
                        })}
                        placeholder="Ex: QUADRA 04"
                        className="w-full border border-neutral-300 rounded p-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700">Bairro</label>
                      <input
                        type="text"
                        value={editingClientModal.address?.neighborhood || ''}
                        onChange={(e) => setEditingClientModal({
                          ...editingClientModal,
                          address: { ...(editingClientModal.address || { street: '', number: '', complement: '', city: '', state: '', zipCode: '' }), neighborhood: e.target.value }
                        })}
                        placeholder="Ex: OSMAR CABRAL"
                        className="w-full border border-neutral-300 rounded p-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700">Cidade</label>
                      <input
                        type="text"
                        value={editingClientModal.address?.city || ''}
                        onChange={(e) => setEditingClientModal({
                          ...editingClientModal,
                          address: { ...(editingClientModal.address || { street: '', number: '', complement: '', neighborhood: '', state: '', zipCode: '' }), city: e.target.value }
                        })}
                        placeholder="Ex: CUIABA"
                        className="w-full border border-neutral-300 rounded p-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-neutral-700">Estado (UF)</label>
                      <input
                        type="text"
                        value={editingClientModal.address?.state || ''}
                        onChange={(e) => setEditingClientModal({
                          ...editingClientModal,
                          address: { ...(editingClientModal.address || { street: '', number: '', complement: '', neighborhood: '', city: '', zipCode: '' }), state: e.target.value.toUpperCase() }
                        })}
                        placeholder="Ex: MT"
                        className="w-full border border-neutral-300 rounded p-2 text-xs uppercase font-mono"
                        maxLength={2}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setEditingClientModal(null)}
                  className="px-4 py-2 border border-neutral-300 rounded text-neutral-700 hover:bg-neutral-50 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-neutral-900 text-white rounded text-xs font-semibold hover:bg-neutral-800 flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Dados Cadastrais</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Institutional Company Header Logo Modal */}
      {onUpdateCompany && (
        <CompanyLogoModal
          isOpen={isCompanyLogoModalOpen}
          onClose={() => setIsCompanyLogoModalOpen(false)}
          company={currentCompany}
          onUpdateCompany={(updated) => {
            onUpdateCompany(updated);
          }}
        />
      )}
    </div>
  );
};
