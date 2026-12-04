import React, { useState, useRef } from 'react';
import { 
  History, 
  Search, 
  Download, 
  Printer, 
  Eye, 
  ShieldCheck,
  Archive,
  Loader2,
  CheckSquare,
  Square,
  Trash2,
  FileText,
  AlertCircle
} from 'lucide-react';
import JSZip from 'jszip';
import { GeneratedDocument, CompanyProfile, DocumentTemplate, ClientRecord } from '../types';
import { defaultEpiList } from '../data/mockDatabase';
import { formatCurrencyBRL } from '../utils/documentEngine';
import { generatePdfBlobFromElement, downloadBlob, exportElementToPdf } from '../utils/pdfExport';
import { DocumentPreview } from './DocumentPreview';

interface HistoryManagerProps {
  history: any[];
  templates: DocumentTemplate[];
  clients: ClientRecord[];
  company: CompanyProfile;
  companies?: CompanyProfile[];
  onClearHistory?: () => void;
}

export const HistoryManager: React.FC<HistoryManagerProps> = ({
  history,
  templates,
  clients,
  company,
  companies = [company],
  onClearHistory,
}) => {
  const [search, setSearch] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [isExportingZip, setIsExportingZip] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState({ current: 0, total: 0, currentTitle: '' });
  const [activeExportDoc, setActiveExportDoc] = useState<any | null>(null);
  const offscreenContainerRef = useRef<HTMLDivElement>(null);

  const filteredHistory = history.filter((doc) => {
    const q = search.toLowerCase();
    return (
      doc.documentNumber?.toLowerCase().includes(q) ||
      doc.clientName?.toLowerCase().includes(q) ||
      doc.templateTitle?.toLowerCase().includes(q)
    );
  });

  const allFilteredIds = filteredHistory.map((d) => d.id);
  const isAllSelected = allFilteredIds.length > 0 && allFilteredIds.every((id) => selectedDocIds.includes(id));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedDocIds((prev) => prev.filter((id) => !allFilteredIds.includes(id)));
    } else {
      setSelectedDocIds((prev) => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  const handleToggleSelectDoc = (id: string) => {
    setSelectedDocIds((prev) => 
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const executeZipDownload = async (targetDocs: any[], archiveLabel: string) => {
    if (targetDocs.length === 0) return;

    setIsExportingZip(true);
    setZipProgress({ current: 0, total: targetDocs.length, currentTitle: 'Iniciando preparação dos arquivos...' });

    try {
      const zip = new JSZip();

      for (let i = 0; i < targetDocs.length; i++) {
        const doc = targetDocs[i];
        setZipProgress({
          current: i + 1,
          total: targetDocs.length,
          currentTitle: `${doc.templateTitle || 'Documento'} - ${doc.clientName || 'Destinatário'}`,
        });

        // Set doc in offscreen container
        setActiveExportDoc(doc);
        // Wait for rendering
        await new Promise((r) => setTimeout(r, 220));

        const container = offscreenContainerRef.current;
        const a4El = container?.querySelector('#printable-a4-document') as HTMLElement | null;

        if (a4El) {
          const pdfBlob = await generatePdfBlobFromElement(a4El);
          const sanitizedClient = (doc.clientName || 'documento')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '_');
          const sanitizedTitle = (doc.templateTitle || 'arquivo')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '_');

          const filename = `${doc.documentNumber || 'DOC'}_${sanitizedClient}_${sanitizedTitle}.pdf`;
          zip.file(filename, pdfBlob);
        }
      }

      setZipProgress((prev) => ({ ...prev, currentTitle: 'Gerando arquivo compactado (.ZIP)...' }));

      const zipFilename = `${archiveLabel}_${Date.now()}.zip`;
      const zipContent = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipContent, zipFilename);
    } catch (err) {
      console.error('Erro ao gerar arquivo compactado ZIP no histórico:', err);
    } finally {
      setIsExportingZip(false);
      setActiveExportDoc(null);
    }
  };

  const handleDownloadSelectedZip = () => {
    const docsToDownload = history.filter((d) => selectedDocIds.includes(d.id));
    executeZipDownload(docsToDownload, `Documentos_Selecionados_${selectedDocIds.length}_arquivos`);
  };

  const handleDownloadAllZip = () => {
    executeZipDownload(history, `Historico_Completo_${history.length}_documentos`);
  };

  if (selectedDoc) {
    const template: DocumentTemplate = templates.find((t) => t.id === selectedDoc.templateId) || {
      ...templates[0],
      id: selectedDoc.templateId || templates[0]?.id || 'tpl-default',
      title: selectedDoc.templateTitle || templates[0]?.title || 'Documento',
      content: selectedDoc.renderedHtml || templates[0]?.content || '',
    };
    const client: ClientRecord = clients.find((c) => c.id === selectedDoc.clientId) || {
      ...clients[0],
      id: selectedDoc.clientId || clients[0]?.id || 'cli-default',
      name: selectedDoc.clientName || clients[0]?.name || 'Destinatário',
      documentNumber: selectedDoc.clientDocument || clients[0]?.documentNumber || '—',
    };
    const docCompany = companies.find((c) => c.id === selectedDoc.companyId) || company;

    return (
      <div className="space-y-4">
        <DocumentPreview
          template={template}
          client={client}
          company={docCompany}
          documentNumber={selectedDoc.documentNumber}
          interpolatedHtml={selectedDoc.renderedHtml || template.content}
          epiItems={defaultEpiList}
          totalValue={selectedDoc.totalValue}
          initialShowHeader={template.id === 'tpl-contrato-servicos-temporario' ? false : true}
          onBack={() => setSelectedDoc(null)}
        />
      </div>
    );
  }

  // Active export doc details
  const exportTemplate: DocumentTemplate | null = activeExportDoc ? (
    templates.find((t) => t.id === activeExportDoc.templateId) || {
      ...templates[0],
      id: activeExportDoc.templateId || templates[0]?.id || 'tpl-default',
      title: activeExportDoc.templateTitle || templates[0]?.title || 'Documento',
      content: activeExportDoc.renderedHtml || templates[0]?.content || '',
    }
  ) : null;

  const exportClient: ClientRecord | null = activeExportDoc ? (
    clients.find((c) => c.id === activeExportDoc.clientId) || {
      ...clients[0],
      id: activeExportDoc.clientId || clients[0]?.id || 'cli-default',
      name: activeExportDoc.clientName || clients[0]?.name || 'Destinatário',
      documentNumber: activeExportDoc.clientDocument || clients[0]?.documentNumber || '—',
    }
  ) : null;

  const exportCompany = activeExportDoc ? (companies.find((c) => c.id === activeExportDoc.companyId) || company) : company;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
            <span>Histórico & Auditoria de Emissões</span>
            {history.length > 0 && (
              <span className="text-xs font-mono font-semibold px-2 py-0.5 bg-neutral-200 text-neutral-800 rounded-full">
                {history.length} documentos
              </span>
            )}
          </h2>
          <p className="text-xs text-neutral-500">
            Registro com rastreabilidade, visualização A4 e download de múltiplos arquivos compactados em .ZIP.
          </p>
        </div>

        {/* Global Action Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por protocolo, nome ou documento..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-neutral-300 rounded bg-white w-60 sm:w-72 focus:outline-neutral-900"
            />
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadAllZip}
              disabled={isExportingZip}
              className="px-3 py-1.5 text-xs font-semibold text-neutral-800 bg-white hover:bg-neutral-50 border border-neutral-300 rounded transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
              title="Compactar e baixar todos os documentos do histórico"
            >
              <Archive className="w-3.5 h-3.5 text-amber-600" />
              <span>Baixar Tudo (.ZIP)</span>
            </button>
          )}

          {onClearHistory && history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Deseja realmente limpar todo o histórico de emissões registradas?')) {
                  onClearHistory();
                  setSelectedDocIds([]);
                }
              }}
              className="p-1.5 text-neutral-400 hover:text-red-600 rounded hover:bg-neutral-100 transition-colors"
              title="Limpar histórico"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Floating Selection Toolbar when items are selected */}
      {selectedDocIds.length > 0 && (
        <div className="bg-neutral-900 text-white p-3 rounded-lg flex items-center justify-between gap-3 shadow-md transition-all">
          <div className="flex items-center gap-2 text-xs">
            <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">
              {selectedDocIds.length} {selectedDocIds.length === 1 ? 'documento selecionado' : 'documentos selecionados'}
            </span>
            <span className="text-neutral-400 text-[11px] hidden sm:inline">
              (de {history.length} totais)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSelectedZip}
              disabled={isExportingZip}
              className="px-3.5 py-1.5 text-xs font-bold text-neutral-900 bg-amber-400 hover:bg-amber-300 disabled:bg-neutral-500 rounded transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              {isExportingZip ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Compactando...</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  <span>Baixar Selecionados Compactados (.ZIP)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSelectedDocIds([])}
              className="text-xs text-neutral-300 hover:text-white px-2 py-1 rounded underline"
            >
              Desmarcar
            </button>
          </div>
        </div>
      )}

      {history.length === 0 ? (
        <div className="bg-white border border-neutral-200 rounded p-12 text-center space-y-3">
          <History className="w-10 h-10 text-neutral-400 mx-auto stroke-1" />
          <h3 className="text-sm font-bold text-neutral-800">
            Nenhum documento gerado ainda
          </h3>
          <p className="text-xs text-neutral-500 max-w-sm mx-auto">
            Utilize o Gerador Individual ou a Geração em Lote para criar e exportar seus primeiros arquivos em PDF.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded overflow-hidden text-xs shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 text-neutral-700 font-semibold border-b border-neutral-200 text-[11px]">
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleToggleSelectAll}
                    title="Selecionar / Desmarcar todos da lista"
                    className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
                  />
                </th>
                <th className="p-3 w-36">Protocolo</th>
                <th className="p-3">Destinatário (Tomador / Colaborador)</th>
                <th className="p-3">Tipo de Documento</th>
                <th className="p-3">Data de Emissão</th>
                <th className="p-3 text-right">Valor Registrado</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center w-36">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredHistory.map((doc) => {
                const isChecked = selectedDocIds.includes(doc.id);
                return (
                  <tr 
                    key={doc.id} 
                    className={`transition-colors ${isChecked ? 'bg-amber-50/50' : 'hover:bg-neutral-50/50'}`}
                  >
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSelectDoc(doc.id)}
                        className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
                      />
                    </td>
                    <td className="p-3 font-mono text-[11px] font-bold text-neutral-900">
                      {doc.documentNumber}
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-neutral-900 block">{doc.clientName}</span>
                      <span className="text-[11px] text-neutral-500 font-mono block">
                        {doc.clientDocument}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="text-neutral-800 font-medium block">{doc.templateTitle}</span>
                      <span className="text-[11px] text-neutral-500 block">{doc.category}</span>
                    </td>
                    <td className="p-3 text-neutral-600 font-mono text-[11px]">
                      {doc.generatedAt}
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums font-semibold text-neutral-900">
                      {doc.totalValue ? formatCurrencyBRL(doc.totalValue) : '—'}
                    </td>
                    <td className="p-3 text-center">
                      <span className="text-emerald-700 font-semibold text-[11px] flex items-center justify-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Padronizado
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDoc(doc)}
                          className="px-2.5 py-1 text-xs font-medium text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded transition-colors inline-flex items-center gap-1 cursor-pointer"
                          title="Visualizar documento em formato A4"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Ver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => executeZipDownload([doc], `${doc.documentNumber}_arquivo`)}
                          className="p-1 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200 border border-neutral-200 rounded transition-colors"
                          title="Exportar PDF deste registro"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
                Processando PDF {zipProgress.current} de {zipProgress.total}...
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

      {/* Hidden Container for History ZIP Rendering */}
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
        {activeExportDoc && exportTemplate && exportClient && (
          <div ref={offscreenContainerRef}>
            <DocumentPreview
              template={exportTemplate}
              client={exportClient}
              company={exportCompany}
              documentNumber={activeExportDoc.documentNumber}
              interpolatedHtml={activeExportDoc.renderedHtml || exportTemplate.content}
              epiItems={defaultEpiList}
              totalValue={activeExportDoc.totalValue}
              initialShowHeader={exportTemplate.id === 'tpl-contrato-servicos-temporario' ? false : true}
            />
          </div>
        )}
      </div>
    </div>
  );
};
