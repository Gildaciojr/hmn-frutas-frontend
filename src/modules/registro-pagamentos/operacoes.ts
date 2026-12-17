import { civilDoInstante } from "@/shared/charts/series";
import { matchesSearch } from "@/shared/utils/search-match";
import type { SmartOption } from "@/shared/components/SmartSelect";
import { centavos } from "@/modules/acordos/acordos";
import type { ModoRegistro, TituloFinanceiro } from "./registro-pagamentos.service";

export type Bloqueio = "ACORDO" | "QUITADO" | "CANCELADO" | "BAIXADO" | null;

export interface OperacaoView {
  key: string;
  titulo: TituloFinanceiro;
  kind: "VENDA" | "COMPRA" | "TITULO";
  participanteId: string;
  participante: string;
  identificador: string;
  placa: string;
  motorista: string;
  data: string;
  original: number;
  pago: number;
  saldo: number;
  situacao: string;
  tituloIndice: number;
  tituloTotal: number;
  bloqueio: Bloqueio;
}

/** Normaliza placa só para pesquisa: o valor persistido não muda. */
export const normalizarPlaca = (valor: string | null | undefined): string =>
  (valor ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const placaComHifen = (norm: string) => (norm.length > 3 ? `${norm.slice(0, 3)}-${norm.slice(3)}` : norm);

export function nomeParticipante(p: { nome: string; sobrenome?: string | null } | null | undefined): string {
  return p ? [p.nome, p.sobrenome].filter(Boolean).join(" ") : "";
}

export function bloqueioDoTitulo(t: TituloFinanceiro): Bloqueio {
  // Cancelamento comercial não bloqueia um saldo mantido: só o título cancelado ou baixado deixa de receber pagamento.
  if (t.statusFinanceiro === "CANCELADO") return "CANCELADO";
  if (t.statusFinanceiro === "BAIXADO") return "BAIXADO";
  if (t.substituidaPorAcordoId || t.acordoOrigemId) return "ACORDO";
  if (t.statusFinanceiro === "PAGO" || centavos(t.valorRestante) <= 0) return "QUITADO";
  return null;
}

export function paraOperacoes(
  titulos: readonly TituloFinanceiro[],
  modo: ModoRegistro,
  participanteFixo?: { id: string; nome: string },
): OperacaoView[] {
  const porOperacao = new Map<string, TituloFinanceiro[]>();
  for (const t of titulos) {
    const chave = t.venda?.id ?? t.compra?.id ?? t.id;
    porOperacao.set(chave, [...(porOperacao.get(chave) ?? []), t]);
  }
  const lista = titulos.map((t): OperacaoView => {
    const venda = t.venda ?? null;
    const compra = t.compra ?? null;
    const grupo = porOperacao.get(venda?.id ?? compra?.id ?? t.id) ?? [t];
    const pessoa = modo === "RECEBER" ? t.cliente : t.fornecedor;
    const nome =
      nomeParticipante(pessoa) ||
      participanteFixo?.nome ||
      (venda?.clienteNomeSnapshot ?? "") ||
      "Participante não identificado";
    const identificador = venda
      ? ["Pedido " + (venda.numeroPedido ?? "—"), venda.numeroRomaneio ? "Romaneio " + venda.numeroRomaneio : ""].filter(Boolean).join(" · ")
      : compra
        ? "Folha " + (compra.numeroFolha ?? "—")
        : t.descricao;
    const operacaoCancelada = venda?.status === "CANCELADA" || compra?.status === "CANCELADA";
    return {
      key: t.id,
      titulo: t,
      kind: venda ? "VENDA" : compra ? "COMPRA" : "TITULO",
      participanteId: pessoa?.id ?? participanteFixo?.id ?? "",
      participante: nome,
      identificador: operacaoCancelada ? `${identificador} · Operação cancelada (saldo mantido)` : identificador,
      placa: venda?.placa ?? compra?.placa ?? "",
      motorista: venda?.motoristaNome ?? compra?.motoristaNome ?? "",
      // Data operacional é civil (AAAA-MM-DD); só o título avulso usa o instante de criação.
      data: venda?.dataVenda ?? compra?.dataCompra ? (venda?.dataVenda ?? compra?.dataCompra ?? "").slice(0, 10) : civilDoInstante(t.createdAt ?? ""),
      original: Number(t.valor),
      pago: Number(t.valorPago),
      saldo: Number(t.valorRestante),
      situacao: t.statusFinanceiro,
      tituloIndice: grupo.findIndex((g) => g.id === t.id) + 1,
      tituloTotal: grupo.length,
      bloqueio: bloqueioDoTitulo(t),
    };
  });
  // Saldo em aberto primeiro; depois a operação mais recente.
  return lista.sort((a, b) => Number(b.saldo > 0) - Number(a.saldo > 0) || b.data.localeCompare(a.data));
}

export interface Filtros {
  participanteId: string;
  placa: string;
  motorista: string;
  busca: string;
}

export const FILTROS_VAZIOS: Filtros = { participanteId: "", placa: "", motorista: "", busca: "" };

export function chaveMotorista(nome: string): string {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

export function filtrar(operacoes: readonly OperacaoView[], f: Filtros): OperacaoView[] {
  const termo = f.busca.trim();
  const termoPlaca = normalizarPlaca(termo);
  return operacoes.filter((o) => {
    if (f.participanteId && o.participanteId !== f.participanteId) return false;
    if (f.placa && normalizarPlaca(o.placa) !== f.placa) return false;
    if (f.motorista && chaveMotorista(o.motorista) !== f.motorista) return false;
    if (!termo) return true;
    const v = o.titulo.venda;
    const c = o.titulo.compra;
    const placaOk = termoPlaca.length >= 3 && normalizarPlaca(o.placa).includes(termoPlaca);
    return (
      placaOk ||
      matchesSearch(termo, [
        o.participante,
        o.motorista,
        o.identificador,
        o.placa,
        v?.numeroPedido,
        v?.numeroRomaneio,
        v?.compraOrigemNumeroFolha,
        c?.numeroFolha,
        o.titulo.descricao,
      ])
    );
  });
}

export interface CadastroParticipante {
  id: string;
  nome: string;
  sobrenome?: string | null;
  ativo?: boolean;
}

/** Participantes com título em aberto + cadastro (inclui inativos) para consultar quitadas. */
export function opcoesParticipante(
  ops: readonly OperacaoView[],
  cadastro: readonly CadastroParticipante[] = [],
): SmartOption[] {
  const contagem = new Map<string, { nome: string; total: number }>();
  for (const o of ops) {
    if (!o.participanteId) continue;
    const atual = contagem.get(o.participanteId);
    contagem.set(o.participanteId, { nome: o.participante, total: (atual?.total ?? 0) + 1 });
  }
  const opcoes: SmartOption[] = [...contagem].map(([id, { nome, total }]) => ({
    id,
    title: nome,
    badge: total === 1 ? "1 em aberto" : `${total} em aberto`,
  }));
  for (const c of cadastro) {
    if (contagem.has(c.id)) continue;
    opcoes.push({ id: c.id, title: nomeParticipante(c), badge: c.ativo === false ? "inativo" : "sem saldo em aberto" });
  }
  return opcoes;
}

export function opcoesPlaca(ops: readonly OperacaoView[]): SmartOption[] {
  const mapa = new Map<string, SmartOption>();
  for (const o of ops) {
    const norm = normalizarPlaca(o.placa);
    if (norm && !mapa.has(norm)) mapa.set(norm, { id: norm, title: o.placa.toUpperCase(), keywords: [norm, placaComHifen(norm)] });
  }
  return [...mapa.values()];
}

export function opcoesMotorista(ops: readonly OperacaoView[]): SmartOption[] {
  const mapa = new Map<string, SmartOption>();
  for (const o of ops) {
    const chave = chaveMotorista(o.motorista);
    if (chave && !mapa.has(chave)) mapa.set(chave, { id: chave, title: o.motorista.trim() });
  }
  return [...mapa.values()];
}
