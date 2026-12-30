"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, ChevronRight, FileText, LoaderCircle, Search, X } from "lucide-react";

import { centavos, reais } from "@/modules/acordos/acordos";
import { RomaneioDaOperacao, type OperacaoComRomaneio } from "@/shared/components/RomaneioDaOperacao";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { enumLabel } from "@/shared/utils/enum-label";
import { isVersionConflict, operationalMessage } from "@/shared/utils/operational-message";
import { localPaymentDateTime } from "@/shared/utils/payment-time";
import { ComprovanteRegistrado } from "@/modules/comprovantes/ComprovanteRegistrado";
import { CargaPagamentoItem } from "./CargaPagamentoItem";
import { PagamentoCargasPendencia } from "./PagamentoCargasPendencia";
import { nomeParticipante, paraOperacoes, type OperacaoView } from "./operacoes";
import {
  assinarPendencia,
  buscarContrapartes,
  buscarTitulos,
  pendenciaSnapshot,
  registrarPagamentoCargas,
  tipoDoModo,
  type OperacaoRegistrada,
  type SituacaoFiltro,
} from "./pagamento-cargas.service";
import { atualizarAposPagamento, getTituloDetalhe, type FormaPagamento, type ModoRegistro } from "./registro-pagamentos.service";
import { calcularSelecao, cargaMudou, intervaloDoPeriodo, montarCorpo, type CargaSelecionada, type ModoValor, type PeriodoFiltro } from "./selecao-cargas";

const FORMAS: readonly FormaPagamento[] = ["PIX", "DINHEIRO", "TRANSFERENCIA", "CHEQUE", "BOLETO", "CARTAO", "PROMISSORIA", "OUTRO"];
const SITUACOES: readonly (readonly [SituacaoFiltro, string])[] = [
  ["ABERTOS", "Em aberto"], ["PENDENTES", "Sem pagamento"], ["PARCIAIS", "Parcialmente pagas"], ["VENCIDOS", "Vencidas"], ["QUITADOS", "Quitadas"], ["TODOS", "Todas as situações"],
];
const PERIODOS: readonly (readonly [PeriodoFiltro, string])[] = [
  ["TODAS", "Todas as datas"], ["HOJE", "Hoje"], ["7", "Últimos 7 dias"], ["30", "Últimos 30 dias"], ["PERIODO", "Escolher período"],
];
const campo = "h-11 w-full min-w-0 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-base outline-none focus:ring-2 focus:ring-emerald-600 sm:text-sm";
const secundario = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[color:var(--border-strong)] bg-white px-3 text-sm font-semibold disabled:opacity-50";
const primario = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";

export interface PessoaFinanceira {
  id: string;
  nome: string;
}

function useTextoEstavel(texto: string): string {
  const [estavel, setEstavel] = useState(texto);
  useEffect(() => {
    const espera = window.setTimeout(() => setEstavel(texto), 300);
    return () => window.clearTimeout(espera);
  }, [texto]);
  return estavel;
}

/**
 * Pagar fornecedor / Receber de cliente: localizar a pessoa ou a carga, marcar exatamente o que será
 * pago e confirmar uma única operação. Títulos não marcados nunca entram no envio.
 */
export function PagamentoCargasModal({ modo, pessoaInicial, onClose }: { modo: ModoRegistro; pessoaInicial?: PessoaFinanceira; onClose: () => void }) {
  const receber = modo === "RECEBER";
  const textos = receber
    ? { titulo: "Receber de cliente", pessoa: "cliente", registro: "recebimento", operacoes: "Vendas", pago: "Recebido", busca: "Nome, pedido, placa, motorista ou data" }
    : { titulo: "Pagar fornecedor", pessoa: "fornecedor", registro: "pagamento", operacoes: "Compras", pago: "Pago", busca: "Nome, fazenda, folha, placa, motorista ou data" };
  const queryClient = useQueryClient();
  const tituloId = useId();
  const [pessoa, setPessoa] = useState<PessoaFinanceira | null>(pessoaInicial ?? null);
  const [buscaGeral, setBuscaGeral] = useState("");
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<SituacaoFiltro>("ABERTOS");
  const [periodo, setPeriodo] = useState<PeriodoFiltro>("TODAS");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [ordem, setOrdem] = useState<"RECENTES" | "ANTIGAS">("RECENTES");
  const [pagina, setPagina] = useState(1);
  const [selecao, setSelecao] = useState<CargaSelecionada[]>([]);
  const [modoValor, setModoValor] = useState<ModoValor>("QUITAR");
  const [confirmando, setConfirmando] = useState(false);
  const [forma, setForma] = useState<FormaPagamento>("PIX");
  const [pagoEm, setPagoEm] = useState(() => localPaymentDateTime().slice(0, 16));
  const [observacoes, setObservacoes] = useState("");
  const [ocupado, setOcupado] = useState<"" | "CONFERINDO" | "ENVIANDO">("");
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState<OperacaoRegistrada | null>(null);
  const [romaneio, setRomaneio] = useState<OperacaoComRomaneio | null>(null);
  const [saindo, setSaindo] = useState<(() => void) | null>(null);
  const travado = useRef(false);
  const corpoRef = useRef<HTMLDivElement>(null);
  const pendente = useSyncExternalStore(assinarPendencia, pendenciaSnapshot, () => "");

  const buscaGeralEstavel = useTextoEstavel(buscaGeral);
  const buscaEstavel = useTextoEstavel(busca);
  const intervalo = intervaloDoPeriodo(periodo, inicio, fim);
  const periodoInvalido = periodo === "PERIODO" && inicio !== "" && fim !== "" && inicio > fim;

  const pessoas = useQuery({
    queryKey: ["registro-pagamentos", "contrapartes", modo, buscaGeralEstavel],
    queryFn: () => buscarContrapartes(modo, buscaGeralEstavel),
    enabled: !pessoa,
    placeholderData: keepPreviousData,
    retry: 1,
  });
  const cargasGerais = useQuery({
    queryKey: ["registro-pagamentos", "cargas-gerais", modo, buscaGeralEstavel],
    queryFn: () => buscarTitulos(modo, { busca: buscaGeralEstavel, situacao: "TODOS", porPagina: 10 }),
    enabled: !pessoa && buscaGeralEstavel.trim().length >= 2,
    retry: 1,
  });
  const consulta = { contraparteId: pessoa?.id, busca: buscaEstavel, situacao, ...intervalo, ordem, pagina };
  const cargas = useQuery({
    queryKey: ["registro-pagamentos", "cargas", modo, consulta],
    queryFn: () => buscarTitulos(modo, consulta),
    enabled: pessoa !== null && !periodoInvalido,
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: 1,
  });

  const operacoes = useMemo(() => (cargas.data?.titulos ?? []).map((titulo) => paraOperacoes([titulo], modo)[0]), [cargas.data, modo]);
  const encontradas = useMemo(() => (cargasGerais.data?.titulos ?? []).map((titulo) => paraOperacoes([titulo], modo)[0]), [cargasGerais.data, modo]);
  const foraDoFiltro = selecao.filter((item) => !operacoes.some((operacao) => operacao.key === item.operacao.key));
  const calculo = calcularSelecao(selecao, modoValor);
  const resumo = cargas.data?.resumo;
  const limiteData = localPaymentDateTime().slice(0, 16);
  const dataInvalida = pagoEm === "" || pagoEm > limiteData;

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  function protegido(acao: () => void) {
    if (ocupado) return;
    if (selecao.length > 0 && !sucesso) setSaindo(() => acao);
    else acao();
  }
  const dialogRef = useModalFocus(true, () => protegido(onClose));
  const rolarAoTopo = () => corpoRef.current?.scrollTo({ top: 0 });

  function reiniciarFiltros() {
    setBusca("");
    setSituacao("ABERTOS");
    setPeriodo("TODAS");
    setInicio("");
    setFim("");
    setPagina(1);
  }
  function filtrar(acao: () => void) {
    acao();
    setPagina(1);
  }
  function abrirPessoa(nova: PessoaFinanceira, carga?: OperacaoView) {
    reiniciarFiltros();
    setPessoa(nova);
    setSelecao(carga && !carga.bloqueio ? [{ operacao: carga, valorTxt: "" }] : []);
    // Carga localizada que não recebe pagamento: mostra ela mesma, com a situação explicada.
    if (carga?.bloqueio) {
      setSituacao("TODOS");
      setBusca(carga.titulo.compra?.numeroFolha ?? carga.titulo.venda?.numeroPedido ?? carga.placa);
    }
    setAviso("");
    setErro("");
    rolarAoTopo();
  }
  function trocarPessoa() {
    setPessoa(null);
    setSelecao([]);
    setConfirmando(false);
    setSucesso(null);
    setAviso("");
    setErro("");
  }
  function alternar(operacao: OperacaoView) {
    setAviso("");
    setSelecao((atual) =>
      atual.some((item) => item.operacao.key === operacao.key)
        ? atual.filter((item) => item.operacao.key !== operacao.key)
        : [...atual, { operacao, valorTxt: "" }],
    );
  }

  /** Relê cada carga marcada; devolve false quando algo mudou e o operador precisa revisar. */
  async function conferirSelecao(): Promise<boolean> {
    const atuais = await Promise.all(selecao.map(async (item) => ({ item, atual: paraOperacoes([(await getTituloDetalhe(item.operacao.key)).transacao], modo)[0] })));
    const mudaram = atuais.filter(({ item, atual }) => cargaMudou(item.operacao, atual));
    if (!mudaram.length) return true;
    const mantem = (atual: OperacaoView) => !atual.bloqueio && atual.participanteId === pessoa?.id;
    setSelecao(atuais.filter(({ atual }) => mantem(atual)).map(({ item, atual }) => ({ operacao: atual, valorTxt: item.valorTxt })));
    setAviso(
      `Dados atualizados: ${mudaram
        .map(({ atual }) => `${atual.identificador} ${mantem(atual) ? `agora tem saldo de ${reais(atual.titulo.valorRestante)}` : "não aceita mais este registro e saiu da seleção"}`)
        .join("; ")}. Nada foi registrado. Revise e confirme novamente.`,
    );
    void queryClient.invalidateQueries({ queryKey: ["registro-pagamentos"] });
    return false;
  }

  async function exclusivo(etapa: "CONFERINDO" | "ENVIANDO", acao: () => Promise<void>) {
    if (travado.current) return;
    travado.current = true;
    setOcupado(etapa);
    setErro("");
    try {
      await acao();
    } catch (falha: unknown) {
      setErro(operationalMessage(falha));
    } finally {
      travado.current = false;
      setOcupado("");
    }
  }

  const revisar = () =>
    exclusivo("CONFERINDO", async () => {
      if (!calculo.valida || pendente) return;
      setAviso("");
      if (await conferirSelecao()) setConfirmando(true);
      rolarAoTopo();
    });

  const registrar = () =>
    exclusivo("ENVIANDO", async () => {
      if (!pessoa || !calculo.valida || dataInvalida) return;
      try {
        const operacao = await registrarPagamentoCargas(
          montarCorpo(tipoDoModo(modo), pessoa.id, calculo.itens, { forma, pagoEm: new Date(pagoEm), observacoes }),
          { contraparte: pessoa.nome, totalCentavos: calculo.total, quantidade: calculo.itens.length },
        );
        concluir(operacao);
      } catch (falha: unknown) {
        if (isVersionConflict(falha)) {
          setConfirmando(false);
          if (await conferirSelecao()) throw falha;
          rolarAoTopo();
          return;
        }
        rolarAoTopo();
        throw falha;
      }
    });

  function concluir(operacao: OperacaoRegistrada) {
    setSucesso(operacao);
    setSelecao([]);
    setConfirmando(false);
    setObservacoes("");
    setModoValor("QUITAR");
    setAviso("");
    setErro("");
    rolarAoTopo();
    void atualizarAposPagamento(queryClient);
  }

  function abrirRomaneio(operacao: OperacaoView) {
    const { venda, compra, cliente, fornecedor } = operacao.titulo;
    const origem = venda ?? compra;
    if (!origem) return;
    setRomaneio({
      tipo: venda ? "VENDA" : "COMPRA",
      id: origem.id,
      versao: origem.updatedAt,
      numero: venda ? venda.numeroRomaneio : compra?.numeroFolha,
      nome: operacao.participante,
      telefone: venda ? venda.telefone?.trim() || cliente?.telefone : fornecedor?.telefone,
    });
  }

  if (typeof document === "undefined") return null;

  const itemDaCarga = (operacao: OperacaoView) => {
    const marcado = selecao.find((item) => item.operacao.key === operacao.key);
    return (
      <CargaPagamentoItem
        key={operacao.key}
        operacao={operacao}
        receber={receber}
        selecionada={Boolean(marcado)}
        parcial={modoValor === "PARCIAL"}
        valorTxt={marcado?.valorTxt ?? ""}
        calculo={calculo.itens.find((item) => item.operacao.key === operacao.key)}
        onAlternar={() => alternar(operacao)}
        onValor={(valorTxt) => setSelecao((atual) => atual.map((item) => (item.operacao.key === operacao.key ? { ...item, valorTxt } : item)))}
        onRomaneio={() => abrirRomaneio(operacao)}
      />
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={tituloId} tabIndex={-1}
        className="flex h-[100dvh] w-full max-w-3xl flex-col overflow-hidden bg-[color:var(--surface-200)] outline-none sm:h-[92dvh] sm:rounded-2xl sm:shadow-xl">
        <header className="flex shrink-0 items-center gap-2 border-b border-[color:var(--border-soft)] bg-white px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4">
          {(confirmando || (pessoa && !pessoaInicial && !sucesso)) && (
            <button type="button" disabled={ocupado !== ""} aria-label={confirmando ? "Voltar para as cargas" : `Trocar ${textos.pessoa}`}
              onClick={() => (confirmando ? setConfirmando(false) : protegido(trocarPessoa))}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 disabled:opacity-50">
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={tituloId} className="text-base font-semibold leading-tight">{confirmando ? `Confirmar ${textos.registro}` : textos.titulo}</h2>
            {pessoa && <p className="truncate text-sm text-[color:var(--muted)]">{pessoa.nome}</p>}
          </div>
          <button type="button" disabled={ocupado !== ""} onClick={() => protegido(onClose)} aria-label="Fechar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/5 disabled:opacity-50">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div ref={corpoRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4">
          {saindo && (
            <div role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-semibold">Descartar a seleção? Nada foi registrado ainda.</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="min-h-11 rounded-xl bg-amber-900 px-3 font-semibold text-white" onClick={() => { const acao = saindo; setSaindo(null); acao(); }}>Descartar</button>
                <button type="button" className={secundario} onClick={() => setSaindo(null)}>Continuar</button>
              </div>
            </div>
          )}
          <PagamentoCargasPendencia onRegistrada={concluir} />
          {aviso && <p role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">{aviso}</p>}
          {erro && <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</p>}

          {sucesso ? (
            <section aria-label="Resultado" className="space-y-3 rounded-2xl bg-white p-4">
              <div role="status" className="text-center">
                <CheckCircle2 size={40} aria-hidden="true" className="mx-auto text-emerald-700" />
                <p className="mt-1 text-lg font-semibold">{receber ? "Recebimento" : "Pagamento"} registrado</p>
                <p className="text-2xl font-bold tabular-nums">{reais(sucesso.total)}</p>
                <p className="break-words text-sm text-[color:var(--muted)]">
                  {sucesso.contraparte} · {enumLabel(sucesso.formaPagamento)} · {new Date(sucesso.pagoEm).toLocaleDateString("pt-BR")}
                </p>
              </div>
              <ul className="divide-y divide-[color:var(--border-soft)] text-sm">
                {sucesso.itens.map((item) => (
                  <li key={item.pagamentoId} className="flex items-start justify-between gap-3 py-2">
                    <span className="min-w-0 break-words font-semibold">{item.documento}</span>
                    <span className="shrink-0 text-right tabular-nums">
                      <strong>{reais(item.valor)}</strong>
                      <span className="block text-xs text-[color:var(--muted)]">{centavos(item.saldoRestante) === 0 ? "Quitada" : `Resta ${reais(item.saldoRestante)}`}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {sucesso.itens[0] && (
                <ComprovanteRegistrado key={sucesso.id} pagamentoId={sucesso.itens[0].pagamentoId} documento={sucesso.itens.length > 1 ? "OPERACAO" : "PAGAMENTO"} />
              )}
              <p className="text-center text-xs text-[color:var(--muted)]">Identificação: {sucesso.id.slice(0, 8)}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" className={`${secundario} min-h-12`} onClick={() => setSucesso(null)}>Ver cargas de {sucesso.contraparte.split(" ")[0]}</button>
                <button type="button" className={`${secundario} min-h-12`} onClick={onClose}>Concluir</button>
              </div>
            </section>
          ) : !pessoa ? (
            <section aria-label={`Localizar ${textos.pessoa}`} className="space-y-3">
              <label className="relative block">
                <span className="sr-only">{textos.busca}</span>
                <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)]" />
                <input type="search" autoComplete="off" value={buscaGeral} onChange={(e) => setBuscaGeral(e.target.value)} placeholder={textos.busca} className={`${campo} h-12 pl-10`} />
              </label>
              {encontradas.length > 0 && (
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Cargas encontradas</h3>
                  <ul className="space-y-2">
                    {encontradas.map((operacao) => (
                      <li key={operacao.key}>
                        <button type="button" disabled={!operacao.participanteId} onClick={() => abrirPessoa({ id: operacao.participanteId, nome: operacao.participante }, operacao)}
                          className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-white p-3 text-left disabled:opacity-70">
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-sm font-semibold">{operacao.identificador}</span>
                            <span className="block break-words text-xs text-[color:var(--muted)]">
                              {[operacao.participante, operacao.data.split("-").reverse().join("/"), operacao.placa.toUpperCase(), operacao.motorista].filter(Boolean).join(" · ")}
                            </span>
                            {!operacao.participanteId && <span className="block text-xs text-amber-900">Vincule um cliente à venda para receber.</span>}
                          </span>
                          <span className="shrink-0 text-right text-sm font-bold tabular-nums">{operacao.saldo > 0 ? reais(operacao.saldo) : "Sem saldo"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {(cargasGerais.data?.paginacao.total ?? 0) > encontradas.length && (
                    <p className="mt-1 text-xs text-[color:var(--muted)]">Mostrando {encontradas.length} de {cargasGerais.data?.paginacao.total}. Escreva mais para refinar.</p>
                  )}
                </div>
              )}
              <div>
                <h3 className="mb-1 text-sm font-semibold">{receber ? "Clientes" : "Fornecedores"}</h3>
                {pessoas.isPending && <p role="status" className="flex items-center gap-2 p-3 text-sm text-[color:var(--muted)]"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> Buscando…</p>}
                {(pessoas.isError || cargasGerais.isError) && (
                  <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Não foi possível buscar. <button type="button" className="min-h-11 font-semibold underline" onClick={() => { void pessoas.refetch(); if (cargasGerais.isError) void cargasGerais.refetch(); }}>Tentar novamente</button></p>
                )}
                {pessoas.data?.contrapartes.length === 0 && <p className="rounded-xl bg-white p-4 text-center text-sm text-[color:var(--muted)]">Nenhum {textos.pessoa} com este nome.</p>}
                <ul className="space-y-2">
                  {pessoas.data?.contrapartes.map((item) => (
                    <li key={item.id}>
                      <button type="button" onClick={() => abrirPessoa({ id: item.id, nome: item.nome })}
                        className="flex min-h-14 w-full min-w-0 items-center gap-2 rounded-xl border border-[color:var(--border-soft)] bg-white p-3 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-semibold">{item.nome}{item.ativo ? "" : " · Cadastro excluído"}</span>
                          {item.complemento && <span className="block truncate text-xs text-[color:var(--muted)]">{item.complemento}</span>}
                        </span>
                        <span className="shrink-0 text-right text-xs text-[color:var(--muted)]">
                          <strong className="block text-sm tabular-nums text-[color:var(--foreground)]">{reais(item.saldo)}</strong>
                          {item.abertos === 0 ? "sem saldo" : `${item.abertos} em aberto`}
                        </span>
                        <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-[color:var(--muted)]" />
                      </button>
                    </li>
                  ))}
                </ul>
                {pessoas.data && pessoas.data.paginacao.total > pessoas.data.contrapartes.length && (
                  <p className="mt-2 text-xs text-[color:var(--muted)]">Mostrando {pessoas.data.contrapartes.length} de {pessoas.data.paginacao.total}. Escreva o nome para encontrar os demais.</p>
                )}
              </div>
            </section>
          ) : confirmando ? (
            <section aria-label="Resumo" className="space-y-3">
              <div className="rounded-2xl bg-white p-3 sm:p-4">
                <p className="text-sm text-[color:var(--muted)]">Total a {receber ? "receber" : "pagar"}</p>
                <p className="text-2xl font-bold tabular-nums">{reais(calculo.total / 100)}</p>
                <ul className="mt-2 divide-y divide-[color:var(--border-soft)] text-sm">
                  {calculo.itens.map((item) => (
                    <li key={item.operacao.key} className="flex items-start justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block break-words font-semibold">{item.operacao.identificador}</span>
                        <span className="block break-words text-xs text-[color:var(--muted)]">{[item.operacao.data.split("-").reverse().join("/"), item.operacao.placa.toUpperCase()].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <strong>{reais(item.valor / 100)}</strong>
                        <span className="block text-xs text-[color:var(--muted)]">{item.restante === 0 ? "Quita a carga" : `Restará ${reais(item.restante / 100)}`}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid gap-3 rounded-2xl bg-white p-3 min-[400px]:grid-cols-2 sm:p-4">
                <label className="block text-xs font-medium text-[color:var(--muted)]">Forma de pagamento
                  <select value={forma} onChange={(e) => { const nova = FORMAS.find((f) => f === e.target.value); if (nova) setForma(nova); }} className={`${campo} mt-1`}>
                    {FORMAS.map((f) => <option key={f} value={f}>{enumLabel(f)}</option>)}
                  </select>
                </label>
                <label className="block min-w-0 text-xs font-medium text-[color:var(--muted)]">Data do {textos.registro}
                  <input type="datetime-local" value={pagoEm} max={limiteData} onChange={(e) => setPagoEm(e.target.value)} aria-invalid={dataInvalida} className={`${campo} mt-1`} />
                </label>
                {dataInvalida && <p role="alert" className="text-xs text-red-700 min-[400px]:col-span-2">Informe uma data de {textos.registro} até agora.</p>}
                <label className="block text-xs font-medium text-[color:var(--muted)] min-[400px]:col-span-2">Observação (opcional)
                  <textarea value={observacoes} maxLength={1500} rows={2} onChange={(e) => setObservacoes(e.target.value)} className={`${campo} mt-1 h-auto py-2`} />
                </label>
              </div>
              <p className="text-xs text-[color:var(--muted)]">
                Confirmar lança {receber ? "uma entrada" : "uma saída"} no caixa somente nas cargas acima. Não encerra saldo, não cancela a operação e não cria acordo.
              </p>
            </section>
          ) : (
            <section aria-label="Cargas" className="space-y-3">
              {resumo && (
                <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  {([
                    [`${textos.operacoes} (todo o histórico)`, reais(resumo.totalOperacoes), `${resumo.quantidadeOperacoes} ${resumo.quantidadeOperacoes === 1 ? "operação" : "operações"}`],
                    [textos.pago, reais(resumo.totalPago), "todo o histórico"],
                    ["Saldo pendente", reais(resumo.saldoPendente), centavos(resumo.totalVencido) > 0 ? `${reais(resumo.totalVencido)} vencido` : "nada vencido"],
                    ["Em aberto", String(resumo.quantidadeAbertos), `${resumo.quantidadeParciais} com pagamento parcial`],
                  ] as const).map(([rotulo, valor, apoio]) => (
                    <div key={rotulo} className="min-w-0 rounded-xl bg-white p-2">
                      <dt className="text-[color:var(--muted)]">{rotulo}</dt>
                      <dd className="mt-0.5 break-words text-sm font-bold tabular-nums">{valor}</dd>
                      <dd className="text-[11px] text-[color:var(--muted)]">{apoio}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="relative col-span-2 block">
                  <span className="sr-only">Buscar carga</span>
                  <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)]" />
                  <input type="search" autoComplete="off" value={busca} onChange={(e) => filtrar(() => setBusca(e.target.value))} placeholder={receber ? "Pedido, romaneio, placa, motorista" : "Folha, fazenda, placa, motorista"} className={`${campo} pl-9`} />
                </label>
                <select aria-label="Situação" value={situacao} onChange={(e) => { const nova = SITUACOES.find(([v]) => v === e.target.value); if (nova) filtrar(() => setSituacao(nova[0])); }} className={campo}>
                  {SITUACOES.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
                </select>
                <select aria-label="Período" value={periodo} onChange={(e) => { const novo = PERIODOS.find(([v]) => v === e.target.value); if (novo) filtrar(() => setPeriodo(novo[0])); }} className={campo}>
                  {PERIODOS.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
                </select>
                {periodo === "PERIODO" && (<>
                  <label className="min-w-0 text-xs text-[color:var(--muted)]">De<input type="date" value={inicio} onChange={(e) => filtrar(() => setInicio(e.target.value))} className={campo} /></label>
                  <label className="min-w-0 text-xs text-[color:var(--muted)]">Até<input type="date" value={fim} onChange={(e) => filtrar(() => setFim(e.target.value))} className={campo} /></label>
                </>)}
                {periodoInvalido && <p role="alert" className="col-span-2 text-xs text-red-700">A data inicial deve ser anterior à final.</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[color:var(--muted)]">
                <span aria-live="polite">{cargas.isFetching ? "Buscando cargas…" : `${cargas.data?.paginacao.total ?? 0} ${cargas.data?.paginacao.total === 1 ? "carga" : "cargas"}`}</span>
                <button type="button" className="min-h-11 px-1 font-semibold text-[color:var(--brand)]" onClick={() => filtrar(() => setOrdem(ordem === "RECENTES" ? "ANTIGAS" : "RECENTES"))}>
                  {ordem === "RECENTES" ? "Mais recentes primeiro" : "Mais antigas primeiro"}
                </button>
              </div>
              {cargas.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Não foi possível carregar as cargas. <button type="button" className="min-h-11 font-semibold underline" onClick={() => void cargas.refetch()}>Tentar novamente</button></p>}
              {foraDoFiltro.length > 0 && (
                <div>
                  <h3 className="mb-1 text-xs font-semibold text-[color:var(--muted)]">Selecionadas fora deste filtro</h3>
                  <ul className="space-y-2">{foraDoFiltro.map((item) => itemDaCarga(item.operacao))}</ul>
                </div>
              )}
              {cargas.data && operacoes.length === 0 && !cargas.isFetching && (
                <div className="rounded-xl bg-white p-4 text-center text-sm text-[color:var(--muted)]">
                  <p>Nenhuma carga com estes filtros.</p>
                  {(situacao !== "TODOS" || periodo !== "TODAS" || busca) && (
                    <button type="button" className="min-h-11 font-semibold text-[color:var(--brand)] underline" onClick={() => filtrar(() => { setSituacao("TODOS"); setPeriodo("TODAS"); })}>Buscar em todas as situações e datas</button>
                  )}
                </div>
              )}
              <ul className="space-y-2" aria-label="Cargas encontradas">{operacoes.map(itemDaCarga)}</ul>
              {cargas.data && cargas.data.paginacao.paginas > 1 && (
                <nav aria-label="Páginas" className="flex items-center justify-between gap-2 text-sm">
                  <button type="button" className={secundario} disabled={pagina <= 1 || cargas.isFetching} onClick={() => { setPagina(pagina - 1); rolarAoTopo(); }}>Anterior</button>
                  <span className="tabular-nums">{pagina} de {cargas.data.paginacao.paginas}</span>
                  <button type="button" className={secundario} disabled={pagina >= cargas.data.paginacao.paginas || cargas.isFetching} onClick={() => { setPagina(pagina + 1); rolarAoTopo(); }}>Próxima</button>
                </nav>
              )}
            </section>
          )}
        </div>

        {pessoa && !sucesso && (confirmando || selecao.length > 0) && (
          <footer className="shrink-0 space-y-2 border-t border-[color:var(--border-soft)] bg-white px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4">
            {confirmando ? (
              <button type="button" disabled={ocupado !== "" || dataInvalida || pendente !== ""} onClick={() => void registrar()} className={`${primario} w-full`}>
                {ocupado === "ENVIANDO" ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <FileText size={18} aria-hidden="true" />}
                {ocupado === "ENVIANDO" ? "Registrando…" : `Registrar ${textos.registro} de ${reais(calculo.total / 100)}`}
              </button>
            ) : (<>
              <div role="group" aria-label={`Valor do ${textos.registro}`} className="grid grid-cols-2 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
                {([["QUITAR", receber ? "Receber saldo total" : "Quitar saldo total"], ["PARCIAL", "Valor parcial"]] as const).map(([valor, rotulo]) => (
                  <button key={valor} type="button" aria-pressed={modoValor === valor} onClick={() => setModoValor(valor)}
                    className={`min-h-11 rounded-lg px-2 text-sm font-semibold ${modoValor === valor ? "bg-white text-[color:var(--brand)] shadow-sm" : "text-[color:var(--muted)]"}`}>{rotulo}</button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-xs text-[color:var(--muted)]" aria-live="polite">
                  {selecao.length} {selecao.length === 1 ? "carga selecionada" : "cargas selecionadas"}
                  <strong className="block break-words text-lg leading-tight tabular-nums text-[color:var(--foreground)]">{reais(calculo.total / 100)}</strong>
                </p>
                <button type="button" disabled={!calculo.valida || ocupado !== "" || pendente !== ""} onClick={() => void revisar()} className={`${primario} shrink-0`}>
                  {ocupado === "CONFERINDO" && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
                  {ocupado === "CONFERINDO" ? "Conferindo…" : "Continuar"}
                </button>
              </div>
            </>)}
          </footer>
        )}
      </div>
      {romaneio && <RomaneioDaOperacao operacao={romaneio} onClose={() => setRomaneio(null)} />}
    </div>,
    document.body,
  );
}

/** Ações primárias do financeiro: sempre visíveis, sem menus. */
export function AcoesPagamento({ modos = ["PAGAR", "RECEBER"], pessoa, rotulo }: { modos?: readonly ModoRegistro[]; pessoa?: { id: string; nome: string; sobrenome?: string | null }; rotulo?: string }) {
  const [aberto, setAberto] = useState<ModoRegistro | null>(null);
  return (
    <>
      <div className={`grid w-full gap-2 sm:flex sm:w-auto ${modos.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {modos.map((modo) => (
          <button key={modo} type="button" onClick={() => setAberto(modo)}
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ${modo === "PAGAR" ? "bg-[color:var(--brand)] text-white" : "border border-[color:var(--brand)] bg-white text-[color:var(--brand)]"}`}>
            {rotulo ?? (modo === "PAGAR" ? "Pagar fornecedor" : "Receber de cliente")}
          </button>
        ))}
      </div>
      {aberto && <PagamentoCargasModal modo={aberto} pessoaInicial={pessoa && { id: pessoa.id, nome: nomeParticipante(pessoa) }} onClose={() => setAberto(null)} />}
    </>
  );
}
