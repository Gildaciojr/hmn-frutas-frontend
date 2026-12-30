"use client";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Ban, CheckCircle2, PackageCheck, PackageX, PencilLine, Scale, Wallet } from "lucide-react";
import { api } from "@/core/http/api";
import { SecaoCancelamento } from "@/modules/estorno-pagamentos/HistoricoPagamentos";
import { PagamentosDoTitulo } from "@/modules/vendas/components/financeiro/FinanceiroDetalhes";
import { SecaoArquivo } from "@/modules/arquivo-operacao/SecaoArquivo";
import { SecaoFreteTransportador } from "./SecaoFreteTransportador";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { operationalMessage } from "@/shared/utils/operational-message";
import type { ExpectedVersion } from "@/shared/utils/operational-version";
import {
  acknowledgeRejectedCreation,
  acknowledgeResolvedCreation,
  durableCreation,
  intentionSnapshot,
  resolvePendingCreation,
  subscribeIntentions,
  type GestaoIntentionResource,
} from "@/shared/utils/durable-creation";

type Tipo = "compra" | "venda";
type Acao = "cancelar" | "encerrar";
type Fisica = "RETORNAR" | "NAO_RETORNAR";
type SaldoDecisao = "ENCERRAR" | "MANTER";

/** Fotografia de gestão devolvida pelo backend: cada dimensão financeira e física é separada. */
export interface ResumoGestao {
  tipo: "VENDA" | "COMPRA";
  id: string;
  numero: string | null;
  comercial: { status: string; cancelada: boolean; arquivada?: boolean; cancelamentoSemRetorno?: boolean; cancelamentoMantemEstoque?: boolean; motivoCancelamento: string | null };
  financeiro: {
    valorOriginal: string | number;
    valorAtual: string | number;
    recebido: string | number;
    saldoAtivo: string | number;
    baixado: string | number;
    excedente: string | number;
    agrupadoEmAcordo: boolean;
    statusFinanceiro: string | null;
  };
  fisico: { pesoBruto: number; podeRetornar?: boolean; podeDevolver?: boolean; vendasAtivas?: number; perdasEfetivas?: number };
  permissoes: { admin: boolean; cancelar: boolean; corrigir: boolean; encerrarSaldo: boolean };
  versaoEsperada: ExpectedVersion;
}

const MOTIVOS = [
  "Correção de cadastro",
  "Divergência de mercadoria",
  "Renegociação",
  "Inadimplência",
  "Erro de lançamento",
  "Devolução de mercadoria",
  "Outro motivo",
] as const;

const brl = (value: string | number) =>
  Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const kg = (value: number) => `${Number(value).toLocaleString("pt-BR")} kg`;
const cleanVersion = (v: ExpectedVersion): ExpectedVersion => ({
  operacaoUpdatedAt: v.operacaoUpdatedAt,
  operacaoRevisao: v.operacaoRevisao,
  titulos: v.titulos.map((t) => ({ id: t.id, updatedAt: t.updatedAt, revisao: t.revisao })),
});

const botao =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 px-3 text-sm font-semibold text-emerald-900 disabled:opacity-50";
const botaoPrimario =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50";

function Casca({ titulo, onClose, busy, children }: { titulo: string; onClose: () => void; busy: boolean; children: ReactNode }) {
  const ref = useModalFocus(true, () => {
    if (!busy) onClose();
  });
  return createPortal(
    <div className="fixed inset-0 z-[10010] flex items-end justify-center bg-black/40 p-2 sm:items-center sm:p-4" style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        data-gerenciar-operacao
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-xl space-y-3 overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 shadow-xl sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button type="button" className={botao} disabled={busy} onClick={onClose}>
            Fechar
          </button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

function Linha({ rotulo, valor, destaque = false }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="text-slate-600">{rotulo}</dt>
      <dd className={destaque ? "font-semibold text-slate-900" : "font-medium text-slate-800"}>{valor}</dd>
    </div>
  );
}

function Opcao({
  nome,
  valor,
  atual,
  onChange,
  icone,
  titulo,
  detalhe,
  desabilitada = false,
}: {
  nome: string;
  valor: string;
  atual: string;
  onChange: (v: string) => void;
  icone: ReactNode;
  titulo: string;
  detalhe: string;
  desabilitada?: boolean;
}) {
  const marcado = atual === valor;
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${marcado ? "border-emerald-600 bg-emerald-50" : "border-slate-200"} ${desabilitada ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <input
        type="radio"
        name={nome}
        value={valor}
        checked={marcado}
        disabled={desabilitada}
        onChange={() => onChange(valor)}
        className="mt-1"
      />
      <span className="mt-0.5 text-emerald-800" aria-hidden="true">{icone}</span>
      <span className="min-w-0">
        <span className="block font-semibold">{titulo}</span>
        <span className="block break-words text-xs text-slate-600">{detalhe}</span>
      </span>
    </label>
  );
}

export function GerenciarOperacao({
  tipo,
  id,
  referencia,
  resumoInicial,
  onClose,
  onCorrigir,
}: {
  tipo: Tipo;
  id: string;
  referencia: string;
  resumoInicial: ResumoGestao;
  onClose: () => void;
  onCorrigir?: () => void;
}) {
  const queryClient = useQueryClient();
  const venda = tipo === "venda";
  const rota = venda ? "vendas" : "compras";
  const [resumo, setResumo] = useState(resumoInicial);
  const [acao, setAcao] = useState<Acao | "">("");
  const [fisica, setFisica] = useState<Fisica | "">("");
  const [saldo, setSaldo] = useState<SaldoDecisao | "">("");
  const [chip, setChip] = useState("");
  const [nota, setNota] = useState("");
  const [etapa, setEtapa] = useState<"escolha" | "resumo" | "ok">("escolha");
  const [confirmado, setConfirmado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const { financeiro: fin, fisico, comercial, permissoes } = resumo;
  const saldoAtivo = Number(fin.saldoAtivo);
  const recebido = Number(fin.recebido);
  const cancelada = comercial.cancelada;
  const verbo = venda ? "recebido" : "pago";
  const aberto = venda ? "a receber" : "a pagar";
  const parte = venda ? "cliente" : "fornecedor";
  const emAcordo = fin.agrupadoEmAcordo;
  const podeFisico = venda ? fisico.podeRetornar === true : fisico.podeDevolver === true;
  const decideSaldo = saldoAtivo > 0;
  const saldoEfetivo: SaldoDecisao | "" = !decideSaldo ? "MANTER" : emAcordo ? "MANTER" : saldo;
  const motivo = chip ? (nota.trim() ? `${chip} — ${nota.trim()}` : chip) : nota.trim();
  const motivoValido = acao === "encerrar" ? motivo.length > 0 : motivo.length > 0 && (chip !== "Outro motivo" || nota.trim().length > 0);

  const resource: GestaoIntentionResource =
    acao === "encerrar" ? `/gestao/${rota}/${id}/encerrar-saldo` : `/${rota}/${id}/cancelar`;
  const state = useSyncExternalStore(subscribeIntentions, () => intentionSnapshot(resource), () => "");
  const incerto = state === "PENDENTE" || state === "ENVIANDO";

  const escolhaCompleta =
    acao === "encerrar" ||
    (acao === "cancelar" && fisica !== "" && (!decideSaldo || emAcordo || saldo !== ""));

  async function recarregar(): Promise<ResumoGestao> {
    const resposta = await api.get<{ data: ResumoGestao }>(`/gestao/${rota}/${id}/resumo`);
    return { ...resposta.data.data, versaoEsperada: cleanVersion(resposta.data.data.versaoEsperada) };
  }

  async function continuar() {
    setErro("");
    setAviso("");
    setBusy(true);
    try {
      const atual = await recarregar();
      const mudou = JSON.stringify(atual.financeiro) !== JSON.stringify(resumo.financeiro) || atual.comercial.status !== resumo.comercial.status;
      setResumo(atual);
      if (mudou)
        setAviso("Os valores desta operação mudaram desde que a janela foi aberta (por exemplo, um novo pagamento). Revise o resumo atualizado antes de confirmar.");
      setConfirmado(false);
      setEtapa("resumo");
    } catch (cause: unknown) {
      setErro(operationalMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function enviar(recuperar = false) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setErro("");
    try {
      if (recuperar) await resolvePendingCreation(resource);
      else {
        const base = { versaoEsperada: resumo.versaoEsperada, motivo, confirmacao: true };
        await durableCreation(
          resource,
          acao === "encerrar"
            ? base
            : { ...base, retornoEstoque: fisica, saldoFinanceiro: saldoEfetivo === "" ? undefined : saldoEfetivo },
        );
      }
      acknowledgeResolvedCreation(resource);
      await queryClient.invalidateQueries();
      setEtapa("ok");
    } catch (cause: unknown) {
      if (intentionSnapshot(resource) === "REJEITADA") acknowledgeRejectedCreation(resource);
      setErro(operationalMessage(cause));
      await queryClient.invalidateQueries();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const titulo = `Gerenciar ${tipo}`;
  const identificacao = `${venda ? "Venda" : "Compra"} ${referencia}`;

  const painelFinanceiro = (
    <dl className="space-y-1 rounded-xl bg-slate-50 p-3" aria-label="Situação financeira">
      <Linha rotulo="Valor original" valor={brl(fin.valorOriginal)} />
      <Linha rotulo="Valor atual" valor={brl(fin.valorAtual)} destaque />
      <Linha rotulo={venda ? "Já recebido" : "Já pago"} valor={brl(fin.recebido)} />
      <Linha rotulo={`Saldo em aberto (${aberto})`} valor={brl(fin.saldoAtivo)} destaque />
      {Number(fin.baixado) > 0 && <Linha rotulo="Saldo baixado sem caixa" valor={brl(fin.baixado)} />}
      {Number(fin.excedente) > 0 && <Linha rotulo={`Excedente (${verbo} acima do valor)`} valor={brl(fin.excedente)} />}
      <Linha rotulo="Situação comercial" valor={cancelada ? "Cancelada" : "Realizada"} />
    </dl>
  );

  if (etapa === "ok")
    return (
      <Casca titulo={titulo} onClose={onClose} busy={false}>
        <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
          <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            {acao === "encerrar"
              ? `Saldo de ${brl(saldoAtivo)} encerrado sem movimentar o caixa.`
              : `${venda ? "Venda" : "Compra"} cancelada. O registro e o histórico foram preservados.`}{" "}
            As consultas foram atualizadas.
          </span>
        </p>
        <button type="button" className={botaoPrimario} onClick={onClose}>
          Concluir
        </button>
      </Casca>
    );

  if (etapa === "resumo") {
    const efeitoEstoque =
      acao === "encerrar"
        ? "Sem alteração no estoque."
        : venda
          ? fisica === "RETORNAR"
            ? `${kg(fisico.pesoBruto)} voltam ao estoque (global e da carga de origem).`
            : "Sem alteração no estoque: a mercadoria permanece como saída realizada."
          : fisica === "RETORNAR"
            ? `${kg(fisico.pesoBruto)} saem do estoque (devolvidos ao fornecedor).`
            : "A mercadoria permanece no estoque; vendas e perdas vinculadas são preservadas.";
    const efeitoSaldo =
      acao === "encerrar" || saldoEfetivo === "ENCERRAR"
        ? `Saldo de ${brl(saldoAtivo)} baixado, sem movimentar o caixa e sem contar como ${venda ? "recebimento" : "pagamento"}. ${aberto[0].toUpperCase() + aberto.slice(1)} passa a ser R$ 0,00.`
        : decideSaldo
          ? `Saldo de ${brl(saldoAtivo)} continua ${aberto}, identificado como operação cancelada.`
          : "Não há saldo em aberto.";
    return (
      <Casca titulo={titulo} onClose={onClose} busy={busy}>
        <p className="break-words font-semibold">{identificacao}</p>
        {aviso && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{aviso}</span>
          </p>
        )}
        <h3 className="text-sm font-semibold">Confira antes de continuar</h3>
        {painelFinanceiro}
        <ul className="space-y-2 text-sm" aria-label="Resultado da ação">
          {acao === "cancelar" && <li>{venda ? "A venda" : "A compra"} será cancelada e continuará no histórico, com numeração e valores originais preservados.</li>}
          <li>{efeitoEstoque}</li>
          <li>{efeitoSaldo}</li>
          {recebido > 0 && <li>{brl(recebido)} já {venda ? "recebidos" : "pagos"} permanecem registrados. Nenhum estorno, reembolso ou devolução é gerado; para desfazer um lançamento errado, use Cancelar {venda ? "recebimento" : "pagamento"} no histórico.</li>}
          <li className="break-words text-slate-600">Motivo: {motivo}</li>
        </ul>
        {erro && (
          <p role="alert" className="break-words rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {erro}
          </p>
        )}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={confirmado} disabled={busy || incerto} onChange={(e) => setConfirmado(e.target.checked)} />
          Confirmo estes efeitos
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botao} disabled={busy} onClick={() => { setEtapa("escolha"); setErro(""); setAviso(""); }}>
            <ArrowLeft size={16} aria-hidden="true" />
            Voltar
          </button>
          {incerto ? (
            <button type="button" className={botao} disabled={busy} onClick={() => void enviar(true)}>
              Consultar resultado
            </button>
          ) : (
            <button type="button" className={botaoPrimario} disabled={busy || !confirmado} onClick={() => void enviar()}>
              {acao === "encerrar" ? "Encerrar saldo" : venda ? "Cancelar venda" : "Cancelar compra"}
            </button>
          )}
        </div>
      </Casca>
    );
  }

  return (
    <Casca titulo={titulo} onClose={onClose} busy={busy}>
      <p className="break-words font-semibold">{identificacao}</p>
      {cancelada && (
        <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">
          Operação cancelada{comercial.motivoCancelamento ? `: ${comercial.motivoCancelamento}` : ""}. O histórico, os valores originais e os pagamentos continuam preservados.
        </p>
      )}
      {painelFinanceiro}
      {venda && <SecaoFreteTransportador vendaId={id} admin={permissoes.admin} aoAlterar={() => void recarregar().then(setResumo, () => undefined)} />}
      {permissoes.admin && (
        <SecaoCancelamento
          rotulo={venda ? "Recebimentos desta venda: comprovantes e cancelamento" : "Pagamentos desta compra: comprovantes e cancelamento"}
          tipo={venda ? "ENTRADA" : "SAIDA"}
          {...(venda ? { vendaId: id } : { compraId: id })}
          semFiltros
          aoFechar={() => void recarregar().then(setResumo, () => undefined)}
        />
      )}
      {!permissoes.admin && resumo.versaoEsperada.titulos.length > 0 && (
        <section aria-label={venda ? "Recebimentos registrados" : "Pagamentos registrados"} className="space-y-1 rounded-xl border border-[color:var(--border-soft)] p-3">
          <h3 className="text-sm font-semibold">{venda ? "Recebimentos registrados" : "Pagamentos registrados"}</h3>
          {resumo.versaoEsperada.titulos.map((item) => <PagamentosDoTitulo key={item.id} transacaoId={item.id} />)}
        </section>
      )}
      {cancelada && permissoes.admin && (
        <SecaoArquivo
          venda={venda}
          id={id}
          arquivada={comercial.arquivada === true}
          onAlterada={() => void recarregar().then(setResumo, () => undefined)}
        />
      )}
      <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
        <strong>Cancelar {venda ? "recebimento" : "pagamento"}</strong> desfaz um lançamento de dinheiro registrado errado. <strong>Cancelar {tipo}</strong> encerra a operação comercial e mantém {venda ? "os recebimentos" : "os pagamentos"}. <strong>Encerrar saldo</strong> dispensa o que falta, sem criar {venda ? "recebimento" : "pagamento"}. <strong>Arquivar</strong> só esconde {venda ? "uma venda" : "uma compra"} já cancelada da lista principal.
      </p>
      <fieldset className="space-y-2" disabled={busy}>
        <legend className="mb-1 text-sm font-semibold">O que você quer fazer?</legend>
        {onCorrigir && permissoes.corrigir && !cancelada && (
          <button type="button" className={`${botao} w-full justify-start`} onClick={() => { onClose(); onCorrigir(); }}>
            <PencilLine size={16} aria-hidden="true" />
            Corrigir dados e valores
          </button>
        )}
        {permissoes.cancelar && !cancelada && (
          <Opcao nome="acao" valor="cancelar" atual={acao} onChange={(v) => setAcao(v as Acao)} icone={<Ban size={16} />} titulo={`Cancelar ${tipo}`} detalhe={`Retira ${venda ? "a venda" : "a compra"} da operação ativa e mantém tudo no histórico.`} />
        )}
        {permissoes.encerrarSaldo && (
          <Opcao nome="acao" valor="encerrar" atual={acao} onChange={(v) => setAcao(v as Acao)} icone={<Scale size={16} />} titulo="Encerrar saldo pendente" detalhe={`Baixa os ${brl(saldoAtivo)} em aberto sem ${venda ? "receber" : "pagar"} e sem cancelar ${venda ? "a venda" : "a compra"}.`} />
        )}
        {!permissoes.cancelar && !permissoes.encerrarSaldo && !(onCorrigir && permissoes.corrigir && !cancelada) && (
          <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">
            {cancelada && saldoAtivo <= 0
              ? "Esta operação já está cancelada e não tem saldo em aberto."
              : emAcordo
                ? "O saldo desta operação pertence a um acordo financeiro; use o acordo para ajustá-lo."
                : "Seu perfil não tem ações disponíveis para esta operação."}
          </p>
        )}
      </fieldset>

      {acao === "cancelar" && (
        <>
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="mb-1 text-sm font-semibold">{venda ? "E a mercadoria?" : "E a mercadoria da compra?"}</legend>
            {venda ? (
              <>
                <Opcao nome="fisica" valor="RETORNAR" atual={fisica} onChange={(v) => setFisica(v as Fisica)} icone={<PackageCheck size={16} />} titulo="Devolver ao estoque" detalhe={`Os ${kg(fisico.pesoBruto)} voltam para a carga de origem e para o estoque.`} />
                <Opcao nome="fisica" valor="NAO_RETORNAR" atual={fisica} onChange={(v) => setFisica(v as Fisica)} icone={<PackageX size={16} />} titulo="Cancelar sem devolver" detalhe="A mercadoria já saiu e não volta: o estoque não aumenta." />
              </>
            ) : (
              <>
                <Opcao nome="fisica" valor="RETORNAR" atual={fisica} onChange={(v) => setFisica(v as Fisica)} icone={<PackageCheck size={16} />} titulo="Devolver ao fornecedor" detalhe={podeFisico ? `Retira ${kg(fisico.pesoBruto)} do estoque.` : "Indisponível: parte da mercadoria já foi vendida ou perdida. Use a opção de manter a mercadoria."} desabilitada={!podeFisico} />
                <Opcao nome="fisica" valor="NAO_RETORNAR" atual={fisica} onChange={(v) => setFisica(v as Fisica)} icone={<PackageX size={16} />} titulo="Manter a mercadoria no estoque" detalhe="A compra é cancelada, mas a mercadoria continua disponível; vendas e perdas ligadas são preservadas." />
              </>
            )}
          </fieldset>
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="mb-1 text-sm font-semibold">E o saldo financeiro?</legend>
            {!decideSaldo ? (
              <p className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <Wallet size={16} aria-hidden="true" />
                Não há saldo em aberto. {brl(recebido)} {venda ? "recebidos" : "pagos"} permanecem no caixa.
              </p>
            ) : emAcordo ? (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                O saldo pertence a um acordo financeiro e permanece no acordo. {brl(recebido)} {venda ? "recebidos" : "pagos"} permanecem no caixa.
              </p>
            ) : (
              <>
                <Opcao nome="saldo" valor="ENCERRAR" atual={saldo} onChange={(v) => setSaldo(v as SaldoDecisao)} icone={<Scale size={16} />} titulo="Encerrar saldo pendente" detalhe={`Baixa ${brl(saldoAtivo)} sem movimentar o caixa. O ${verbo} (${brl(recebido)}) permanece.`} />
                <Opcao nome="saldo" valor="MANTER" atual={saldo} onChange={(v) => setSaldo(v as SaldoDecisao)} icone={<Wallet size={16} />} titulo="Manter saldo em aberto" detalhe={`${brl(saldoAtivo)} continuam ${aberto}, mesmo com a operação cancelada.`} />
              </>
            )}
          </fieldset>
        </>
      )}

      {acao && (
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="mb-1 text-sm font-semibold">Motivo</legend>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Motivos rápidos">
            {MOTIVOS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={chip === m}
                onClick={() => setChip(chip === m ? "" : m)}
                className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${chip === m ? "border-emerald-700 bg-emerald-700 text-white" : "border-emerald-200 text-emerald-900"}`}
              >
                {m}
              </button>
            ))}
          </div>
          <label className="block text-sm font-medium">
            Observação {chip === "Outro motivo" ? "(obrigatória)" : "(opcional)"}
            <textarea value={nota} maxLength={1900} onChange={(e) => setNota(e.target.value)} className="mt-1 min-h-20 w-full rounded-xl border p-3" />
          </label>
        </fieldset>
      )}

      {erro && (
        <p role="alert" className="break-words rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      <button type="button" className={botaoPrimario} disabled={busy || !acao || !escolhaCompleta || !motivoValido} onClick={() => void continuar()}>
        {busy ? "Consultando…" : "Continuar"}
      </button>
    </Casca>
  );
}
