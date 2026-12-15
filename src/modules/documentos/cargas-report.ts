/** Modelo do Relatório de Cargas. Somente leitura: soma o que a API gravou. */
import type { Compra } from "@/modules/compras/hooks/useCompras";
import type { Venda } from "@/modules/vendas/services/vendas.service";
import { formatOperationalDate } from "@/shared/utils/report-period";

export type Campo = [rotulo: string, valor: string];
export type TipoRelatorio = "compras" | "vendas";

export interface TituloLido {
  id?: string;
  acordoReferenciaId?: string | null;
  situacaoAcordo?: string | null;
  saldoNegociado?: string | number | null;
  valor?: string | number | null;
  valorPago?: string | number | null;
  valorRestante?: string | number | null;
  statusFinanceiro?: string | null;
  substituidaPorAcordoId?: string | null;
  acordoOrigemId?: string | null;
  vencimento?: string | null;
  pagamentos?: unknown[];
}
export type CompraDocumento = Omit<Compra, "transacoes"> & {
  transacoes?: TituloLido[];
};

export interface BlocoCarga {
  id: string;
  codigo: string;
  data: string;
  placa: string;
  parceiro: string;
  complemento: string;
  situacao: string;
  campos: Campo[];
  observacoes: string;
}

export interface Fechamento {
  total: number;
  quitado: number;
  saldo: number;
  /** Apenas informativo: nunca é gravado nem tratado como desconto. */
  arredondado: { saldo: number; diferenca: number } | null;
}

export interface RelatorioCargas {
  tipo: TipoRelatorio;
  filtros: string[];
  resumo: Campo[];
  blocos: BlocoCarga[];
  fechamento: Fechamento;
  consolidacao?: ConsolidacaoFinanceira;
}

const centavos = (valor: unknown) => {
  const numero = Number(valor ?? 0);
  if (!Number.isFinite(numero))
    throw new Error("O relatório contém um valor inválido. Gere novamente.");
  return Math.round(numero * 100);
};
export const dinheiro = (valor: unknown) =>
  (centavos(valor) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const numero = (valor: unknown) =>
  Number(valor ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const kg = (valor: unknown) => `${numero(valor)} kg`;
const somar = <T>(itens: T[], ler: (item: T) => unknown) =>
  itens.reduce((soma, item) => soma + Math.round(Number(ler(item) ?? 0) * 1000), 0) /
  1000;
const somarDinheiro = <T>(itens: T[], ler: (item: T) => unknown) =>
  itens.reduce((soma, item) => soma + centavos(ler(item)), 0) / 100;

/** HALF_UP para o real inteiro mais próximo, sem alterar o saldo exato. */
export function arredondarSaldo(saldo: number) {
  const exato = centavos(saldo);
  const inteiro = Math.sign(exato) * Math.round(Math.abs(exato) / 100) * 100;
  return { saldo: inteiro / 100, diferenca: (inteiro - exato) / 100 };
}

export function lerTitulos(titulos: TituloLido[] = []) {
  const ativos = titulos.filter((t) => t.statusFinanceiro !== "CANCELADO");
  const quitado = somarDinheiro(ativos, (t) => t.valorPago);
  const saldo = somarDinheiro(ativos, (t) =>
    t.valorRestante ?? Number(t.valor ?? 0) - Number(t.valorPago ?? 0),
  );
  const negociado = ativos.some((t) => t.substituidaPorAcordoId);
  const estadoAcordo = ativos.find(t => t.situacaoAcordo)?.situacaoAcordo;
  const situacao = !titulos.length
    ? "Sem título"
    : !ativos.length
      ? "Título cancelado"
      : estadoAcordo ? estadoAcordo
      : negociado && saldo <= 0
        ? "Saldo em acordo"
        : saldo <= 0
        ? "Quitado"
        : quitado > 0
          ? "Parcial"
          : "Pendente";
  return {
    quitado,
    saldo,
    situacao,
    vencimento: ativos.find((t) => t.vencimento)?.vencimento ?? null,
    pagamentos: ativos.reduce((n, t) => n + (t.pagamentos?.length ?? 0), 0),
  };
}

function fechar(
  total: number,
  quitado: number,
  saldo: number,
  arredondar: boolean,
): Fechamento {
  return {
    total,
    quitado,
    saldo,
    arredondado: arredondar ? arredondarSaldo(saldo) : null,
  };
}

const presentes = (lista: (Campo | null)[]) =>
  lista.filter((campo): campo is Campo => campo !== null);

/** A composição é sempre consolidada. Nunca distribui ajustes ou caixa por carga. */
export interface AcordoRelacionado {
  id: string;
  tipo?: "ENTRADA" | "SAIDA";
  contraparteId?: string;
  estado?: "ATIVO" | "REVERTIDO";
  valorOriginal?: string | number;
  saldoOriginal?: string | number;
  pagamentosAnteriores?: string | number;
  desconto?: string | number;
  acrescimo?: string | number;
  valorAcordado?: string | number;
  titulo: { valorRestante?: string | number | null; valorPago?: string | number | null } | null;
  titulos?: { transacaoId: string; transacao: { compra?: { id: string } | null; venda?: { id: string } | null } }[];
}
export interface AcordoNoRelatorio {
  id: string;
  escopo: "INTEGRAL" | "PARCIAL" | "REVERTIDO";
  operacoesNoFiltro: number;
  totalOperacoes: number;
  situacao: string;
  valores: Campo[];
  acesso: string;
}
export interface ConsolidacaoFinanceira {
  pagamentosDiretos: number;
  descontos: number;
  acrescimos: number;
  pagamentosAcordos: number;
  saldoIndependente: number;
  saldoEfetivo: number | null;
  situacao: string;
  acordos: AcordoNoRelatorio[];
}
export function consolidarFinanceiro(
  tipo: TipoRelatorio,
  operacoes: { id: string; contraparteId?: string | null; transacoes?: TituloLido[] }[],
  acordos: AcordoRelacionado[],
): ConsolidacaoFinanceira {
  const selecionadas = new Map(operacoes.map(o => [o.id, o]));
  let direto = 0, independente = 0, descontos = 0, acrescimos = 0, pagamentos = 0, saldoAcordos = 0;
  for (const op of operacoes) for (const t of op.transacoes ?? []) {
    if (t.statusFinanceiro === "CANCELADO") continue;
    direto += centavos(t.valorPago);
    if (!t.substituidaPorAcordoId) independente += centavos(t.valorRestante ?? Number(t.valor ?? 0) - Number(t.valorPago ?? 0));
  }
  const vistos = new Set<string>(), incluidos = new Set<string>();
  const detalhes: AcordoNoRelatorio[] = [];
  for (const a of acordos) {
    if (vistos.has(a.id)) continue;
    vistos.add(a.id);
    const ids = [...new Set((a.titulos ?? []).flatMap(t => {
      const id = tipo === "compras" ? t.transacao.compra?.id : t.transacao.venda?.id;
      return id ? [id] : [];
    }))];
    const dentro = ids.filter(id => selecionadas.has(id));
    if (a.tipo && a.tipo !== (tipo === "compras" ? "SAIDA" : "ENTRADA")) throw new Error("Acordo de direção incompatível com o relatório.");
    for (const id of dentro) if (a.contraparteId && selecionadas.get(id)?.contraparteId !== a.contraparteId) throw new Error("A contraparte mudou durante a emissão. Gere novamente.");
    const integral = ids.length > 0 && dentro.length === ids.length && (a.titulos?.length ?? 0) === ids.length;
    const revertido = a.estado === "REVERTIDO";
    const escopo = revertido ? "REVERTIDO" : integral ? "INTEGRAL" : "PARCIAL";
    const restante = centavos(a.titulo?.valorRestante), pago = centavos(a.titulo?.valorPago);
    const situacao = revertido ? "Acordo revertido" : centavos(a.valorAcordado) === 0 && a.valorAcordado !== undefined ? "Liquidado por desconto integral" : restante === 0 ? "Liquidado mediante acordo" : pago > 0 ? "Acordo parcialmente pago" : "Acordo em aberto";
    const valores: Campo[] = [];
    if (integral && !revertido) {
      descontos += centavos(a.desconto); acrescimos += centavos(a.acrescimo); pagamentos += pago; saldoAcordos += restante;
      dentro.forEach(id => incluidos.add(id));
      valores.push(["Saldo original negociado", dinheiro(a.saldoOriginal)], ["Desconto negociado", dinheiro(a.desconto)], ["Acréscimo negociado", dinheiro(a.acrescimo)], ["Valor acordado", dinheiro(a.valorAcordado)], ["Pagamentos reais do acordo", dinheiro(pago / 100)], ["Saldo efetivo do acordo", dinheiro(restante / 100)]);
    }
    detalhes.push({ id: a.id, escopo, operacoesNoFiltro: dentro.length, totalOperacoes: a.titulos?.length || ids.length, situacao, valores, acesso: `/financeiro#acordo-${a.id}` });
  }
  const parcial = detalhes.some(a => a.escopo === "PARCIAL") || operacoes.some(o => (o.transacoes ?? []).some(t => t.substituidaPorAcordoId && !incluidos.has(o.id)));
  const efetivo = parcial ? null : (independente + saldoAcordos) / 100;
  return { pagamentosDiretos: direto / 100, descontos: descontos / 100, acrescimos: acrescimos / 100, pagamentosAcordos: pagamentos / 100, saldoIndependente: independente / 100, saldoEfetivo: efetivo,
    situacao: parcial ? "Saldo não individualizável: acordo abrange outras operações" : efetivo === 0 ? "Liquidado" : "Em aberto", acordos: detalhes };
}

const campoAcordo = (titulos: TituloLido[] = []): Campo | null => {
  const ids = [
    ...new Set(
      titulos.flatMap((t) =>
        t.substituidaPorAcordoId ? [t.substituidaPorAcordoId] : [],
      ),
    ),
  ];
  return ids.length
    ? [
        "Saldo no acordo",
        ids.map((id) => id.slice(0, 8).toUpperCase()).join(", "),
      ]
    : null;
};

export function montarRelatorioCompras(
  compras: CompraDocumento[],
  filtros: string[],
  arredondar: boolean,
  acordos: AcordoRelacionado[] = [],
): RelatorioCargas {
  const lidas = compras.map((compra) => ({
    compra,
    financeiro: lerTitulos(compra.transacoes),
  }));
  const consolidacao = consolidarFinanceiro("compras", compras.map(c => ({ ...c, contraparteId: c.fornecedorId })), acordos);
  const total = somarDinheiro(compras, (c) => c.valorTotal);
  const pago = somarDinheiro(lidas, (l) => l.financeiro.quitado);
  const saldo = somarDinheiro(lidas, (l) => l.financeiro.saldo);
  return {
    tipo: "compras",
    filtros,
    resumo: [
      ["Cargas", String(compras.length)],
      ["Peso bruto", kg(somar(compras, (c) => c.kgBruto))],
      ["Peso líquido", kg(somar(compras, (c) => c.kgLiquido))],
      ["Frutas", numero(somar(compras, (c) => c.quantidadeFrutas))],
      ["Total das compras", dinheiro(total)],
      ["Valor pago", dinheiro(pago)],
      [acordos.length ? "Saldo fora dos acordos" : "Saldo a pagar", dinheiro(saldo)],
      ...(acordos.length ? [["Pagamentos reais dos acordos", dinheiro(consolidacao.pagamentosAcordos)], ["Saldo efetivo consolidado", consolidacao.saldoEfetivo === null ? "Ver fechamento" : dinheiro(consolidacao.saldoEfetivo)]] as Campo[] : []),
      [
        "Cargas com pagamento",
        String(lidas.filter((l) => l.financeiro.quitado > 0).length),
      ],
    ],
    blocos: lidas.map(({ compra, financeiro }) => ({
      id: compra.id,
      codigo: compra.numeroFolha
        ? `Folha ${compra.numeroFolha}`
        : `Carga ${compra.id.slice(0, 8).toUpperCase()}`,
      data: formatOperationalDate(compra.dataCompra),
      placa: compra.placa || "Sem placa",
      parceiro:
        [compra.fornecedor?.nome, compra.fornecedor?.sobrenome]
          .filter(Boolean)
          .join(" ") ||
        compra.clienteNomeSnapshot ||
        "Fornecedor não informado",
      complemento: compra.fazendaFornecedor?.nome ?? "",
      situacao: financeiro.situacao,
      campos: presentes([
        ["Peso bruto", kg(compra.kgBruto)],
        ["Peso líquido", kg(compra.kgLiquido)],
        ["Frutas", numero(compra.quantidadeFrutas)],
        ["Média por fruta", kg(compra.mediaFruta)],
        ["Preço por kg", dinheiro(compra.precoKg)],
        compra.descontoKgCalculado > 0
          ? ["Peso descontado", kg(compra.descontoKgCalculado)]
          : null,
        Number(compra.despesas) > 0
          ? ["Despesas", dinheiro(compra.despesas)]
          : null,
        Number(compra.icmsOutros) > 0
          ? [
              compra.icmsNoCalculo ? "ICMS descontado" : "ICMS informado",
              dinheiro(compra.icmsOutros),
            ]
          : null,
        ["Total da compra", dinheiro(compra.valorTotal)],
        ["Valor pago", dinheiro(financeiro.quitado)],
        ["Saldo", dinheiro(financeiro.saldo)],
        campoAcordo(compra.transacoes),
        financeiro.vencimento
          ? ["Vencimento", formatOperationalDate(financeiro.vencimento)]
          : null,
      ]),
      observacoes: compra.observacoes?.trim() ?? "",
    })),
    fechamento: fechar(total, pago, saldo, arredondar),
    consolidacao,
  };
}

/** Cada venda (inclusive parcial) entra só com o próprio peso e valor. */
export function montarRelatorioVendas(
  vendas: Venda[],
  filtros: string[],
  arredondar: boolean,
  acordos: AcordoRelacionado[] = [],
): RelatorioCargas {
  const lidas = vendas.map((venda) => ({
    venda,
    financeiro: lerTitulos(venda.transacoes),
  }));
  const consolidacao = consolidarFinanceiro("vendas", vendas.map(v => ({ ...v, contraparteId: v.clienteId })), acordos);
  const total = somarDinheiro(vendas, (v) => v.valorTotal);
  const recebido = somarDinheiro(lidas, (l) => l.financeiro.quitado);
  const saldo = somarDinheiro(lidas, (l) => l.financeiro.saldo);
  const origens = new Set(
    vendas.flatMap((v) => (v.compraOrigemId ? [v.compraOrigemId] : [])),
  );
  return {
    tipo: "vendas",
    filtros,
    resumo: [
      ["Vendas", String(vendas.length)],
      ["Cargas de origem", String(origens.size)],
      ["Vendas avulsas", String(vendas.filter((v) => !v.compraOrigemId).length)],
      ["Frutas", numero(somar(vendas, (v) => v.quantidadeFrutas))],
      ["Peso bruto", kg(somar(vendas, (v) => v.pesoBruto))],
      ["Peso líquido", kg(somar(vendas, (v) => v.pesoLiquido))],
      ["Total das vendas", dinheiro(total)],
      ["Valor recebido", dinheiro(recebido)],
      [acordos.length ? "Saldo fora dos acordos" : "Saldo a receber", dinheiro(saldo)],
      ...(acordos.length ? [["Pagamentos reais dos acordos", dinheiro(consolidacao.pagamentosAcordos)], ["Saldo efetivo consolidado", consolidacao.saldoEfetivo === null ? "Ver fechamento" : dinheiro(consolidacao.saldoEfetivo)]] as Campo[] : []),
      [
        "Recebimentos registrados",
        String(lidas.reduce((n, l) => n + l.financeiro.pagamentos, 0)),
      ],
    ],
    blocos: lidas.map(({ venda, financeiro }) => ({
      id: venda.id,
      codigo: venda.numeroRomaneio
        ? `Romaneio ${venda.numeroRomaneio}`
        : venda.numeroPedido
          ? `Pedido ${venda.numeroPedido}`
          : `Venda ${venda.id.slice(0, 8).toUpperCase()}`,
      data: formatOperationalDate(venda.dataVenda ?? venda.createdAt),
      placa: venda.placa || "Sem placa",
      parceiro:
        venda.cliente?.nome || venda.clienteNomeSnapshot || "Sem cliente",
      complemento: [
        venda.numeroPedido ? `Pedido ${venda.numeroPedido}` : "",
        venda.compraOrigemNumeroFolha
          ? `Carga: folha ${venda.compraOrigemNumeroFolha}`
          : venda.compraOrigemId
            ? ""
            : "Venda avulsa",
      ]
        .filter(Boolean)
        .join(" · "),
      situacao: financeiro.situacao,
      campos: presentes([
        ["Peso bruto", kg(venda.pesoBruto)],
        ["Peso líquido", kg(venda.pesoLiquido)],
        venda.quantidadeFrutas
          ? ["Frutas", numero(venda.quantidadeFrutas)]
          : null,
        venda.mediaFruta ? ["Média por fruta", kg(venda.mediaFruta)] : null,
        ["Preço por kg", dinheiro(venda.precoMelancia ?? venda.valorPorKg)],
        Number(venda.pesoDesconto) > 0
          ? ["Peso descontado", kg(venda.pesoDesconto)]
          : null,
        Number(venda.freteTotal) > 0
          ? ["Frete descontado", dinheiro(venda.freteTotal)]
          : null,
        Number(venda.icmsOutros) > 0
          ? [
              venda.icmsNoCalculo ? "ICMS descontado" : "ICMS informado",
              dinheiro(venda.icmsOutros),
            ]
          : null,
        ["Total da venda", dinheiro(venda.valorTotal)],
        ["Valor recebido", dinheiro(financeiro.quitado)],
        ["Saldo", dinheiro(financeiro.saldo)],
        campoAcordo(venda.transacoes),
        financeiro.vencimento
          ? ["Vencimento", formatOperationalDate(financeiro.vencimento)]
          : null,
      ]),
      observacoes: venda.observacoes?.trim() ?? "",
    })),
    fechamento: fechar(total, recebido, saldo, arredondar),
    consolidacao,
  };
}

export function camposConsolidados(total: number, c: ConsolidacaoFinanceira): Campo[] {
  return [["Valor comercial original", dinheiro(total)], ["Pagamentos diretos das operações", dinheiro(c.pagamentosDiretos)], ["Descontos negociados", dinheiro(c.descontos)], ["Acréscimos negociados", dinheiro(c.acrescimos)], ["Pagamentos reais dos acordos", dinheiro(c.pagamentosAcordos)], ["Saldo fora dos acordos", dinheiro(c.saldoIndependente)], ["Saldo efetivo do filtro", c.saldoEfetivo === null ? "Não individualizável: acordo com operações fora do filtro" : dinheiro(c.saldoEfetivo)], ["Situação de liquidação", c.situacao]];
}
