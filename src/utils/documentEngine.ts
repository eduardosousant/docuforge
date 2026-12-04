import { ClientRecord, CompanyProfile, DocumentTemplate, ServiceItem } from '../types';

/**
 * Format currency to Brazilian Real format: R$ 1.250,00
 */
export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

/**
 * Format standard date into formal Brazilian long date: "30 de setembro de 2026"
 */
export function formatLongDatePT(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/**
 * Standard preset terms for service / temporary contracts in Brazil
 */
export const STANDARD_CONTRACT_TERMS = [
  { label: '30 dias', value: '30 (trinta) dias', days: 30 },
  { label: '45 dias', value: '45 (quarenta e cinco) dias', days: 45 },
  { label: '60 dias (2 meses)', value: '2 (dois) meses', days: 60 },
  { label: '90 dias (3 meses)', value: '3 (três) meses', days: 90 },
  { label: '6 meses', value: '6 (seis) meses', days: 180 },
  { label: '12 meses (1 ano)', value: '12 (doze) meses', days: 365 },
];

/**
 * Formats a date string (DD/MM/AAAA or YYYY-MM-DD) into full formal Portuguese:
 * e.g. "23/03/2026" -> "23 de março de 2026"
 * e.g. "01/09/2026" -> "01 de setembro de 2026"
 */
export function formatDateStringToLongPT(dateStr?: string): string {
  if (!dateStr || !dateStr.trim()) {
    return formatLongDatePT(new Date());
  }

  const trimmed = dateStr.trim();

  // If already in "DD de MMMM de AAAA" format, keep it
  if (/^\d{1,2}\s+de\s+[a-zA-ZçÇãÃéÉáÁíÍóÓúÚ]+\s+de\s+\d{4}$/i.test(trimmed)) {
    return trimmed;
  }

  const monthNames = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];

  // DD/MM/YYYY format
  const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brMatch) {
    const rawDay = brMatch[1];
    const day = parseInt(rawDay, 10);
    const month = parseInt(brMatch[2], 10);
    const year = parseInt(brMatch[3], 10);

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const formattedDay = (rawDay.length === 2 && rawDay.startsWith('0')) ? `0${day}` : `${day}`;
      return `${formattedDay} de ${monthNames[month - 1]} de ${year}`;
    }
  }

  // YYYY-MM-DD format
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const formattedDay = day < 10 ? `0${day}` : `${day}`;
      return `${formattedDay} de ${monthNames[month - 1]} de ${year}`;
    }
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return formatLongDatePT(parsed);
  }

  return trimmed;
}

/**
 * Format date to standard Brazilian short date: "30/09/2026"
 */
export function formatShortDatePT(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/**
 * Converts numbers into Brazilian Portuguese currency words (valor por extenso)
 */
export function numberToCurrencyWordsPT(amount: number): string {
  if (isNaN(amount) || amount === 0) return 'zero reais';

  const units = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
  const teens = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const tens = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const hundreds = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

  function convertGroup(n: number): string {
    if (n === 100) return 'cem';
    let output = '';
    const h = Math.floor(n / 100);
    const remainder = n % 100;
    const t = Math.floor(remainder / 10);
    const u = remainder % 10;

    if (h > 0) {
      output += hundreds[h];
      if (remainder > 0) output += ' e ';
    }

    if (remainder >= 10 && remainder < 20) {
      output += teens[remainder - 10];
    } else {
      if (t > 0) {
        output += tens[t];
        if (u > 0) output += ' e ';
      }
      if (u > 0) {
        output += units[u];
      }
    }
    return output;
  }

  const [intPartStr, decPartStr] = amount.toFixed(2).split('.');
  const intPart = parseInt(intPartStr, 10);
  const decPart = parseInt(decPartStr, 10);

  let result = '';

  if (intPart > 0) {
    const millions = Math.floor(intPart / 1_000_000);
    const thousands = Math.floor((intPart % 1_000_000) / 1000);
    const unitsGroup = intPart % 1000;

    const parts: string[] = [];

    if (millions > 0) {
      parts.push(millions === 1 ? 'um milhão' : `${convertGroup(millions)} milhões`);
    }

    if (thousands > 0) {
      parts.push(thousands === 1 ? 'um mil' : `${convertGroup(thousands)} mil`);
    }

    if (unitsGroup > 0) {
      parts.push(convertGroup(unitsGroup));
    }

    result += parts.join(' e ') + (intPart === 1 ? ' real' : ' reais');
  }

  if (decPart > 0) {
    if (result.length > 0) result += ' e ';
    result += convertGroup(decPart) + (decPart === 1 ? ' centavo' : ' centavos');
  }

  return result || 'zero reais';
}

/**
 * Extracts all unique {{variable}} names from template text
 */
export function extractVariables(content: string): string[] {
  const matches = content.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || [];
  const uniqueVars = Array.from(new Set(matches.map(m => m.replace(/\{\{|\}\}/g, ''))));
  return uniqueVars;
}

/**
 * Generates automated protocol number
 */
export function generateDocumentNumber(prefix = 'DOC'): string {
  const year = new Date().getFullYear();
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${random}`;
}

/**
 * Compiles a dictionary of all available variables from company and client records
 */
export function buildVariableMap(
  client: ClientRecord,
  company: CompanyProfile,
  overrides: Record<string, string> = {}
): Record<string, string> {
  const now = new Date();
  
  const rawAdmissionDate = overrides.trabalhador_admissao || client.admissionDate || '23/03/2026';
  const admissionDateLong = formatDateStringToLongPT(rawAdmissionDate);

  const map: Record<string, string> = {
    // Cliente
    cliente_nome: client.name,
    cliente_nome_fantasia: client.tradeName || client.name,
    cliente_tipo_documento: client.documentType,
    cliente_documento: client.documentNumber,
    cliente_ie: client.stateRegistration || 'Isento',
    cliente_email: client.email,
    cliente_telefone: client.phone,
    cliente_endereco_completo: `${client.address.street}, nº ${client.address.number}${client.address.complement ? ` - ${client.address.complement}` : ''}, Bairro ${client.address.neighborhood}, ${client.address.city}/${client.address.state}, CEP ${client.address.zipCode}`,
    cliente_cidade: client.address.city,
    cliente_estado: client.address.state,
    cliente_cep: client.address.zipCode,
    cliente_representante: client.legalRepresentative,
    cliente_cargo_representante: client.representativeRole,
    cliente_cpf_representante: client.representativeCpf,
    
    // Empresa Emissora
    empresa_nome: company.name,
    empresa_nome_fantasia: company.tradeName,
    empresa_cnpj: company.cnpj,
    empresa_ie: company.stateRegistration,
    empresa_email: company.email,
    empresa_telefone: company.phone,
    empresa_site: company.website,
    empresa_endereco_completo: `${company.address.street}, nº ${company.address.number}${company.address.complement ? ` - ${company.address.complement}` : ''}, ${company.address.neighborhood}, ${company.address.city}/${company.address.state}, CEP ${company.address.zipCode}`,
    empresa_cidade: company.address.city,
    empresa_estado: company.address.state,
    empresa_tagline: company.tagline || 'Soluções Corporativas e Ambientais',
    empresa_slogan: company.tagline || 'Soluções Corporativas e Ambientais',
    empresa_signatario: overrides.empresa_signatario || company.signatureName || 'Marcus Vinicius Ferreira Marques',
    empresa_signatario_cargo: overrides.empresa_signatario_cargo || company.signatureRole || 'SÓCIO-ADMINISTRADOR',
    empresa_signatario_doc: overrides.empresa_signatario_doc || company.signatureDocument || '015.661.571-10',
    empresa_banco: company.bankName,
    empresa_agencia: company.bankAgency,
    empresa_conta: company.bankAccount,
    empresa_pix: company.pixKey,

    // Dados do Trabalhador / Colaborador (EPI e NRs)
    trabalhador_nome: client.name,
    trabalhador_profissao: client.profession || 'autônomo',
    trabalhador_cargo: client.jobRole || client.representativeRole || 'AUXILIAR DE PRODUÇÃO E MONITORAMENTO AMBIENTAL',
    trabalhador_setor: client.sector || 'Operações & Monitoramento Ambiental',
    trabalhador_admissao: rawAdmissionDate,
    trabalhador_cpf: client.documentNumber,
    trabalhador_rg: client.rg || client.stateRegistration || 'SSP/MT',
    trabalhador_ctps: client.ctps || 'Série 0040-MT',
    trabalhador_matricula: client.employeeCode || `MB-${client.id.slice(-4).toUpperCase()}`,
    trabalhador_endereco_completo: overrides.trabalhador_endereco_completo || (client.address?.street ? `${client.address.street}, ${client.address.number || 'S/N'}${client.address.complement ? `, ${client.address.complement}` : ''}, ${client.address.neighborhood || ''}, ${client.address.city || ''}, ${client.address.state || ''}, - CEP: ${client.address.zipCode || ''}` : ''),
    trabalhador_cidade: client.address?.city || '',
    trabalhador_estado: client.address.state,
    trabalhador_cep: client.address.zipCode,
    empresa_cidade_uf: `${company.address.city}-${company.address.state}`,

    // Variáveis Específicas do Contrato de Prestação de Serviços Temporário (Empreitada)
    servicos_atividades_detalhadas: overrides.servicos_atividades_detalhadas || 'coleta de dados ambientais e realiza o levantamento e coleta de dados de campo em diversas áreas ambientais, como fauna, flora, qualidade da água , solos e outros indicadores ambientais, auxiliar na montagem e desmontagem de equipamentos de perfuração, preparar e organizar ferramentas, tubulações e materiais no local de trabalho, apoia o poceiro na operação de bombas, sondas, guinchos e compressores, realizar limpeza e organização da área após a execução do serviço.',
    prazo_contrato_extenso: overrides.prazo_contrato_extenso || '2 (dois) meses',
    data_inicio_contrato: overrides.data_inicio_contrato || admissionDateLong,
    valor_diaria_formatado: overrides.valor_diaria_formatado || 'R$ 200,00',
    valor_diaria_extenso: overrides.valor_diaria_extenso || 'R$ 200,00 (duzentos reais)',
    periodicidade_pagamento: overrides.periodicidade_pagamento || 'semanalmente',
    data_assinatura_contrato: overrides.data_assinatura_contrato || admissionDateLong,

    // Datas e Calendário
    data_extenso: formatLongDatePT(now),
    data_atual: formatShortDatePT(now),
    ano_atual: overrides.ano_atual || now.getFullYear().toString(),
    mes_atual: overrides.mes_atual || now.toLocaleString('pt-BR', { month: 'long' }),
    dia_atual: overrides.dia_atual || now.getDate().toString(),
    dia_dois_digitos: overrides.dia_dois_digitos || now.getDate().toString().padStart(2, '0'),
    mes_dois_digitos: overrides.mes_dois_digitos || (now.getMonth() + 1).toString().padStart(2, '0'),
    data_documento_formatada: `${overrides.dia_dois_digitos || now.getDate().toString().padStart(2, '0')}/${overrides.mes_dois_digitos || (now.getMonth() + 1).toString().padStart(2, '0')}/${overrides.ano_atual || now.getFullYear().toString()}`,

    // Defaults que podem ser sobrescritos
    numero_documento: overrides.numero_documento || generateDocumentNumber(),
    objeto_contrato: overrides.objeto_contrato || 'Prestação continuada de serviços técnicos especializados e consultoria operacional.',
    prazo_vigencia: overrides.prazo_vigencia || '12 (doze) meses a contar da data de assinatura deste instrumento.',
    condicoes_pagamento: overrides.condicoes_pagamento || 'Em até 5 (cinco) dias úteis após emissão da competente Nota Fiscal de Serviços via transferência ou PIX.',
    foro_comarca: client.address.city,
    ...overrides,
  };

  return map;
}

/**
 * Replaces all {{variable}} occurrences with values from dictionary
 */
export function interpolateContent(
  templateContent: string,
  variables: Record<string, string>
): { result: string; missingVars: string[] } {
  const missingVars: string[] = [];
  
  // Placeholders that are rendered dynamically by components (like tables)
  const preservedPlaceholders = [
    'TABELA_EPI_DINAMICA',
    'TABELA_ITENS_DINAMICA',
  ];

  const result = templateContent.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, varName) => {
    // If it's a structural component placeholder and not explicitly passed in variables, preserve it!
    if (preservedPlaceholders.includes(varName) && (!(varName in variables) || !variables[varName])) {
      return match;
    }

    if (varName in variables && variables[varName] !== undefined && variables[varName] !== '') {
      return variables[varName];
    }
    missingVars.push(varName);
    return `[A PREENCHER: ${varName}]`;
  });

  return { result, missingVars: Array.from(new Set(missingVars)) };
}
