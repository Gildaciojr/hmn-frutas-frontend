import { api } from "@/core/http/api";

export type SituacaoComprovante = "VALIDO" | "ESTORNADO" | "CANCELADO";
/** Lançamento individual, operação de várias cargas ou documento do estorno. */
export type DocumentoComprovante = "PAGAMENTO" | "OPERACAO" | "ESTORNO";

export interface Comprovante {
  pagamentoId: string;
  /** Muda quando qualquer dado impresso muda; o PDF só vale para a versão em que foi gerado. */
  versao: string;
  numero: string;
  natureza: "PAGAMENTO" | "RECEBIMENTO";
  titulo: string;
  situacao: SituacaoComprovante;
  quitacao: "INTEGRAL" | "PARCIAL" | "QUITACAO";
  contraparte: { id: string | null; tipo: "CLIENTE" | "FORNECEDOR"; nome: string; telefone: string | null };
  referencia: string;
  valor: string;
  formaPagamento: string;
  efetuadoEm: string;
  possuiObservacoes: boolean;
  operacao: { numero: string; quantidade: number; valor: string; situacao: SituacaoComprovante } | null;
  estorno: { numero: string; efetuadoEm: string } | null;
}

export async function obterComprovante(pagamentoId: string): Promise<Comprovante> {
  const resposta = await api.get<{ data: Comprovante }>(`/financeiro/comprovantes/${encodeURIComponent(pagamentoId)}`);
  return resposta.data.data;
}

export interface ArquivoComprovante {
  url: string;
  filename: string;
  title: string;
}

/** Endereço, nome do arquivo e título do documento. Nenhum valor financeiro sai da tela para o PDF. */
export function arquivoDoComprovante(
  comprovante: Comprovante,
  documento: DocumentoComprovante = "PAGAMENTO",
  incluirObservacoes = false,
): ArquivoComprovante {
  const base = `/financeiro/comprovantes/${encodeURIComponent(comprovante.pagamentoId)}`;
  if (documento === "ESTORNO" && comprovante.estorno)
    return {
      url: `${base}/estorno/pdf`,
      filename: `HMN-COMPROVANTE-${comprovante.estorno.numero}.pdf`,
      title: `Comprovante de estorno ${comprovante.estorno.numero}`,
    };
  const operacao = documento === "OPERACAO" ? comprovante.operacao : null;
  const { numero, situacao } = operacao ?? comprovante;
  const opcoes = [operacao && "escopo=OPERACAO", incluirObservacoes && "observacoes=sim"].filter(Boolean).join("&");
  return {
    url: `${base}/pdf${opcoes ? `?${opcoes}` : ""}`,
    filename: `HMN-COMPROVANTE-${numero}${situacao === "VALIDO" ? "" : `-${situacao}`}.pdf`,
    title: `Comprovante de ${comprovante.natureza === "PAGAMENTO" ? "pagamento" : "recebimento"} ${numero}`,
  };
}

/** Aviso para quem estava com o documento aberto quando a situação mudou em outro lugar. */
export function mudancaDoComprovante(antes: Comprovante, depois: Comprovante): string {
  const estornou =
    (!antes.estorno && depois.estorno !== null) || // Estorno de uma das cargas: a operação continua válida, mas o total muda.
    (depois.operacao?.situacao !== antes.operacao?.situacao || depois.operacao?.valor !== antes.operacao?.valor);
  const motivo = estornou
    ? depois.estorno && !antes.estorno
      ? "Este lançamento foi estornado."
      : "Uma ou mais cargas desta operação foram estornadas."
    : "Os dados deste lançamento foram atualizados.";
  return `${motivo} O PDF anterior foi descartado; confira o documento atualizado antes de baixar ou compartilhar.`;
}

/** Identificador do lançamento que o backend confirmou; sem ele não se oferece comprovante. */
export function pagamentoRegistradoId(resposta: unknown): string | null {
  if (typeof resposta !== "object" || resposta === null) return null;
  const registrado: unknown = Reflect.get(resposta, "pagamentoRegistrado");
  if (typeof registrado !== "object" || registrado === null) return null;
  const id: unknown = Reflect.get(registrado, "id");
  return typeof id === "string" ? id : null;
}
