/**
 * Service for integration with ViaCEP Webservice (https://viacep.com.br/)
 * Provides automatic address lookup, CEP formatting, and full address assembly.
 */

export interface ViaCepResponse {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string; // Cidade
  uf: string;         // Estado (sigla de 2 letras)
  estado?: string;    // Nome completo do estado
  regiao?: string;
  ibge?: string;
  gia?: string;
  ddd?: string;
  siafi?: string;
  erro?: boolean | string;
}

/**
 * Remove any non-numeric character from CEP string
 */
export function cleanCep(cep: string): string {
  return (cep || '').replace(/\D/g, '');
}

/**
 * Format string to Brazilian CEP mask: XXXXX-XXX
 */
export function formatCep(cep: string): string {
  const digits = cleanCep(cep).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/**
 * Queries the public ViaCEP REST API for address data.
 * Throws human-readable Portuguese errors if invalid or not found.
 */
export async function fetchAddressByCep(rawCep: string): Promise<ViaCepResponse> {
  const digits = cleanCep(rawCep);

  if (digits.length !== 8) {
    throw new Error('O CEP informado deve conter exatamente 8 dígitos numéricos.');
  }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    
    if (!response.ok) {
      throw new Error(`Falha na comunicação com o ViaCEP (código ${response.status}).`);
    }

    const data: ViaCepResponse = await response.json();

    if (data.erro === true || data.erro === 'true') {
      throw new Error(`CEP ${formatCep(rawCep)} não foi localizado na base dos Correios.`);
    }

    return data;
  } catch (err: any) {
    if (err?.message?.includes('CEP')) {
      throw err;
    }
    throw new Error('Não foi possível consultar o CEP no momento. Verifique sua conexão à internet.');
  }
}

/**
 * Assembles a standardized Brazilian full address string from ViaCEP data:
 * Example: "R Carlos de Castilho, S/N, LT 04 QD, Centro Sul, Várzea Grande, MT, - CEP: 78125-722"
 */
export function formatFullAddressFromViaCep(
  data: ViaCepResponse,
  number: string = 'S/N',
  customComplement?: string
): string {
  const logradouro = data.logradouro ? data.logradouro.trim() : '';
  const num = number && number.trim() ? number.trim() : 'S/N';
  const comp = customComplement !== undefined ? customComplement.trim() : (data.complemento || '').trim();
  const compPart = comp ? `, ${comp}` : '';
  const bairro = data.bairro ? `, ${data.bairro.trim()}` : '';
  const cidadeUf = `${data.localidade || ''}, ${data.uf || ''}`.trim();
  const cepFormatted = formatCep(data.cep || '');

  return `${logradouro}, ${num}${compPart}${bairro}, ${cidadeUf}, - CEP: ${cepFormatted}`.trim();
}
