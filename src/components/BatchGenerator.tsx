import React, { useState, useMemo } from 'react';
import { 
  Layers, 
  Check, 
  Download, 
  Printer, 
  Eye, 
  CheckCircle2, 
  AlertCircle, 
  FileText, 
  Users, 
  Sparkles, 
  ArrowRight, 
  ShieldCheck, 
  Loader2, 
  HardHat, 
  FolderArchive,
  BookTemplate,
  Building2,
  Image as ImageIcon,
  Archive
} from 'lucide-react';
import JSZip from 'jszip';
import { generatePdfBlobFromElement, downloadBlob } from '../utils/pdfExport';
import { DocumentTemplate, ClientRecord, CompanyProfile, ServiceItem } from '../types';
import { 
  buildVariableMap, 
  interpolateContent, 
  generateDocumentNumber, 
  formatCurrencyBRL, 
  numberToCurrencyWordsPT,
  formatDateStringToLongPT,
  STANDARD_CONTRACT_TERMS
} from '../utils/documentEngine';
import { defaultEpiList } from '../data/mockDatabase';
import { DocumentPreview } from './DocumentPreview';
import { CompanyLogoModal } from './CompanyLogoModal';
import {
  buildFlatAttachmentFileName,
  buildIntegrationManifestText,
  getClientDocumentStats,
  sanitizeFileName,
} from '../utils/documentExpiration';
import { fetchDocumentBlob } from '../utils/apiClient';

interface BatchGeneratorProps {
  templates: DocumentTemplate[];
  clients: ClientRecord[];
  company: CompanyProfile;
  companies?: CompanyProfile[];
  onUpdateCompany?: (company: CompanyProfile) => void;
  services: ServiceItem[];
  onBatchGenerated: (documents: any[]) => void;
  expirationWarningDays?: number;
}

export const BatchGenerator: React.FC<BatchGeneratorProps> = ({
  templates,
  clients,
  company,
  companies = [company],
  onUpdateCompany,
  services,
  onBatchGenerated,
  expirationWarningDays = 30,
}) => {
  // Mode: 'one_template_many_clients' (1 doc -> N pessoas) OR 'one_client_many_templates' (N docs -> 1 pessoa)
  const [generationMode, setGenerationMode] = useState<'one_template_many_clients' | 'one_client_many_templates'>('one_client_many_templates');

  // Selected Company
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(company.id);
  const currentCompany = useMemo(() => {
    return companies.find((c) => c.id === selectedCompanyId) || company;
  }, [companies, selectedCompanyId, company]);

  // Mode 1: 1 Template -> Many Clients
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || '');
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);

  // Mode 2: 1 Client -> Many Templates (Kit Documental / Dossiê Admissional)
  const [selectedSingleClientId, setSelectedSingleClientId] = useState<string>(
    clients.find(c => c.isEmployee && c.companyId === currentCompany.id)?.id || clients[0]?.id || ''
  );
  const [selectedKitTemplateIds, setSelectedKitTemplateIds] = useState<string[]>([
    'tpl-contrato-servicos-temporario',
    'tpl-ficha-epi',
    'tpl-nr01-ordem-servico',
    'tpl-nr06-termo-treinamento'
  ]);
  const [contractTerm, setContractTerm] = useState<string>('2 (dois) meses');

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [completedBatch, setCompletedBatch] = useState<any[] | null>(null);
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [isCompanyLogoModalOpen, setIsCompanyLogoModalOpen] = useState<boolean>(false);
  const [isExportingZip, setIsExportingZip] = useState<boolean>(false);
  const [includePersonalAttachments, setIncludePersonalAttachments] = useState<boolean>(true);
  const [zipProgress, setZipProgress] = useState({ current: 0, total: 0, currentTitle: '' });
  const [activeExportDoc, setActiveExportDoc] = useState<any | null>(null);
  const batchExportRef = React.useRef<HTMLDivElement>(null);

  const uniqueBatchClients = useMemo(() => {
    if (!completedBatch) return [] as ClientRecord[];
    const ids = new Set<string>(completedBatch.map((d) => d.clientId));
    return clients.filter((c) => ids.has(c.id));
  }, [completedBatch, clients]);

  const batchAttachmentsSummary = useMemo(() => {
    let attachedCount = 0;
    let expiredCount = 0;
    for (const cli of uniqueBatchClients) {
      const stats = getClientDocumentStats(cli, expirationWarningDays);
      attachedCount += stats.attachedFiles;
      expiredCount += stats.expired;
    }
    return { attachedCount, expiredCount };
  }, [uniqueBatchClients, expirationWarningDays]);

  const handleDownloadBatchZip = async () => {
    if (!completedBatch || completedBatch.length === 0) return;

    const attachmentsToBundle: Array<{ client: ClientRecord; doc: NonNullable<ClientRecord['documents']>[number] }> = [];
    if (includePersonalAttachments) {
      for (const cli of uniqueBatchClients) {
        for (const personalDoc of cli.documents || []) {
          if (personalDoc.hasFile) {
            attachmentsToBundle.push({ client: cli, doc: personalDoc });
          }
        }
      }
    }

    const totalSteps = completedBatch.length + attachmentsToBundle.length;
    setIsExportingZip(true);
    setZipProgress({ current: 0, total: totalSteps, currentTitle: 'Iniciando preparação dos arquivos...' });

    try {
      const zip = new JSZip();
      const usedNames = new Set<string>();

      const addFlatUniqueFile = (desiredName: string, content: Blob | string) => {
        let finalName = desiredName;
        let counter = 2;
        while (usedNames.has(finalName)) {
          const dotIdx = desiredName.lastIndexOf('.');
          const base = dotIdx > 0 ? desiredName.slice(0, dotIdx) : desiredName;
          const ext = dotIdx > 0 ? desiredName.slice(dotIdx) : '';
          finalName = `${base}_${counter}${ext}`;
          counter += 1;
        }
        usedNames.add(finalName);
        zip.file(finalName, content);
      };

      // 1. Add flat integration summary manifest(s) at root
      if (includePersonalAttachments) {
        for (const cli of uniqueBatchClients) {
          const safeClient = sanitizeFileName(cli.name).replace(/^_+|_+$/g, '');
          const manifest = buildIntegrationManifestText(cli, currentCompany.name, expirationWarningDays);
          addFlatUniqueFile(`00_Resumo_Integracao_${safeClient}.txt`, manifest);
        }
      }

      // 2. Render and add all generated PDFs at root
      for (let i = 0; i < completedBatch.length; i++) {
        const doc = completedBatch[i];
        setZipProgress({
          current: i + 1,
          total: totalSteps,
          currentTitle: `${doc.templateTitle} - ${doc.clientName}`,
        });

        setActiveExportDoc(doc);
        await new Promise((r) => setTimeout(r, 220));

        const container = batchExportRef.current;
        const a4El = container?.querySelector('#printable-a4-document') as HTMLElement | null;

        if (a4El) {
          const pdfBlob = await generatePdfBlobFromElement(a4El);
          const sanitizedClient = sanitizeFileName(doc.clientName || 'colaborador').replace(/^_+|_+$/g, '');
          const sanitizedTitle = sanitizeFileName(doc.templateTitle || 'documento').replace(/^_+|_+$/g, '');
          const prefix = String(i + 1).padStart(2, '0');
          const filename = `${prefix}_${doc.documentNumber}_${sanitizedClient}_${sanitizedTitle}.pdf`;
          addFlatUniqueFile(filename, pdfBlob);
        }
      }

      // 3. Fetch and add all collaborator personal attachments at root (flat folder)
      const multipleClientsInBatch = uniqueBatchClients.length > 1;
      for (let j = 0; j < attachmentsToBundle.length; j++) {
        const { client: cli, doc: personalDoc } = attachmentsToBundle[j];
        setZipProgress({
          current: completedBatch.length + j + 1,
          total: totalSteps,
          currentTitle: `Anexo pessoal: ${personalDoc.title} (${cli.name})`,
        });

        try {
          const fileBlob = await fetchDocumentBlob(personalDoc.id);
          const flatBaseName = buildFlatAttachmentFileName(personalDoc);
          const finalAttachmentName = multipleClientsInBatch
            ? `${sanitizeFileName(cli.name).replace(/^_+|_+$/g, '')}_${flatBaseName}`
            : flatBaseName;
          addFlatUniqueFile(finalAttachmentName, fileBlob);
        } catch {
          // Continue exporting remaining files if one attachment cannot be read
        }
      }

      setZipProgress((prev) => ({ ...prev, currentTitle: 'Gerando arquivo compactado (.ZIP)...' }));

      const zipFilename = generationMode === 'one_client_many_templates'
        ? `Kit_Integracao_${sanitizeFileName(currentSingleClient?.name || 'Colaborador').replace(/^_+|_+$/g, '')}_${Date.now()}.zip`
        : `Lote_Documentos_${completedBatch[0]?.documentNumber || 'Docs'}_${Date.now()}.zip`;

      const zipContent = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipContent, zipFilename);
    } catch (err) {
      console.error('Erro ao gerar arquivo compactado ZIP:', err);
    } finally {
      setIsExportingZip(false);
      setActiveExportDoc(null);
    }
  };

  // Active items
  const currentSingleClient = useMemo(() => {
    return clients.find((c) => c.id === selectedSingleClientId) || clients[0];
  }, [clients, selectedSingleClientId]);

  const selectedTemplateForMode1 = useMemo(() => {
    return templates.find((t) => t.id === selectedTemplateId) || templates[0];
  }, [templates, selectedTemplateId]);

  // Collaborators of current company
  const companyCollaborators = useMemo(() => {
    return clients.filter((c) => c.isEmployee && c.companyId === currentCompany.id);
  }, [clients, currentCompany.id]);

  // Mode 1: Toggle Client
  const handleToggleClient = (clientId: string) => {
    setSelectedClientIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId]
    );
  };

  const handleSelectAllClients = () => {
    if (selectedClientIds.length === clients.length) {
      setSelectedClientIds([]);
    } else {
      setSelectedClientIds(clients.map((c) => c.id));
    }
  };

  const handleSelectCompanyCollaborators = () => {
    setSelectedClientIds(companyCollaborators.map(c => c.id));
  };

  // Mode 2: Toggle Kit Template
  const handleToggleKitTemplate = (tplId: string) => {
    setSelectedKitTemplateIds((prev) =>
      prev.includes(tplId) ? prev.filter((id) => id !== tplId) : [...prev, tplId]
    );
  };

  const handleSelectFullAdmissionalKit = () => {
    setSelectedKitTemplateIds([
      'tpl-contrato-servicos-temporario',
      'tpl-ficha-epi',
      'tpl-nr01-ordem-servico',
      'tpl-nr06-termo-treinamento'
    ]);
  };

  const handleSelectOnlyContract = () => {
    setSelectedKitTemplateIds(['tpl-contrato-servicos-temporario']);
  };

  const handleSelectAllSstTemplates = () => {
    const sstIds = templates.filter(t => t.category === 'SST & EPI').map(t => t.id);
    setSelectedKitTemplateIds(sstIds);
  };

  const handleSelectAllTemplates = () => {
    if (selectedKitTemplateIds.length === templates.length) {
      setSelectedKitTemplateIds([]);
    } else {
      setSelectedKitTemplateIds(templates.map(t => t.id));
    }
  };

  // Run Batch Generation
  const handleRunBatch = () => {
    setIsProcessing(true);

    setTimeout(() => {
      let generatedList: any[] = [];

      if (generationMode === 'one_template_many_clients') {
        // 1 Document -> Multiple Clients
        const targetClients = clients.filter(c => selectedClientIds.includes(c.id));
        generatedList = targetClients.map((targetClient) => {
          const docNumber = generateDocumentNumber(
            selectedTemplateForMode1.category === 'SST & EPI'
              ? 'EPI'
              : selectedTemplateForMode1.category === 'Contratos'
              ? 'CTR'
              : 'DOC'
          );
          const totalAmount = 28500.0;
          
          const overrides: Record<string, string> = {
            numero_documento: docNumber,
            valor_total_formatado: formatCurrencyBRL(totalAmount),
            valor_total_extenso: numberToCurrencyWordsPT(totalAmount),
            foro_comarca: targetClient.address.city,
            empresa_signatario: currentCompany.signatureName || 'Marcus Vinicius Ferreira Marques',
            empresa_signatario_cargo: currentCompany.signatureRole || 'SÓCIO-ADMINISTRADOR',
            empresa_signatario_doc: currentCompany.signatureDocument || '015.661.571-10',
            prazo_contrato_extenso: contractTerm,
          };

          const varMap = buildVariableMap(targetClient, currentCompany, overrides);
          const { result } = interpolateContent(selectedTemplateForMode1.content, varMap);

          return {
            id: `batch-${Date.now()}-${targetClient.id}`,
            documentNumber: docNumber,
            template: selectedTemplateForMode1,
            templateId: selectedTemplateForMode1.id,
            templateTitle: selectedTemplateForMode1.title,
            category: selectedTemplateForMode1.category,
            client: targetClient,
            clientId: targetClient.id,
            clientName: targetClient.name,
            clientDocument: targetClient.documentNumber,
            company: currentCompany,
            generatedAt: new Date().toLocaleString('pt-BR'),
            status: 'Gerado',
            totalValue: totalAmount,
            renderedHtml: result,
          };
        });
      } else {
        // Multiple Documents -> 1 Single Collaborator (Dossiê / Kit SST)
        const targetTemplates = templates.filter(t => selectedKitTemplateIds.includes(t.id));
        generatedList = targetTemplates.map((tpl) => {
          const docNumber = generateDocumentNumber(
            tpl.category === 'SST & EPI' ? 'EPI' : tpl.category === 'Contratos' ? 'CTR' : 'DOC'
          );
          const totalAmount = 28500.0;

          const overrides: Record<string, string> = {
            numero_documento: docNumber,
            valor_total_formatado: formatCurrencyBRL(totalAmount),
            valor_total_extenso: numberToCurrencyWordsPT(totalAmount),
            foro_comarca: currentSingleClient.address.city,
            empresa_signatario: currentCompany.signatureName || 'Marcus Vinicius Ferreira Marques',
            empresa_signatario_cargo: currentCompany.signatureRole || 'SÓCIO-ADMINISTRADOR',
            empresa_signatario_doc: currentCompany.signatureDocument || '015.661.571-10',
            prazo_contrato_extenso: contractTerm,
          };

          const varMap = buildVariableMap(currentSingleClient, currentCompany, overrides);
          const { result } = interpolateContent(tpl.content, varMap);

          return {
            id: `kit-${Date.now()}-${tpl.id}`,
            documentNumber: docNumber,
            template: tpl,
            templateId: tpl.id,
            templateTitle: tpl.title,
            category: tpl.category,
            client: currentSingleClient,
            clientId: currentSingleClient.id,
            clientName: currentSingleClient.name,
            clientDocument: currentSingleClient.documentNumber,
            company: currentCompany,
            generatedAt: new Date().toLocaleString('pt-BR'),
            status: 'Gerado',
            totalValue: totalAmount,
            renderedHtml: result,
          };
        });
      }

      setCompletedBatch(generatedList);
      if (generatedList.length > 0) {
        setPreviewDoc(generatedList[0]);
      }
      onBatchGenerated(generatedList);
      setIsProcessing(false);
    }, 500);
  };

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-neutral-900">
            Automação de Documentos & Lotes
          </h2>
          <p className="text-xs text-neutral-500">
            Gere múltiplos documentos para um único colaborador (Kit SST/Admissional) ou um mesmo documento para vários colaboradores simultaneamente.
          </p>
        </div>

        {completedBatch && (
          <button
            onClick={() => {
              setCompletedBatch(null);
              setPreviewDoc(null);
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded self-start sm:self-auto transition-colors"
          >
            ← Configurar Nova Emissão
          </button>
        )}
      </div>

      {/* Emitting Company Header Bar */}
      <div className="bg-white border border-neutral-200 rounded p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs no-print">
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
              CNPJ: <span className="font-mono text-neutral-700 font-bold">{currentCompany.cnpj}</span> · {currentCompany.address.city}/{currentCompany.address.state} · Signatário: {currentCompany.signatureName}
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
              <span className="text-neutral-500 text-[11px]">Empresa Emissora:</span>
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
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

      {/* Mode Selection Tabs (Vários Documentos para 1 Colaborador vs 1 Documento para Vários) */}
      {!completedBatch && (
        <div className="bg-white border border-neutral-200 rounded p-1.5 flex flex-col sm:flex-row gap-1.5 shadow-xs">
          <button
            type="button"
            onClick={() => setGenerationMode('one_client_many_templates')}
            className={`flex-1 py-2.5 px-4 rounded text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              generationMode === 'one_client_many_templates'
                ? 'bg-neutral-900 text-white shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            <FolderArchive className="w-4 h-4" />
            <span>Vários Documentos para 1 Único Colaborador (Kit SST / Dossiê)</span>
          </button>

          <button
            type="button"
            onClick={() => setGenerationMode('one_template_many_clients')}
            className={`flex-1 py-2.5 px-4 rounded text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              generationMode === 'one_template_many_clients'
                ? 'bg-neutral-900 text-white shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>1 Documento para Vários Colaboradores (Emissão em Massa)</span>
          </button>
        </div>
      )}

      {/* FORM: MODE 2 -> VÁRIOS DOCUMENTOS PARA 1 COLABORADOR */}
      {!completedBatch && generationMode === 'one_client_many_templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Step 1: Select the Collaborator */}
          <div className="bg-white border border-neutral-200 rounded p-4 space-y-4">
            <div className="pb-2 border-b border-neutral-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                1. Selecione o Colaborador
              </h3>
              <p className="text-xs text-neutral-600 mt-0.5">
                Escolha o colaborador que receberá o pacote completo de documentos:
              </p>
            </div>

            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {clients.map((cli) => {
                const isSelected = cli.id === selectedSingleClientId;
                const isCollab = !!cli.isEmployee;

                return (
                  <div
                    key={cli.id}
                    onClick={() => setSelectedSingleClientId(cli.id)}
                    className={`p-3 rounded border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900'
                        : 'border-neutral-200 hover:border-neutral-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-900 block uppercase">
                        {cli.name}
                      </span>
                      {isSelected && (
                        <span className="w-4 h-4 bg-neutral-900 text-white rounded-full flex items-center justify-center text-[10px]">
                          ✓
                        </span>
                      )}
                    </div>
                    {cli.jobRole && (
                      <p className="text-[11px] text-neutral-700 font-semibold mt-0.5">
                        {cli.jobRole}
                      </p>
                    )}
                    <div className="flex items-center gap-2 text-[10px] text-neutral-500 font-mono mt-1">
                      <span>CPF: {cli.documentNumber}</span>
                      {cli.employeeCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Matrícula: {cli.employeeCode}</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 2: Select Document Templates for Kit */}
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-neutral-200">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  2. Escolha os Modelos do Kit para {currentSingleClient?.name}
                </h3>
                <p className="text-xs text-neutral-600">
                  Marque todos os documentos que devem ser emitidos juntos para este colaborador:
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleSelectFullAdmissionalKit}
                  className="text-xs text-neutral-900 font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded border border-emerald-300 transition-colors shadow-2xs"
                  title="Seleciona Contrato Temporário + Ficha EPI + OS NR-01 + Termo Treinamento NR-06"
                >
                  📋 Kit Completo Admissional (Contrato + SST)
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllSstTemplates}
                  className="text-xs text-neutral-800 font-semibold bg-neutral-100 hover:bg-neutral-200 px-2.5 py-1 rounded border border-neutral-200 transition-colors"
                >
                  🛡️ Apenas Pacote SST (NR-01 & NR-06)
                </button>
                <button
                  type="button"
                  onClick={handleSelectOnlyContract}
                  className="text-xs text-neutral-800 font-semibold bg-neutral-100 hover:bg-neutral-200 px-2.5 py-1 rounded border border-neutral-200 transition-colors"
                >
                  ✍️ Apenas Contrato
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllTemplates}
                  className="text-xs text-neutral-600 hover:text-neutral-900 underline font-medium ml-1"
                >
                  {selectedKitTemplateIds.length === templates.length ? 'Desmarcar Todos' : 'Marcar Todos'}
                </button>
                <span className="text-xs font-mono font-semibold text-neutral-900 ml-1">
                  {selectedKitTemplateIds.length} selecionados
                </span>
              </div>
            </div>

            {/* Template Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {templates.map((tpl) => {
                const isChecked = selectedKitTemplateIds.includes(tpl.id);
                return (
                  <div
                    key={tpl.id}
                    onClick={() => handleToggleKitTemplate(tpl.id)}
                    className={`p-3.5 border rounded cursor-pointer transition-all flex items-start gap-3 ${
                      isChecked
                        ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900/10'
                        : 'border-neutral-200 bg-white hover:border-neutral-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded border mt-0.5 flex items-center justify-center shrink-0 ${
                      isChecked ? 'bg-neutral-900 border-neutral-900 text-white' : 'border-neutral-300 bg-white'
                    }`}>
                      {isChecked && <Check className="w-3 h-3" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-xs text-neutral-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                          {tpl.category}
                        </span>
                        <span className="font-mono text-[10px]">v{tpl.version}</span>
                      </div>
                      <p className="text-xs font-bold text-neutral-900 mt-0.5">
                        {tpl.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 line-clamp-2 mt-1">
                        {tpl.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Configuração de Prazo se o Contrato de Empreitada estiver selecionado */}
            {selectedKitTemplateIds.includes('tpl-contrato-servicos-temporario') && (
              <div className="p-3 bg-neutral-50 rounded border border-neutral-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                    <span>⏱️ Prazo do Contrato de Empreitada / Temporário (Cláusula 2ª)</span>
                  </span>
                  <span className="text-[10px] text-neutral-500 font-medium">
                    📅 Início e assinatura: Data de Admissão ({currentSingleClient?.admissionDate || '23/03/2026'})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {STANDARD_CONTRACT_TERMS.map((term) => (
                    <button
                      key={term.value}
                      type="button"
                      onClick={() => setContractTerm(term.value)}
                      className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                        contractTerm === term.value
                          ? 'bg-neutral-900 text-white font-bold border-neutral-900 shadow-2xs'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100 font-medium'
                      }`}
                    >
                      {term.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={contractTerm}
                    onChange={(e) => setContractTerm(e.target.value)}
                    placeholder="Ex: 2 (dois) meses"
                    className="w-full border border-neutral-300 bg-white rounded p-1.5 text-xs font-semibold focus:outline-neutral-900"
                  />
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
              <div className="text-xs text-neutral-600">
                Colaborador selecionado: <strong className="text-neutral-900">{currentSingleClient?.name}</strong>
              </div>

              <button
                type="button"
                onClick={handleRunBatch}
                disabled={isProcessing || selectedKitTemplateIds.length === 0}
                className="px-6 py-2.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-400 rounded transition-colors flex items-center gap-2 shadow-xs"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Processando Kit Documental...</span>
                  </>
                ) : (
                  <>
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span>Gerar Kit de {selectedKitTemplateIds.length} Documentos para {currentSingleClient?.name.split(' ')[0]}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FORM: MODE 1 -> 1 DOCUMENTO PARA VÁRIOS COLABORADORES */}
      {!completedBatch && generationMode === 'one_template_many_clients' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Step 1: Select Template */}
          <div className="bg-white border border-neutral-200 rounded p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                1. Selecione o Modelo Base
              </h3>
              <span className="text-[11px] font-mono text-neutral-500">
                {templates.length} disponíveis
              </span>
            </div>

            <div className="space-y-2">
              {templates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId;
                return (
                  <div
                    key={tpl.id}
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`p-3 rounded border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'border-neutral-900 bg-neutral-50'
                        : 'border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-neutral-500">
                      <span>{tpl.category}</span>
                      <span className="font-mono text-[10px]">v{tpl.version}</span>
                    </div>
                    <p className="text-xs font-bold text-neutral-900 mt-0.5">
                      {tpl.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 line-clamp-2 mt-1">
                      {tpl.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 2: Select Clients to Batch */}
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-neutral-200">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  2. Registros do Banco de Dados
                </h3>
                <p className="text-xs text-neutral-600">
                  Selecione quais colaboradores ou clientes receberão a emissão deste modelo:
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={handleSelectCompanyCollaborators}
                  className="text-xs text-neutral-900 hover:underline font-semibold bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200"
                >
                  Colaboradores de {currentCompany.tradeName || currentCompany.name} ({companyCollaborators.length})
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllClients}
                  className="text-xs text-neutral-600 hover:text-neutral-900 underline font-medium"
                >
                  {selectedClientIds.length === clients.length ? 'Desmarcar Todos' : 'Marcar Todos'}
                </button>
                <span className="text-xs font-mono font-semibold text-neutral-900">
                  {selectedClientIds.length} selecionados
                </span>
              </div>
            </div>

            {/* Client Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {clients.map((cli) => {
                const isChecked = selectedClientIds.includes(cli.id);
                return (
                  <div
                    key={cli.id}
                    onClick={() => handleToggleClient(cli.id)}
                    className={`p-3 border rounded cursor-pointer transition-all flex items-start gap-3 ${
                      isChecked
                        ? 'border-neutral-900 bg-neutral-50'
                        : 'border-neutral-200 bg-white hover:border-neutral-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded border mt-0.5 flex items-center justify-center shrink-0 ${
                      isChecked ? 'bg-neutral-900 border-neutral-900 text-white' : 'border-neutral-300'
                    }`}>
                      {isChecked && <Check className="w-3 h-3" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-xs text-neutral-500">
                        <span className="font-mono text-[10px]">{cli.documentType}: {cli.documentNumber}</span>
                        {cli.isEmployee && (
                          <span className="text-[10px] text-emerald-800 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            Colaborador
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-neutral-900 truncate mt-0.5">
                        {cli.name}
                      </p>
                      {cli.jobRole && (
                        <p className="text-[11px] text-neutral-700 font-semibold truncate mt-0.5">
                          {cli.jobRole}
                        </p>
                      )}
                      <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                        {cli.address.city}/{cli.address.state}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Configuração de Prazo se o Modelo selecionado for o Contrato de Empreitada */}
            {selectedTemplateId === 'tpl-contrato-servicos-temporario' && (
              <div className="p-3 bg-neutral-50 rounded border border-neutral-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                    <span>⏱️ Prazo de Vigência dos Contratos em Lote (Cláusula 2ª)</span>
                  </span>
                  <span className="text-[10px] text-neutral-500 font-medium">
                    📅 Início e assinatura: calculados individualmente a partir da Admissão de cada pessoa
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {STANDARD_CONTRACT_TERMS.map((term) => (
                    <button
                      key={term.value}
                      type="button"
                      onClick={() => setContractTerm(term.value)}
                      className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer ${
                        contractTerm === term.value
                          ? 'bg-neutral-900 text-white font-bold border-neutral-900 shadow-2xs'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100 font-medium'
                      }`}
                    >
                      {term.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={contractTerm}
                    onChange={(e) => setContractTerm(e.target.value)}
                    placeholder="Ex: 2 (dois) meses"
                    className="w-full border border-neutral-300 bg-white rounded p-1.5 text-xs font-semibold focus:outline-neutral-900"
                  />
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
              <span className="text-xs text-neutral-500">
                Modelo: <strong>{selectedTemplateForMode1.title}</strong>
              </span>

              <button
                type="button"
                onClick={handleRunBatch}
                disabled={isProcessing || selectedClientIds.length === 0}
                className="px-6 py-2.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-400 rounded transition-colors flex items-center gap-2 shadow-xs"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Gerando Documentos...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-3.5 h-3.5" />
                    <span>Gerar {selectedClientIds.length} Documentos em Lote</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COMPLETED BATCH VIEW */}
      {completedBatch && (
        <div className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 p-4 rounded space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">
                    {generationMode === 'one_client_many_templates'
                      ? `Kit Documental de ${completedBatch.length} arquivos gerado para ${currentSingleClient.name}!`
                      : `Lote de ${completedBatch.length} documentos emitido com sucesso!`}
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Todos os arquivos foram renderizados com o cabeçalho institucional oficial de <strong>{currentCompany.name}</strong>.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadBatchZip}
                  disabled={isExportingZip}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-400 rounded transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  {isExportingZip ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Compactando ({zipProgress.current}/{zipProgress.total})...</span>
                    </>
                  ) : (
                    <>
                      <Archive className="w-3.5 h-3.5 text-amber-300" />
                      <span>Baixar Todos Compactados (.ZIP)</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 text-xs font-medium text-neutral-800 bg-white hover:bg-neutral-50 border border-neutral-300 rounded transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Lote Completo</span>
                </button>
              </div>
            </div>

            {/* Personal Attachments Option for Flat ZIP */}
            <div className="pt-2.5 border-t border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-emerald-950 font-medium">
                <input
                  type="checkbox"
                  checked={includePersonalAttachments}
                  onChange={(e) => setIncludePersonalAttachments(e.target.checked)}
                  className="rounded border-neutral-400 text-neutral-900 focus:ring-neutral-900"
                />
                <span>
                  Incluir anexos pessoais do dossiê na mesma pasta do .ZIP (RG, CPF, Cartão de Vacina, ASO, Certificados)
                </span>
              </label>
              <span className="font-mono text-[11px] tabular-nums text-emerald-900">
                {batchAttachmentsSummary.attachedCount} anexo(s) pronto(s)
                {batchAttachmentsSummary.expiredCount > 0 && (
                  <span className="text-red-700 font-bold ml-1.5">
                    · Atenção: {batchAttachmentsSummary.expiredCount} vencido(s)
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* List of Generated Documents */}
            <div className="bg-white border border-neutral-200 rounded p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Documentos Gerados ({completedBatch.length})
              </h4>

              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {completedBatch.map((doc, idx) => {
                  const isSelected = previewDoc?.id === doc.id;
                  return (
                    <div
                      key={idx}
                      onClick={() => setPreviewDoc(doc)}
                      className={`p-3 rounded border text-left cursor-pointer transition-all ${
                        isSelected
                          ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-neutral-500">
                        <span className="font-mono text-[10px] font-semibold text-neutral-900">
                          {doc.documentNumber}
                        </span>
                        <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium">
                          {doc.status}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-neutral-900 mt-1 truncate">
                        {generationMode === 'one_client_many_templates' ? doc.templateTitle : doc.clientName}
                      </p>
                      <p className="text-[11px] text-neutral-500 font-mono truncate">
                        {generationMode === 'one_client_many_templates' ? doc.clientName : doc.clientDocument}
                      </p>

                      <div className="mt-2 pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px]">
                        <span className="text-neutral-500 text-[10px]">
                          {doc.category}
                        </span>
                        <span className="text-neutral-900 font-semibold flex items-center gap-1">
                          <Eye className="w-3 h-3" />
                          Visualizar A4
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Document Viewer */}
            <div className="lg:col-span-2">
              {previewDoc ? (
                <DocumentPreview
                  template={previewDoc.template}
                  client={previewDoc.client}
                  company={currentCompany}
                  onUpdateCompany={onUpdateCompany}
                  documentNumber={previewDoc.documentNumber}
                  interpolatedHtml={previewDoc.renderedHtml}
                  epiItems={defaultEpiList}
                  totalValue={previewDoc.totalValue}
                />
              ) : (
                <div className="bg-white border border-neutral-200 rounded p-12 text-center space-y-3 flex flex-col items-center justify-center min-h-[400px]">
                  <FileText className="w-10 h-10 text-neutral-400 stroke-1" />
                  <h4 className="text-sm font-bold text-neutral-800">
                    Selecione um documento da lista ao lado
                  </h4>
                  <p className="text-xs text-neutral-500 max-w-sm">
                    Clique em qualquer item gerado no lote para carregar sua visualização A4 completa e exportar seu PDF instantâneo.
                  </p>
                </div>
              )}
            </div>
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

      {/* Modal de Progresso da Compactação ZIP */}
      {isExportingZip && (
        <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto text-neutral-900">
              <Archive className="w-6 h-6 animate-bounce text-amber-500" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Compactando Documentos em Arquivo .ZIP
              </h3>
              <p className="text-xs text-neutral-500 mt-1">
                Renderizando PDF de alta resolução {zipProgress.current} de {zipProgress.total}...
              </p>
              <p className="text-[11px] font-semibold text-neutral-800 truncate max-w-xs mx-auto mt-1 bg-neutral-100 py-1 px-2 rounded">
                {zipProgress.currentTitle}
              </p>
            </div>
            {/* Progress bar */}
            <div className="w-full bg-neutral-100 rounded-full h-2.5 overflow-hidden border border-neutral-200">
              <div
                className="bg-neutral-900 h-full transition-all duration-200"
                style={{
                  width: `${zipProgress.total > 0 ? (zipProgress.current / zipProgress.total) * 100 : 0}%`,
                }}
              />
            </div>
            <p className="text-[10px] text-neutral-400">
              O download do arquivo compactado (.ZIP) começará automaticamente ao término.
            </p>
          </div>
        </div>
      )}

      {/* Hidden Container for Batch ZIP Rendering */}
      <div
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          width: '794px',
          visibility: 'visible',
          opacity: 1,
          pointerEvents: 'none',
          zIndex: -100,
        }}
      >
        {activeExportDoc && (
          <div ref={batchExportRef}>
            <DocumentPreview
              template={activeExportDoc.template}
              client={activeExportDoc.client}
              company={currentCompany}
              documentNumber={activeExportDoc.documentNumber}
              interpolatedHtml={activeExportDoc.renderedHtml}
              epiItems={defaultEpiList}
              totalValue={activeExportDoc.totalValue}
              initialShowHeader={activeExportDoc.template.id === 'tpl-contrato-servicos-temporario' ? false : true}
            />
          </div>
        )}
      </div>
    </div>
  );
};
