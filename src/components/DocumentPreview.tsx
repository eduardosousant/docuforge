import React, { useRef, useState, useEffect, useMemo } from 'react';
import { 
  Download, 
  Printer, 
  Copy, 
  Check, 
  ArrowLeft, 
  ShieldCheck, 
  FileCheck2, 
  Building2, 
  QrCode,
  Loader2,
  HardHat,
  Image as ImageIcon,
  Edit3,
  Eye,
  EyeOff,
  AlertTriangle
} from 'lucide-react';
import { CompanyProfile, ClientRecord, DocumentTemplate, ServiceItem, EpiItem } from '../types';
import { exportElementToPdf, triggerNativePrint, copyToClipboard } from '../utils/pdfExport';
import { formatCurrencyBRL } from '../utils/documentEngine';
import { defaultEpiList } from '../data/mockDatabase';
import { CompanyLogoModal } from './CompanyLogoModal';

interface DocumentPreviewProps {
  template: DocumentTemplate;
  client: ClientRecord;
  company: CompanyProfile;
  documentNumber: string;
  interpolatedHtml: string;
  items?: { item: ServiceItem; quantity: number; total: number }[];
  epiItems?: EpiItem[];
  totalValue?: number;
  initialShowHeader?: boolean;
  onBack?: () => void;
  onSaveToHistory?: () => void;
  onUpdateCompany?: (company: CompanyProfile) => void;
}

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({
  template,
  client,
  company,
  documentNumber,
  interpolatedHtml,
  items = [],
  epiItems = defaultEpiList,
  totalValue,
  initialShowHeader,
  onBack,
  onSaveToHistory,
  onUpdateCompany,
}) => {
  const documentRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [showHeader, setShowHeader] = useState<boolean>(() => {
    if (initialShowHeader !== undefined) return initialShowHeader;
    if (template.id === 'tpl-contrato-servicos-temporario') return false;
    return true;
  });

  // Calculate total pages dynamically (contracts with 9 clauses span 2 A4 pages)
  const [totalPages, setTotalPages] = useState<number>(() => {
    if (template.id === 'tpl-contrato-servicos-temporario') return 2;
    if (template.category === 'Contratos') return 2;
    if (interpolatedHtml && interpolatedHtml.length > 2200) return 2;
    return 1;
  });

  useEffect(() => {
    const calculatePages = () => {
      if (documentRef.current) {
        const scrollHeightPx = documentRef.current.scrollHeight;
        let count = 1;
        if (scrollHeightPx > 1180 && scrollHeightPx <= 2360) {
          count = 2;
        } else if (scrollHeightPx > 2360) {
          count = Math.ceil(scrollHeightPx / 1180);
        }
        setTotalPages(count);
      }
    };

    calculatePages();
    const timer = setTimeout(calculatePages, 100);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && documentRef.current) {
      observer = new ResizeObserver(() => {
        calculatePages();
      });
      observer.observe(documentRef.current);
    }

    return () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
  }, [interpolatedHtml, items, epiItems, showHeader, template.id]);

  // Sync when initialShowHeader changes externally
  useEffect(() => {
    if (initialShowHeader !== undefined) {
      setShowHeader(initialShowHeader);
    }
  }, [initialShowHeader]);

  // Detect any placeholders that remained unfilled in the text
  const unfilledTags = useMemo(() => {
    const matches = interpolatedHtml.match(/\[A PREENCHER:\s*([a-zA-Z0-9_]+)\]/g) || [];
    return Array.from(new Set(matches.map(m => m.replace(/\[A PREENCHER:\s*|\]/g, '').trim())));
  }, [interpolatedHtml]);

  const isSstDocument = template.category === 'SST & EPI';
  const hasInlineSignatures = isSstDocument || template.id === 'tpl-contrato-servicos-temporario';

  const handleDownloadPdf = async () => {
    if (!documentRef.current) return;
    setIsExporting(true);
    const sanitizedTitle = template.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '_');
    
    const filename = `${documentNumber}_${sanitizedTitle}.pdf`;

    await exportElementToPdf(documentRef.current, {
      filename,
      onFinish: () => {
        setIsExporting(false);
        if (onSaveToHistory && !saved) {
          onSaveToHistory();
          setSaved(true);
        }
      },
      onError: (err) => {
        setIsExporting(false);
        console.error('Falha na exportação PDF:', err);
      },
    });
  };

  const handleNativePrint = () => {
    triggerNativePrint();
    if (onSaveToHistory && !saved) {
      onSaveToHistory();
      setSaved(true);
    }
  };

  const handleCopy = async () => {
    if (!documentRef.current) return;
    const text = documentRef.current.innerText;
    const success = await copyToClipboard(text);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Build items table if required by template
  const renderItemsTable = () => {
    if (!items || items.length === 0) return null;

    const grandTotal = items.reduce((sum, row) => sum + row.total, 0);

    return (
      <div className="my-4 border border-neutral-300 rounded-sm overflow-hidden text-xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-neutral-100 text-neutral-800 font-semibold border-b border-neutral-300 text-[11px]">
              <th className="p-2 border-r border-neutral-200 w-16">Código</th>
              <th className="p-2 border-r border-neutral-200">Descrição dos Serviços / Entregáveis</th>
              <th className="p-2 border-r border-neutral-200 text-center w-16">Unid.</th>
              <th className="p-2 border-r border-neutral-200 text-center w-12">Qtd</th>
              <th className="p-2 border-r border-neutral-200 text-right w-24">Vlr. Unitário</th>
              <th className="p-2 text-right w-28">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 text-neutral-800">
            {items.map((row, idx) => (
              <tr key={idx} className="hover:bg-neutral-50/50">
                <td className="p-2 border-r border-neutral-200 font-mono text-[11px] text-neutral-600">
                  {row.item.code}
                </td>
                <td className="p-2 border-r border-neutral-200">
                  <span className="font-semibold text-neutral-900 block">{row.item.name}</span>
                  <span className="text-[11px] text-neutral-600 leading-tight block mt-0.5">
                    {row.item.description}
                  </span>
                </td>
                <td className="p-2 border-r border-neutral-200 text-center text-neutral-600 text-[11px]">
                  {row.item.unit}
                </td>
                <td className="p-2 border-r border-neutral-200 text-center font-mono tabular-nums">
                  {row.quantity}
                </td>
                <td className="p-2 border-r border-neutral-200 text-right font-mono tabular-nums">
                  {formatCurrencyBRL(row.item.unitPrice)}
                </td>
                <td className="p-2 text-right font-mono tabular-nums font-semibold text-neutral-900">
                  {formatCurrencyBRL(row.total)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-neutral-100 font-bold border-t border-neutral-300">
              <td colSpan={5} className="p-2 text-right text-xs uppercase tracking-wider text-neutral-700">
                Total Geral dos Serviços:
              </td>
              <td className="p-2 text-right font-mono tabular-nums text-sm text-neutral-900">
                {formatCurrencyBRL(grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  // Build EPI table matching scanned document layout with guaranteed styling
  const buildEpiTableHtml = () => {
    const list = epiItems && epiItems.length > 0 ? epiItems : defaultEpiList;

    // Extrair data exata {{dia_dois_digitos}} / {{mes_dois_digitos}} / {{ano_atual}} do documento para garantir paridade total
    const dateMatch = interpolatedHtml.match(/(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})/);
    const documentDeliveryDate = dateMatch
      ? `${dateMatch[1]}/${dateMatch[2]}/${dateMatch[3]}`
      : `${new Date().getDate().toString().padStart(2, '0')}/${(new Date().getMonth() + 1).toString().padStart(2, '0')}/${new Date().getFullYear()}`;

    return `
      <div class="my-3 overflow-hidden avoid-break" style="page-break-inside: avoid; break-inside: avoid;">
        <table class="epi-table" style="width: 100%; border-collapse: collapse; border: 2px solid #171717; font-size: 10px; margin: 6px 0; background-color: #ffffff;">
          <thead>
            <tr style="background-color: #f3f4f6; border-bottom: 2px solid #171717; font-weight: 800; text-align: center;">
              <th style="padding: 6px 4px; border: 1px solid #171717; width: 85px; text-align: center; font-size: 9px; letter-spacing: 0.05em;">DATA ENTREGA</th>
              <th style="padding: 6px 4px; border: 1px solid #171717; width: 75px; text-align: center; font-size: 9px; letter-spacing: 0.05em;">QUANTIDADE</th>
              <th style="padding: 6px 8px; border: 1px solid #171717; text-align: left; font-size: 9px; letter-spacing: 0.05em;">DESCRIÇÃO DO EPI</th>
              <th style="padding: 6px 4px; border: 1px solid #171717; width: 140px; text-align: center; font-size: 9px; letter-spacing: 0.05em;">CERTIFICADO (C.A.)</th>
              <th style="padding: 6px 4px; border: 1px solid #171717; width: 110px; text-align: center; font-size: 9px; letter-spacing: 0.05em;">ASSINATURA</th>
            </tr>
          </thead>
          <tbody style="font-weight: 500;">
            ${list.map((row) => {
              // Na Ficha de Entrega de EPI (NR-01 e NR-06), a Data Entrega deve ser a mesma data {{dia_dois_digitos}}/{{mes_dois_digitos}}/{{ano_atual}}
              const rowDate = (template.id === 'tpl-ficha-epi' || !row.dataEntrega || row.dataEntrega === '23/03/2026')
                ? documentDeliveryDate
                : row.dataEntrega;

              return `
              <tr style="border-bottom: 1px solid #171717;">
                <td style="padding: 4px; border: 1px solid #171717; text-align: center; font-family: monospace; font-weight: 700; font-size: 10px;">${rowDate}</td>
                <td style="padding: 4px; border: 1px solid #171717; text-align: center; font-weight: 700; font-size: 10px;">${row.quantidade}</td>
                <td style="padding: 4px 8px; border: 1px solid #171717; font-weight: 700; text-transform: uppercase; font-size: 10px; color: #111827;">${row.descricao}</td>
                <td style="padding: 4px; border: 1px solid #171717; text-align: center; font-family: monospace; font-weight: 700; font-size: 10px; color: #171717;">${row.caNumber || '-'}</td>
                <td style="padding: 4px; border: 1px solid #171717; text-align: center; height: 26px;">&nbsp;</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  };

  // Replace placeholders if template has dynamic tables
  let processedHtml = interpolatedHtml;
  if (processedHtml.includes('{{TABELA_ITENS_DINAMICA}}') || processedHtml.includes('[A PREENCHER: TABELA_ITENS_DINAMICA]')) {
    processedHtml = processedHtml
      .replace('{{TABELA_ITENS_DINAMICA}}', `<div id="dynamic-items-container"></div>`)
      .replace('[A PREENCHER: TABELA_ITENS_DINAMICA]', `<div id="dynamic-items-container"></div>`);
  }

  const shouldHaveEpiTable = template.requiresEpiTable || template.id === 'tpl-ficha-epi';
  let epiTableReplaced = false;

  if (processedHtml.includes('{{TABELA_EPI_DINAMICA}}') || processedHtml.includes('[A PREENCHER: TABELA_EPI_DINAMICA]')) {
    const tableHtml = buildEpiTableHtml();
    processedHtml = processedHtml
      .replace('{{TABELA_EPI_DINAMICA}}', tableHtml)
      .replace('[A PREENCHER: TABELA_EPI_DINAMICA]', tableHtml);
    epiTableReplaced = true;
  }

  // Fallback: If template requires EPI table but placeholder was missing or stripped, append table automatically!
  if (shouldHaveEpiTable && !epiTableReplaced) {
    const tableHtml = `
      <div class="space-y-1 my-3">
        <span class="text-[10px] uppercase tracking-wider font-bold text-neutral-800 block">
          REGISTRO DE ENTREGA DOS EQUIPAMENTOS DE PROTEÇÃO INDIVIDUAL (NR-01 & NR-06)
        </span>
        ${buildEpiTableHtml()}
      </div>
    `;
    processedHtml += tableHtml;
  }

  return (
    <div className="space-y-4">
      {/* Action Toolbar (no-print) */}
      <div className="bg-white border border-neutral-200 p-3 rounded flex flex-wrap items-center justify-between gap-3 no-print shadow-xs">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Editar Dados</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-2 text-xs text-neutral-500 pl-2 border-l border-neutral-200">
            <span>Doc: <strong className="font-mono text-neutral-900">{documentNumber}</strong></span>
            <span aria-hidden="true">·</span>
            <span>
              {isSstDocument ? 'Colaborador: ' : 'Destinatário: '}
              <strong className="text-neutral-900">{client.name}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 flex items-center gap-1 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {isSstDocument ? 'Conforme NR-01 & NR-06' : 'Padronizado'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Header Toggle: Show/Hide Company Header */}
          <button
            type="button"
            onClick={() => setShowHeader(!showHeader)}
            className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors flex items-center gap-1.5 shadow-2xs ${
              showHeader
                ? 'bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-50'
                : 'bg-neutral-900 text-white border-neutral-900 ring-2 ring-neutral-300'
            }`}
            title="Ocultar ou exibir o cabeçalho institucional da empresa na folha de impressão A4"
          >
            {showHeader ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-neutral-500" />
                <span>Ocultar Cabeçalho da Empresa</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span>Exibir Cabeçalho da Empresa</span>
              </>
            )}
          </button>

          {showHeader && onUpdateCompany && (
            <button
              onClick={() => setIsLogoModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold text-neutral-800 bg-white hover:bg-neutral-50 border border-neutral-300 rounded transition-colors flex items-center gap-1.5 shadow-2xs"
              title="Personalizar, trocar ou incluir logotipo no cabeçalho"
            >
              <ImageIcon className="w-3.5 h-3.5 text-neutral-700" />
              <span>{company.logoUrl ? 'Logotipo do Cabeçalho' : '+ Incluir Logotipo'}</span>
              {company.logoUrl && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Logotipo ativo"></span>
              )}
            </button>
          )}

          <button
            onClick={handleCopy}
            className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-300 rounded transition-colors flex items-center gap-1.5"
            title="Copiar texto formatado"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado!' : 'Copiar Texto'}</span>
          </button>

          <button
            onClick={handleNativePrint}
            className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-300 rounded transition-colors flex items-center gap-1.5"
            title="Imprimir ou Salvar como PDF via navegador"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir / Salvar</span>
          </button>

          <button
            onClick={handleDownloadPdf}
            disabled={isExporting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-600 rounded transition-colors flex items-center gap-1.5 shadow-xs"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Processando PDF...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Baixar PDF Direto</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Unfilled tags warning bar */}
      {unfilledTags.length > 0 && (
        <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-lg text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs no-print">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-amber-950">
                Atenção: Há {unfilledTags.length} campo(s) pendente(s) de preenchimento neste documento!
              </div>
              <div className="text-[11px] text-amber-900 mt-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {unfilledTags.map((tag) => (
                    <span
                      key={tag}
                      className="bg-amber-200/90 text-amber-950 font-mono font-bold px-2 py-0.5 rounded border border-amber-400 text-[10px]"
                    >
                      [A PREENCHER: {tag}]
                    </span>
                  ))}
                </div>
                {unfilledTags.includes('empresa_signatario_doc') && (
                  <p className="text-[11px] text-amber-900 font-medium">
                    👉 <strong>Onde preencher o CPF do Signatário:</strong> Clique em <strong>"Editar Dados"</strong> na barra acima e role até a seção <strong>"Signatário da Empresa (Contratante)"</strong> para digitar o CPF do signatário, ou configure na aba <strong>"Banco de Dados &gt; Empresa"</strong>.
                  </p>
                )}
              </div>
            </div>
          </div>

          {onBack && (
            <button
              onClick={onBack}
              className="px-3.5 py-1.5 text-xs font-bold text-amber-950 bg-amber-200 hover:bg-amber-300 border border-amber-400 rounded transition-colors shrink-0 flex items-center gap-1.5 shadow-2xs"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Preencher no Formulário</span>
            </button>
          )}
        </div>
      )}

      {/* A4 Sheet Presentation Container */}
      <div className="flex flex-col items-center bg-neutral-200/70 p-4 sm:p-8 rounded-lg overflow-x-auto">
        <div className="mb-3 text-center no-print flex items-center justify-center gap-2 flex-wrap">
          {!showHeader && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-white/95 text-neutral-800 text-xs font-semibold rounded-full border border-neutral-300 shadow-2xs">
              <span>📄</span>
              <span>Modo <strong>SEM CABEÇALHO DA EMPRESA</strong> ativo (inicia direto no título formal do contrato)</span>
            </span>
          )}
          {totalPages > 1 && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-neutral-900 text-white text-xs font-semibold rounded-full border border-neutral-800 shadow-2xs">
              <span>📑</span>
              <span>Documento de <strong>{totalPages} páginas</strong></span>
            </span>
          )}
        </div>
        <div
          ref={documentRef}
          id="printable-a4-document"
          className="bg-white text-neutral-900 w-[794px] min-w-[794px] min-h-[1123px] pt-10 px-8 pb-8 sm:pt-12 sm:px-10 sm:pb-10 border border-neutral-300 flex flex-col justify-between shadow-sm shrink-0"
          style={{ boxSizing: 'border-box' }}
        >
          {/* Document Header (Institutional Company Header) */}
          <div>
            {!showHeader && (
              <div 
                className="w-full contract-top-margin" 
                style={{ height: '0.6cm', minHeight: '0.6cm' }} 
                aria-hidden="true" 
              />
            )}
            {showHeader && (() => {
              const logoHeightPx = company.logoHeight === 'sm' ? 36 : company.logoHeight === 'lg' ? 64 : company.logoHeight === 'xl' ? 80 : 48;
              const isCentered = company.logoPosition === 'center';

              if (isCentered) {
                return (
                  <header className="pb-4 mb-5 border-b-2 border-neutral-900 text-center relative">
                    {onUpdateCompany && (
                      <button
                        type="button"
                        onClick={() => setIsLogoModalOpen(true)}
                        className="absolute top-0 right-0 p-1 px-2 text-[10px] font-semibold text-neutral-600 hover:text-neutral-900 bg-neutral-100 hover:bg-neutral-200 rounded border border-neutral-300 flex items-center gap-1 no-print transition-colors"
                        title="Alterar ou configurar logotipo"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Logo</span>
                      </button>
                    )}

                    <div className="flex justify-center items-center mb-2.5">
                      {company.logoUrl ? (
                        <img
                          src={company.logoUrl}
                          alt={company.name}
                          style={{ height: `${logoHeightPx}px` }}
                          className={`max-w-[320px] w-auto object-contain ${onUpdateCompany ? 'cursor-pointer hover:opacity-90' : ''}`}
                          onClick={() => onUpdateCompany && setIsLogoModalOpen(true)}
                          title={onUpdateCompany ? "Clique para alterar o logotipo" : undefined}
                        />
                      ) : (
                        <div 
                          onClick={() => onUpdateCompany && setIsLogoModalOpen(true)}
                          className={`w-12 h-12 bg-neutral-900 text-white rounded flex items-center justify-center font-bold text-xl font-mono mx-auto shadow-xs ${onUpdateCompany ? 'cursor-pointer' : ''}`}
                        >
                          {isSstDocument ? <HardHat className="w-7 h-7 text-white" /> : company.name.charAt(0)}
                        </div>
                      )}
                    </div>

                    <div>
                      <h2 className="text-sm font-black tracking-tight text-neutral-900 uppercase">
                        {company.name}
                      </h2>
                      {company.tradeName && company.tradeName !== company.name && (
                        <span className="text-[11px] font-semibold text-neutral-500 uppercase block">
                          ({company.tradeName})
                        </span>
                      )}
                      {company.tagline && (
                        <p className="text-[10px] text-neutral-600 font-medium italic mt-0.5">
                          {company.tagline}
                        </p>
                      )}
                      <p className="text-[11px] text-neutral-700 font-medium mt-1">
                        CNPJ: <span className="font-mono font-bold text-neutral-900">{company.cnpj}</span>
                        <span className="mx-1.5 text-neutral-300">·</span>
                        Insc. Estadual: <span className="font-mono">{company.stateRegistration}</span>
                        <span className="mx-1.5 text-neutral-300">·</span>
                        {company.address.city}/{company.address.state}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-neutral-500 mt-2 pt-1 border-t border-neutral-200">
                        <span>{company.address.street}, {company.address.number}{company.address.complement ? ` - ${company.address.complement}` : ''} · CEP {company.address.zipCode}</span>
                        <span className="font-mono font-bold text-neutral-900">DOC: {documentNumber}</span>
                      </div>
                    </div>
                  </header>
                );
              }

              return (
                <header className="pb-4 mb-5 border-b-2 border-neutral-900 flex items-start justify-between gap-4 relative">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* Logo Box */}
                    <div 
                      className="shrink-0 flex items-center justify-center group/logo relative"
                      onClick={() => onUpdateCompany && setIsLogoModalOpen(true)}
                      title={onUpdateCompany ? "Clique para alterar ou incluir logotipo" : undefined}
                    >
                      {company.logoUrl ? (
                        <div className={onUpdateCompany ? "cursor-pointer" : ""}>
                          <img 
                            src={company.logoUrl} 
                            alt={company.name} 
                            style={{ height: `${logoHeightPx}px` }}
                            className="max-w-[220px] w-auto object-contain rounded" 
                          />
                        </div>
                      ) : (
                        <div className={`w-12 h-12 bg-neutral-900 text-white rounded flex items-center justify-center font-bold text-xl font-mono shrink-0 shadow-xs ${onUpdateCompany ? 'cursor-pointer' : ''}`}>
                          {isSstDocument ? (
                            <HardHat className="w-7 h-7 text-white" />
                          ) : (
                            company.name.charAt(0)
                          )}
                        </div>
                      )}

                      {onUpdateCompany && (
                        <span className="opacity-0 group-hover/logo:opacity-100 absolute -bottom-2 bg-neutral-900 text-white text-[9px] px-1.5 py-0.5 rounded font-medium shadow-xs transition-opacity no-print flex items-center gap-0.5 whitespace-nowrap z-10">
                          <Edit3 className="w-2.5 h-2.5" />
                          Logo
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-black tracking-tight text-neutral-900 uppercase">
                          {company.name}
                        </h2>
                        {company.tradeName && company.tradeName !== company.name && (
                          <span className="text-[11px] font-semibold text-neutral-500 uppercase">
                            ({company.tradeName})
                          </span>
                        )}
                      </div>
                      {company.tagline && (
                        <p className="text-[10px] text-neutral-600 font-medium italic mt-0.5">
                          {company.tagline}
                        </p>
                      )}
                      <p className="text-[11px] text-neutral-700 font-medium mt-1">
                        CNPJ: <span className="font-mono font-bold text-neutral-900">{company.cnpj}</span>
                        <span className="mx-1.5 text-neutral-300">·</span>
                        Insc. Estadual: <span className="font-mono">{company.stateRegistration}</span>
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {company.address.street}, {company.address.number}
                        {company.address.complement ? ` - ${company.address.complement}` : ''}
                        {company.address.neighborhood ? `, ${company.address.neighborhood}` : ''} · {company.address.city}/{company.address.state} · CEP {company.address.zipCode}
                      </p>
                    </div>
                  </div>

                  <div className="text-right text-xs space-y-1 shrink-0 pl-3 border-l-2 border-neutral-200 min-w-[130px]">
                    <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-bold block">
                      {isSstDocument ? 'Registro Oficial SST' : 'Controle Documental'}
                    </span>
                    <p className="font-mono font-extrabold text-neutral-900 text-xs">
                      {documentNumber}
                    </p>
                    <div className="text-[10px] text-neutral-500 space-y-0.5">
                      <p>{company.phone}</p>
                      <p className="truncate max-w-[160px]">{company.email}</p>
                    </div>
                  </div>
                </header>
              );
            })()}

            {/* Document Dynamic Body */}
            <div 
              className="prose prose-neutral max-w-none text-neutral-800"
              dangerouslySetInnerHTML={{ __html: processedHtml }}
            />

            {/* If template has dynamic items table, render it */}
            {items && items.length > 0 && renderItemsTable()}

            {/* Signatures & Formal Closure (Only for commercial/civil contracts, NOT for documents which have their own inline blocks) */}
            {!hasInlineSignatures && (
              <div className="mt-12 pt-8 border-t border-neutral-300 avoid-break">
                <div className="grid grid-cols-2 gap-8 text-center text-xs">
                  <div>
                    <div className="border-b border-neutral-400 pb-12 mb-2"></div>
                    <p className="font-bold text-neutral-900">{company.signatureName}</p>
                    <p className="text-neutral-600">{company.signatureRole}</p>
                    <p className="text-[11px] text-neutral-500 font-mono">{company.cnpj}</p>
                  </div>

                  <div>
                    <div className="border-b border-neutral-400 pb-12 mb-2"></div>
                    <p className="font-bold text-neutral-900">
                      {client.legalRepresentative || client.name}
                    </p>
                    <p className="text-neutral-600">
                      {client.representativeRole || 'Representante Legal'}
                    </p>
                    <p className="text-[11px] text-neutral-500 font-mono">
                      {client.representativeCpf ? `CPF: ${client.representativeCpf}` : client.documentNumber}
                    </p>
                  </div>
                </div>

                {/* Witnesses / Testemunhas (if contract) */}
                {template.category === 'Contratos' && (
                  <div className="mt-8 pt-6 border-t border-dashed border-neutral-200 grid grid-cols-2 gap-8 text-left text-[11px] text-neutral-600">
                    <div>
                      <p className="font-semibold text-neutral-700">Testemunha 1:</p>
                      <p className="mt-3 border-b border-neutral-300 pb-1">Nome:</p>
                      <p className="mt-1">CPF:</p>
                    </div>
                    <div>
                      <p className="font-semibold text-neutral-700">Testemunha 2:</p>
                      <p className="mt-3 border-b border-neutral-300 pb-1">Nome:</p>
                      <p className="mt-1">CPF:</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Standardized Institutional Footer */}
          <footer className="mt-8 pt-3 border-t border-neutral-200 flex items-center justify-between text-[10px] text-neutral-400 avoid-break">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-neutral-500" />
              <span>
                {isSstDocument
                  ? 'Ficha emitida sob os termos da NR-01 & NR-06 do Ministério do Trabalho e Emprego'
                  : 'Documento padronizado emitido via DocuForge · Certificado de Integridade Digital'}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono">
              <span>{documentNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="doc-page-counter">
                Página {totalPages} de {totalPages}
              </span>
            </div>
          </footer>
        </div>
      </div>

      {/* Header Logo Customization Modal */}
      {onUpdateCompany && (
        <CompanyLogoModal
          isOpen={isLogoModalOpen}
          onClose={() => setIsLogoModalOpen(false)}
          company={company}
          onUpdateCompany={(updated) => {
            onUpdateCompany(updated);
          }}
        />
      )}
    </div>
  );
};

