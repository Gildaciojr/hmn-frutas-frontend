"use client";
import ui from "@/ui/operational/operational.module.css";

import { OperacaoGestao } from "@/modules/gestao/GestaoRegistro";

import { enumLabel, statusDoTitulo } from "@/shared/utils/enum-label";
import { formatOperationalDate } from "@/shared/utils/report-period";
import { api } from "@/core/http/api";
import { AlertTriangle, CreditCard, TrendingUp, Wallet } from "lucide-react";

import { useFornecedorHistorico } from "../hooks/useFornecedores";
import { CompraEditModal } from "@/modules/compras/components/CompraEditModal";
import { useDocumentActions } from "@/shared/hooks/useDocumentActions";
import { Fragment, useState } from "react";

////////////////////////////////////////////////////////////
// TYPES
////////////////////////////////////////////////////////////

interface Props {
  fornecedorId: string;
}

////////////////////////////////////////////////////////////
// HELPERS
////////////////////////////////////////////////////////////

function formatCurrency(value: string | number | null | undefined) {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDate(value?: string | null) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleDateString("pt-BR");
}

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FornecedorHistorico({ fornecedorId }: Props) {
  ////////////////////////////////////////////////////////////
  // QUERY
  ////////////////////////////////////////////////////////////

  const { data, isLoading, error } = useFornecedorHistorico(fornecedorId);

  const { share, view } = useDocumentActions();

  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);

  const [compraSelecionadaId, setCompraSelecionadaId] = useState<string | null>(
    null,
  );

  const [editarCompraOpen, setEditarCompraOpen] = useState(false);

  ////////////////////////////////////////////////////////////
  // LOADING
  ////////////////////////////////////////////////////////////

  if (isLoading) {
    return (
      <div
        className="
          py-16

          text-center

          text-sm

          text-[color:var(--muted)]
        "
      >
        Carregando histórico...
      </div>
    );
  }

  ////////////////////////////////////////////////////////////
  // ERROR
  ////////////////////////////////////////////////////////////

  if (error || !data) {
    return (
      <div
        className="
          py-16

          text-center

          text-sm

          text-red-500
        "
      >
        Erro ao carregar histórico
      </div>
    );
  }

  ////////////////////////////////////////////////////////////
  // DATA
  ////////////////////////////////////////////////////////////

  const resumo = data.resumo;

  const historico = data.historicoOperacional;

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  return (
    <div className={`${ui.history} space-y-5`}>
      {/* RESUMO */}

      <div
        className="

          max-w-[1400px]
          mx-auto

          px-1

          grid

          grid-cols-1
          sm:grid-cols-2

          xl:grid-cols-3

          gap-3
        "
      >
        <ResumoCard
          icon={<TrendingUp size={18} />}
          title="Total Comprado"
          value={formatCurrency(resumo.totalComprado)}
        />

        <ResumoCard
          icon={<Wallet size={18} />}
          title="Total Pago"
          value={formatCurrency(resumo.totalPago)}
          variant="success"
        />

        <ResumoCard
          icon={<CreditCard size={18} />}
          title="A pagar"
          value={formatCurrency(resumo.totalAPagar)}
          variant="danger"
        />
      </div>

      <p className="text-sm text-red-600">Vencido: {formatCurrency(resumo.totalVencido)}</p>
      <p className="text-sm text-[color:var(--muted)]">Compras: {resumo.quantidadeCompras} · Kg líquido comprado: {resumo.kgComprado.toLocaleString("pt-BR")} kg</p>
      <p className="text-sm text-[color:var(--muted)]">Última compra: {resumo.ultimaCompra ? formatOperationalDate(resumo.ultimaCompra.dataCompra) : "—"} · Último pagamento (SP): {resumo.ultimoPagamento?.pagoEm ? new Date(resumo.ultimoPagamento.pagoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—"}</p>
      {pdfError && <p role="alert" className="text-sm text-red-600">{pdfError}</p>}
      <section className="space-y-3 min-w-0" aria-label="Títulos SAIDA e pagamentos consolidados">
        <h3 className="text-lg font-semibold">Títulos financeiros e pagamentos</h3>
        {!data.financeiro.titulos.length && <p className="text-sm text-[color:var(--muted)]">Nenhum título financeiro de saída registrado.</p>}
        {data.financeiro.titulos.map(title => <article key={title.id} className="min-w-0 rounded-xl border p-3 text-sm break-words [overflow-wrap:anywhere]">
          <p className="font-semibold">{title.descricao || title.id} · {enumLabel(statusDoTitulo(title))}</p>
          <p>Nominal: {formatCurrency(title.valor)} · Pago: {formatCurrency(title.valorPago)} · Restante: {formatCurrency(title.valorRestante)}</p>
          <p>Vencimento: {title.vencimento ? formatOperationalDate(title.vencimento) : "—"}</p>
          {title.pagamentos.length ? title.pagamentos.map(event => <p key={event.id} className="mt-2 border-t pt-2">{event.pagoEm ? new Date(event.pagoEm).toLocaleString("pt-BR", {timeZone: "America/Sao_Paulo"}) : "—"} · {event.formaPagamento} · {formatCurrency(event.valor)}</p>) : <p className="mt-2 text-[color:var(--muted)]">Sem pagamentos registrados.</p>}
        </article>)}
      </section>
      {/* EXTRATO OPERACIONAL */}

      <section className="space-y-4">
        <div
          className="
            flex

            flex-col
            sm:flex-row

            sm:items-center

            justify-between

            gap-3
          "
        >
          <h3
            className="
              text-[22px]
              sm:text-[20px]

              font-semibold
              tracking-[-0.03em]
            "
          >
            Extrato Operacional
          </h3>

          <div
            className="
    flex

    flex-col
    sm:flex-row

    items-stretch
    sm:items-center

    gap-2
  "
          >
            <button
              type="button"
              disabled={pdfLoading}
              onClick={async () => {
                setPdfLoading(true); setPdfError(null);
                try {
                  const response = await api.get<Blob>(
                    `/fornecedores/${fornecedorId}/relatorio-pdf`,
                    {
                      responseType: "blob",
                    },
                  );

                  const file = response.data;

                  setPdfBlob(file);

                  await view({
                    blob: file,
                    filename: "relatorio-fornecedor.pdf",
                    newTab: true,
                  });
                } catch (error) {
                  console.error("Erro ao gerar PDF:", error);
                  setPdfError("Não foi possível gerar o PDF. Tente novamente.");
                } finally {
                  setPdfLoading(false);
                }
              }}
              className="
      inline-flex

      items-center
      justify-center

      gap-2

      rounded-xl

      border
      border-[color:var(--border-soft)]

      bg-white

      h-[46px]

      px-5

      text-sm
      font-medium

      shadow-sm

      transition-all
      duration-200

      sm:hover:border-[color:var(--brand)]

      sm:hover:text-[color:var(--brand)]

      sm:hover:shadow-md

      w-full
      sm:w-auto
    "
            >
              {pdfLoading ? "Gerando PDF..." : "📄 Gerar PDF"}
            </button>

            {pdfBlob && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await share({
                      blob: pdfBlob,
                      filename: "relatorio-fornecedor.pdf",
                      text: "Relatório gerado pelo sistema HMN Frutas",
                      title: "Relatório de Fornecedor",
                    });
                  } catch (error) {
                    console.error("Erro ao exportar PDF:", error);
                  }
                }}
                className="
        inline-flex

        items-center
        justify-center

        gap-2

        rounded-xl

        border
        border-emerald-200

        bg-emerald-50

        h-[46px]

        px-5

        text-sm
        font-medium

        text-emerald-700

        shadow-sm

        transition-all
        duration-200

        sm:hover:bg-emerald-100

        sm:hover:border-emerald-300

        sm:hover:shadow-md

        w-full
        sm:w-auto
      "
              >
                📤 Exportar
              </button>
            )}
          </div>
        </div>

        {historico.length === 0 && (
          <EmptyState text="Nenhuma operação encontrada." />
        )}

        {historico.length > 0 && (
          <div className="space-y-3 lg:hidden">
            {historico.map((item) => (
              <article
                key={item.compraId}
                className="rounded-[18px] border border-[color:var(--border-soft)] bg-white p-3 space-y-4"
              >
                <details className={ui.transactionDetails}><summary><span><strong>Folha {item.numeroFolha ?? "—"}</strong><small>{formatOperationalDate(item.dataCompra)} · {item.kgLiquido.toLocaleString("pt-BR")} kg líquidos</small></span><span><strong>{formatCurrency(item.valorTotal)}</strong><small>Restante {formatCurrency(item.valorRestante)}</small></span></summary>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--border-soft)] pb-3">
                  <div>
                    <div className="text-sm font-semibold">
                      {formatOperationalDate(item.dataCompra)}
                    </div>
                    <div className="mt-1 text-xs text-[color:var(--muted)]">
                      Folha: {item.numeroFolha ?? "-"}
                    </div>
                  </div>
                  <div className="text-right text-xs text-[color:var(--muted)]">
                    <div>Fazenda: {item.fazenda ?? "-"}</div>
                    <div className="mt-1">Placa: {item.placa ?? "-"}</div>
                  </div>
                </div>

                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--muted-soft)]">
                    Transporte e carga
                  </h4>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    <div><span className="text-[color:var(--muted)]">Modelo</span><div className="font-medium">{item.modeloCaminhao ?? "-"}</div></div>
                    <div><span className="text-[color:var(--muted)]">Peso Bruto</span><div className="font-medium">{item.kgBruto.toFixed(0)} kg</div></div>
                    <div><span className="text-[color:var(--muted)]">Frutas</span><div className="font-medium">{item.quantidadeFrutas}</div></div>
                    <div><span className="text-[color:var(--muted)]">Média</span><div className="font-medium">{item.mediaFruta.toFixed(2)}</div></div>
                    <div><span className="text-[color:var(--muted)]">Desconto</span><div className="font-medium">{item.descontoKgCalculado.toFixed(0)} kg</div></div>
                    <div><span className="text-[color:var(--muted)]">Peso Líquido</span><div className="font-medium">{item.kgLiquido.toFixed(0)} kg</div></div>
                  </div>
                </div>

                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--muted-soft)]">
                    Financeiro
                  </h4>
                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    <div><span className="text-[color:var(--muted)]">Preço Kg</span><div className="font-medium">{formatCurrency(item.precoKg)}</div></div>
                    <div><span className="text-[color:var(--muted)]">Total Bruto</span><div className="font-medium">{formatCurrency(item.totalBruto)}</div></div>
                    <div><span className="text-[color:var(--muted)]">Despesas</span><div className="font-medium">{formatCurrency(item.despesas)}</div></div>
                    <div><span className="text-[color:var(--muted)]">Valor Final</span><div className="font-semibold text-[color:var(--brand)]">{formatCurrency(item.valorTotal)}</div></div>
                    <div><span className="text-[color:var(--muted)]">Pago</span><div className="font-medium text-emerald-600">{formatCurrency(item.valorPago)}</div></div>
                    <div><span className="text-[color:var(--muted)]">Restante</span><div className="font-semibold text-red-600">{formatCurrency(item.valorRestante)}</div></div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border-soft)] pt-3">
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-1 text-[11px] font-medium ${
                        item.statusCompra === "FECHADA"
                          ? "bg-emerald-100 text-emerald-700"
                          : item.statusCompra === "ABERTA"
                            ? "bg-blue-100 text-blue-700"
                            : item.statusCompra === "CANCELADA"
                              ? "bg-red-100 text-red-700"
                              : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {item.statusCompra ?? "-"}
                    </span>
                    <span
                      className={`inline-flex rounded-full px-2 py-1 text-[11px] font-medium ${
                        item.statusFinanceiro === "PAGO"
                          ? "bg-emerald-100 text-emerald-700"
                          : item.statusFinanceiro === "PARCIAL"
                            ? "bg-amber-100 text-amber-700"
                            : item.statusFinanceiro === "VENCIDO"
                              ? "bg-red-100 text-red-700"
                              : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {enumLabel(statusDoTitulo(item))}
                    </span>
                  </div>

                  <OperacaoGestao tipo="compra" id={item.compraId} referencia={item.numeroFolha??item.compraId} cancelada={item.statusCompra==='CANCELADA'}/>
                  {Number(item.valorPago ?? 0) === 0 &&
                  item.pagamentos.length === 0 &&
                  item.statusCompra === "FECHADA" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCompraSelecionadaId(item.compraId);
                        setEditarCompraOpen(true);
                      }}
                      className="inline-flex h-11 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 sm:hover:bg-blue-100"
                    >
                      Editar
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Bloqueado</span>
                  )}
                </div>

                {item.pagamentos.length > 0 && (
                  <div className="space-y-2 border-t border-[color:var(--border-soft)] pt-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[color:var(--brand)]">
                      Pagamentos
                    </div>
                    {item.pagamentos.map((pagamento) => (
                      <div
                        key={pagamento.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--border-soft)] bg-slate-50/40 px-3 py-2"
                      >
                        <div>
                          <div className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">
                            {enumLabel(pagamento.formaPagamento)}
                          </div>
                          <div className="mt-1 text-xs text-[color:var(--muted)]">
                            {formatDate(pagamento.pagoEm)}
                          </div>
                        </div>
                        <div className="font-semibold text-emerald-600">
                          {formatCurrency(pagamento.valor)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                </details>
              </article>
            ))}
          </div>
        )}

        {historico.length > 0 && (
          <div
            className="
        hidden
        lg:block

        overflow-x-auto

        rounded-[24px]

        border
        border-[color:var(--border-soft)]

        bg-white
      "
          >
            <table className="min-w-[1900px] text-sm">
              <thead
                className="
            bg-slate-50

            border-b
            border-[color:var(--border-soft)]
          "
              >
                <tr className="text-left">
                  <th className="px-4 py-3">Data</th>

                  <th className="px-4 py-3">Folha</th>

                  <th className="px-4 py-3">Fazenda</th>

                  <th className="px-4 py-3">Modelo</th>

                  <th className="px-4 py-3">Placa</th>

                  <th className="px-4 py-3">Peso Bruto</th>

                  <th className="px-4 py-3">Frutas</th>

                  <th className="px-4 py-3">Média</th>

                  <th className="px-4 py-3">Desc.</th>

                  <th className="px-4 py-3">Peso Líquido</th>

                  <th className="px-4 py-3">Preço Kg</th>

                  <th className="px-4 py-3">Total Bruto</th>

                  <th className="px-4 py-3">Despesas</th>

                  <th className="px-4 py-3">Valor Final</th>

                  <th className="px-4 py-3">Pago</th>

                  <th className="px-4 py-3">Restante</th>

                  <th className="px-4 py-3">Status Compra</th>

                  <th className="px-4 py-3">Status Financeiro</th>

                  <th className="px-4 py-3 text-center">Ações</th>
                </tr>
              </thead>

              <tbody>
                {historico.map((item) => (
                  <Fragment key={item.compraId}>
                    <tr
                      className="
                  border-b
                  border-[color:var(--border-soft)]

                  hover:bg-slate-50/70
                "
                    >
                      <td className="px-4 py-4">
                        {formatOperationalDate(item.dataCompra)}
                      </td>

                      <td className="px-4 py-4">{item.numeroFolha ?? "-"}</td>

                      <td className="px-4 py-4">{item.fazenda ?? "-"}</td>

                      <td className="px-4 py-4">
                        {item.modeloCaminhao ?? "-"}
                      </td>

                      <td className="px-4 py-4">{item.placa ?? "-"}</td>

                      <td className="px-4 py-4">
                        {item.kgBruto.toFixed(0)} kg
                      </td>

                      <td className="px-4 py-4">{item.quantidadeFrutas}</td>

                      <td className="px-4 py-4">
                        {item.mediaFruta.toFixed(2)}
                      </td>

                      <td className="px-4 py-4">
                        {item.descontoKgCalculado.toFixed(0)} kg
                      </td>

                      <td className="px-4 py-4">
                        {item.kgLiquido.toFixed(0)} kg
                      </td>

                      <td className="px-4 py-4">
                        {formatCurrency(item.precoKg)}
                      </td>

                      <td className="px-4 py-4">
                        {formatCurrency(item.totalBruto)}
                      </td>

                      <td className="px-4 py-4">
                        {formatCurrency(item.despesas)}
                      </td>

                      <td
                        className="
                    px-4 py-4

                    font-semibold

                    text-[color:var(--brand)]
                  "
                      >
                        {formatCurrency(item.valorTotal)}
                      </td>

                      <td className="px-4 py-4 text-emerald-600">
                        {formatCurrency(item.valorPago)}
                      </td>

                      <td className="px-4 py-4 font-semibold text-red-600">
                        {formatCurrency(item.valorRestante)}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`
      inline-flex

      rounded-full

      px-2
      py-1

      text-[11px]
      font-medium

      ${
        item.statusCompra === "FECHADA"
          ? "bg-emerald-100 text-emerald-700"
          : item.statusCompra === "ABERTA"
            ? "bg-blue-100 text-blue-700"
            : item.statusCompra === "CANCELADA"
              ? "bg-red-100 text-red-700"
              : "bg-slate-100 text-slate-700"
      }
    `}
                        >
                          {item.statusCompra ?? "-"}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`
      inline-flex

      rounded-full

      px-2
      py-1

      text-[11px]
      font-medium

      ${
        item.statusFinanceiro === "PAGO"
          ? "bg-emerald-100 text-emerald-700"
          : item.statusFinanceiro === "PARCIAL"
            ? "bg-amber-100 text-amber-700"
            : item.statusFinanceiro === "VENCIDO"
              ? "bg-red-100 text-red-700"
              : "bg-blue-100 text-blue-700"
      }
    `}
                        >
                          {enumLabel(statusDoTitulo(item))}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-center">
                        {Number(item.valorPago ?? 0) === 0 &&
                        item.pagamentos.length === 0 &&
                        item.statusCompra === "FECHADA" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCompraSelecionadaId(item.compraId);
                              setEditarCompraOpen(true);
                            }}
                            className="
        inline-flex
        items-center
        justify-center

        px-3
        py-2

        rounded-xl

        border
        border-blue-200

        bg-blue-50

        text-blue-700
        text-xs
        font-semibold

        hover:bg-blue-100

        transition-all
      "
                          >
                            Editar
                          </button>
                        ) : (
                          <span
                            className="
        text-[11px]
        text-slate-400
      "
                          >
                            Bloqueado
                          </span>
                        )}
                      </td>
                    </tr>

                    {item.pagamentos.length > 0 && (
                      <tr
                        className="
                    border-b
                    border-[color:var(--border-soft)]

                    bg-slate-50/40
                  "
                      >
                        <td colSpan={19} className="px-6 py-4">
                          <div className="space-y-2">
                            <div
                              className="
                          text-xs
                          font-semibold
                          uppercase
                          tracking-wide

                          text-[color:var(--brand)]
                        "
                            >
                              Pagamentos
                            </div>

                            {item.pagamentos.map((pagamento) => (
                              <div
                                key={pagamento.id}
                                className="
                              flex

                              flex-col

                              sm:flex-row
                              sm:items-center
                              justify-between

                              gap-2

                              rounded-xl

                              border
                              border-[color:var(--border-soft)]

                              bg-white

                              px-4
                              py-3
                            "
                              >
                                <div className="space-y-1">
                                  <div
                                    className="
                                      inline-flex

                                      rounded-full

                                      bg-slate-100

                                      px-2
                                      py-1

                                      text-xs
                                      font-semibold
                                    "
                                  >
                                    {enumLabel(pagamento.formaPagamento)}
                                  </div>

                                  <div
                                    className="
                                  text-xs

                                  text-[color:var(--muted)]
                                "
                                  >
                                    {formatDate(pagamento.pagoEm)}
                                  </div>
                                </div>

                                <div
                                  className="
                                font-semibold
                                text-emerald-600
                              "
                                >
                                  {formatCurrency(pagamento.valor)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CompraEditModal
        open={editarCompraOpen}
        compraId={compraSelecionadaId}
        onClose={() => {
          setEditarCompraOpen(false);
          setCompraSelecionadaId(null);
        }}
      />
    </div>
  );
}

////////////////////////////////////////////////////////////
// RESUMO CARD
////////////////////////////////////////////////////////////

function ResumoCard({
  icon,
  title,
  value,
  variant = "default",
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  variant?: "default" | "success" | "danger" | "warning";
}) {
  const iconClasses =
    variant === "success"
      ? "bg-emerald-50 text-emerald-600"
      : variant === "danger"
        ? "bg-red-50 text-red-600"
        : variant === "warning"
          ? "bg-amber-50 text-amber-600"
          : "bg-emerald-50 text-emerald-600";
  return (
    <div
      className="
    w-full  
    sm:w-[200px]

    rounded-[16px]
    sm:rounded-[18px]

    border
    border-[color:var(--border-soft)]

    bg-white

    px-3
    py-2
    sm:px-2
    sm:py-1.5

    shadow-none
    sm:shadow-sm

    transition-all
    duration-200

    sm:hover:border-[color:var(--brand)]

    sm:hover:shadow-md
  "
    >
      <div
        className="
          flex
          items-center
          gap-1
        "
      >
        <div
          className={`
  flex
  items-center
  justify-center

  w-8
  h-8

  rounded-[12px]

  ${iconClasses}
`}
        >
          {icon}
        </div>

        <span
          className="
            text-[13px]
            font-medium

            text-[color:var(--muted-soft)]
          "
        >
          {title}
        </span>
      </div>

      <div
        className="
          text-[20px]

          font-semibold
          tracking-[-0.04em]
        "
      >
        {value}
      </div>
    </div>
  );
}

////////////////////////////////////////////////////////////
// EMPTY
////////////////////////////////////////////////////////////

function EmptyState({ text }: { text: string }) {
  return (
    <div
      className={`
  rounded-[20px]

  border
  border-dashed
  border-[color:var(--border-soft)]

  bg-slate-50/60

  py-10
  sm:py-14

  text-center

  text-[13px]

  text-[color:var(--muted-soft)]
`}
    >
      {text}
    </div>
  );
}
