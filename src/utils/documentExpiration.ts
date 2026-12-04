import { ClientRecord, EmployeeDocument, EmployeeDocumentCategory } from '../types';

export interface DocumentCategoryMeta {
  id: EmployeeDocumentCategory;
  label: string;
  shortLabel: string;
  folderName: string;
  recommendedForIntegration: boolean;
  usuallyHasExpiry: boolean;
  defaultValidityMonths?: number;
  placeholderTitle: string;
}

export const EMPLOYEE_DOCUMENT_CATEGORIES: DocumentCategoryMeta[] = [
  {
    id: 'rg_cnh',
    label: 'RG / CNH (Identidade)',
    shortLabel: 'RG / CNH',
    folderName: '01_Documentos_Pessoais',
    recommendedForIntegration: true,
    usuallyHasExpiry: true,
    defaultValidityMonths: 60,
    placeholderTitle: 'CNH / RG Frente e Verso',
  },
  {
    id: 'cpf',
    label: 'CPF / Comprovante de Situação Cadastral',
    shortLabel: 'CPF',
    folderName: '01_Documentos_Pessoais',
    recommendedForIntegration: true,
    usuallyHasExpiry: false,
    placeholderTitle: 'Comprovante de CPF',
  },
  {
    id: 'comprovante_residencia',
    label: 'Comprovante de Residência',
    shortLabel: 'Residência',
    folderName: '01_Documentos_Pessoais',
    recommendedForIntegration: true,
    usuallyHasExpiry: false,
    placeholderTitle: 'Comprovante de Endereço Atualizado',
  },
  {
    id: 'cartao_vacina',
    label: 'Cartão de Vacina (Antitetânica, Hepatite, Febre Amarela)',
    shortLabel: 'Cartão de Vacina',
    folderName: '02_Saude_e_Vacinas',
    recommendedForIntegration: true,
    usuallyHasExpiry: true,
    defaultValidityMonths: 12,
    placeholderTitle: 'Cartão de Vacinação Atualizado',
  },
  {
    id: 'aso',
    label: 'ASO (Atestado de Saúde Ocupacional)',
    shortLabel: 'ASO',
    folderName: '02_Saude_e_Vacinas',
    recommendedForIntegration: true,
    usuallyHasExpiry: true,
    defaultValidityMonths: 12,
    placeholderTitle: 'ASO Admissional / Periódico',
  },
  {
    id: 'certificado_nr',
    label: 'Certificados de NRs (NR-06, NR-10, NR-33, NR-35)',
    shortLabel: 'Certificado NR',
    folderName: '03_Certificados_e_NRs',
    recommendedForIntegration: true,
    usuallyHasExpiry: true,
    defaultValidityMonths: 24,
    placeholderTitle: 'Certificado NR-35 / Treinamento',
  },
  {
    id: 'ctps',
    label: 'Carteira de Trabalho (CTPS Digital/Física)',
    shortLabel: 'CTPS',
    folderName: '01_Documentos_Pessoais',
    recommendedForIntegration: false,
    usuallyHasExpiry: false,
    placeholderTitle: 'CTPS Digital (PDF)',
  },
  {
    id: 'titulo_eleitor_pis',
    label: 'PIS / Título de Eleitor / Reservista',
    shortLabel: 'PIS / Título',
    folderName: '01_Documentos_Pessoais',
    recommendedForIntegration: false,
    usuallyHasExpiry: false,
    placeholderTitle: 'Comprovante PIS / eSocial',
  },
  {
    id: 'foto_3x4',
    label: 'Foto 3x4 / Crachá de Integração',
    shortLabel: 'Foto 3x4',
    folderName: '01_Documentos_Pessoais',
    recommendedForIntegration: false,
    usuallyHasExpiry: false,
    placeholderTitle: 'Foto para Crachá',
  },
  {
    id: 'outros',
    label: 'Outros Documentos / Comprovantes',
    shortLabel: 'Outros',
    folderName: '04_Outros_Anexos',
    recommendedForIntegration: false,
    usuallyHasExpiry: false,
    placeholderTitle: 'Documento Complementar',
  },
];

export function getCategoryMeta(category: EmployeeDocumentCategory): DocumentCategoryMeta {
  return (
    EMPLOYEE_DOCUMENT_CATEGORIES.find((c) => c.id === category) ||
    EMPLOYEE_DOCUMENT_CATEGORIES[EMPLOYEE_DOCUMENT_CATEGORIES.length - 1]
  );
}

export type ExpirationStatusType = 'expired' | 'expiring_soon' | 'valid' | 'no_expiry';

export interface ExpirationEvaluation {
  status: ExpirationStatusType;
  daysRemaining: number | null;
  label: string;
}

/**
 * Evaluates expiration status comparing YYYY-MM-DD against local today (midnight-normalized).
 */
export function evaluateExpiration(
  expiresAt?: string,
  warningDays = 30
): ExpirationEvaluation {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    return {
      status: 'no_expiry',
      daysRemaining: null,
      label: 'Sem validade',
    };
  }

  const [y, m, d] = expiresAt.split('-').map(Number);
  const targetDate = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffMs = targetDate.getTime() - today.getTime();
  const daysRemaining = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    const overdue = Math.abs(daysRemaining);
    return {
      status: 'expired',
      daysRemaining,
      label: overdue === 1 ? 'Vencido há 1 dia' : `Vencido há ${overdue} dias`,
    };
  }

  if (daysRemaining === 0) {
    return {
      status: 'expiring_soon',
      daysRemaining: 0,
      label: 'Vence hoje!',
    };
  }

  if (daysRemaining <= warningDays) {
    return {
      status: 'expiring_soon',
      daysRemaining,
      label: daysRemaining === 1 ? 'Vence amanhã' : `Vence em ${daysRemaining} dias`,
    };
  }

  return {
    status: 'valid',
    daysRemaining,
    label: `Válido até ${formatIsoDateBR(expiresAt)}`,
  };
}

export interface DocumentExpirationAlert {
  clientId: string;
  clientName: string;
  clientJobRole?: string;
  document: EmployeeDocument;
  categoryLabel: string;
  evaluation: ExpirationEvaluation;
}

export interface ExpirationAlertSummary {
  alerts: DocumentExpirationAlert[];
  expiredCount: number;
  expiringSoonCount: number;
  totalAlerts: number;
}

/**
 * Collects all expired and expiring-soon documents across all collaborators,
 * sorted by most urgent first (most overdue -> soonest expiring).
 */
export function collectExpirationAlerts(
  clients: ClientRecord[],
  warningDays = 30
): ExpirationAlertSummary {
  const alerts: DocumentExpirationAlert[] = [];
  let expiredCount = 0;
  let expiringSoonCount = 0;

  for (const client of clients) {
    const docs = client.documents || [];
    for (const doc of docs) {
      const evaluation = evaluateExpiration(doc.expiresAt, warningDays);
      if (evaluation.status === 'expired' || evaluation.status === 'expiring_soon') {
        if (evaluation.status === 'expired') expiredCount++;
        if (evaluation.status === 'expiring_soon') expiringSoonCount++;

        alerts.push({
          clientId: client.id,
          clientName: client.name,
          clientJobRole: client.jobRole,
          document: doc,
          categoryLabel: getCategoryMeta(doc.category).shortLabel,
          evaluation,
        });
      }
    }
  }

  alerts.sort((a, b) => {
    const da = a.evaluation.daysRemaining ?? 99999;
    const db = b.evaluation.daysRemaining ?? 99999;
    return da - db;
  });

  return {
    alerts,
    expiredCount,
    expiringSoonCount,
    totalAlerts: alerts.length,
  };
}

export function getClientDocumentStats(client: ClientRecord, warningDays = 30) {
  const docs = client.documents || [];
  let expired = 0;
  let expiringSoon = 0;
  let attachedFiles = 0;

  for (const doc of docs) {
    if (doc.hasFile) attachedFiles++;
    const ev = evaluateExpiration(doc.expiresAt, warningDays);
    if (ev.status === 'expired') expired++;
    else if (ev.status === 'expiring_soon') expiringSoon++;
  }

  return {
    totalDocs: docs.length,
    attachedFiles,
    expired,
    expiringSoon,
    hasAlerts: expired > 0 || expiringSoon > 0,
  };
}

export function formatIsoDateBR(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_');
}

export function buildFlatAttachmentFileName(doc: EmployeeDocument): string {
  const meta = getCategoryMeta(doc.category);
  const categorySlug = sanitizeFileName(meta.shortLabel).replace(/^_+|_+$/g, '');
  const titleSlug = sanitizeFileName(doc.title || 'Documento').replace(/^_+|_+$/g, '').slice(0, 60);
  const rawName = doc.fileName || '';
  const extMatch = rawName.match(/\.[a-zA-Z0-9]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.pdf';
  return `Anexo_${categorySlug}_${titleSlug}${ext}`;
}

export function buildIntegrationManifestText(
  client: ClientRecord,
  companyName: string,
  warningDays = 30
): string {
  const docs = client.documents || [];
  const lines: string[] = [
    '====================================================================',
    'DOSSIÊ DE INTEGRAÇÃO DO COLABORADOR',
    '====================================================================',
    `Empresa Empregadora: ${companyName}`,
    `Colaborador: ${client.name}`,
    `CPF: ${client.documentNumber}`,
    `RG: ${client.rg || client.stateRegistration || 'Não informado'}`,
    `CTPS: ${client.ctps || 'Não informado'}`,
    `Matrícula: ${client.employeeCode || 'Não informado'}`,
    `Cargo / Função: ${client.jobRole || 'Não informado'}`,
    `Setor: ${client.sector || 'Não informado'}`,
    `Data de Admissão: ${client.admissionDate || 'Não informado'}`,
    `Telefone: ${client.phone || 'Não informado'}`,
    `E-mail: ${client.email || 'Não informado'}`,
    `Endereço: ${client.address.street}, ${client.address.number}${client.address.complement ? ` - ${client.address.complement}` : ''}, ${client.address.neighborhood}, ${client.address.city}/${client.address.state} - CEP ${client.address.zipCode}`,
    `Exportado em: ${new Date().toLocaleString('pt-BR')}`,
    '',
    '--------------------------------------------------------------------',
    `RELAÇÃO DE DOCUMENTOS E VALIDADES (${docs.length} registro(s))`,
    '--------------------------------------------------------------------',
  ];

  if (docs.length === 0) {
    lines.push('Nenhum anexo pessoal cadastrado neste dossiê.');
  } else {
    docs.forEach((doc, idx) => {
      const meta = getCategoryMeta(doc.category);
      const ev = evaluateExpiration(doc.expiresAt, warningDays);
      lines.push(
        `${idx + 1}. [${meta.shortLabel}] ${doc.title}`,
        `   Arquivo no ZIP: ${doc.hasFile && doc.fileName ? buildFlatAttachmentFileName(doc) : 'Sem arquivo anexado (apenas controle de validade)'}`,
        `   Emissão: ${formatIsoDateBR(doc.issuedAt)} | Validade: ${doc.expiresAt ? `${formatIsoDateBR(doc.expiresAt)} (${ev.label})` : 'Sem validade'}`,
        ...(doc.notes ? [`   Obs.: ${doc.notes}`] : []),
        ''
      );
    });
  }

  return lines.join('\n');
}
