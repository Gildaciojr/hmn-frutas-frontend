"use client";
import { descontoInvalido, MENSAGEM_DESCONTO_INVALIDO, valorComDesconto } from "@/shared/utils/desconto-financeiro";
import { parseWeightInput, parseIntegerInput, maskWeight, maskInteger, displayWeight, displayInteger, handleMaskedChange } from "@/shared/utils/weight-input";
import { parseMoneyInput, normalizeMoneyEdit, moneyInputDigits } from "@/shared/utils/money-input";

import { useMemo, useRef, useState } from "react";
import { parseDecimalInput, parseOptionalDecimalInput } from "@/shared/utils/decimal-input";
import { purchaseCommercialRevision } from "@/shared/utils/commercial-revision";
import { ConfirmacaoComercial } from "@/shared/types/commercial-confirmation";
import { CommercialConfirmation } from "@/shared/components/CommercialConfirmation";

import type {
  CreateCompraPayload,
  ModeloCaminhao,
  TipoDescontoCompra,
} from "../hooks/useCompras";

import { FornecedorSelect } from "@/modules/fornecedores/components/FornecedorSelect";

import { FazendaSelect } from "@/modules/fornecedores/components/FazendaSelect";

function formatIntegerBR(value: string): string {
  if (!value) {
    return "";
  }

  const numeric = Number(value);

  if (Number.isNaN(numeric)) {
    return value;
  }

  return numeric.toLocaleString("pt-BR");
}

function formatCurrencyInput(value: string): string {
  if (!value) {
    return "";
  }

  const digits = moneyInputDigits(value);
  if (digits === null) return value;

  const numeric = Number(digits) / 100;

  return numeric.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export interface CompraFormValues {
  confirmacaoComercial?: ConfirmacaoComercial;
  valorTotalAnterior?: number;
  icmsNoCalculo?: boolean;
  icmsOutrosAnterior?: string;
  fornecedorId: string;

  fazendaFornecedorId: string;

  safra: string;

  dataCompra: string;
  vencimento?: string;
  /** Centavos; desconto financeiro (06IJ.15). */
  descontoFinanceiro?: string;

  modeloCaminhao: ModeloCaminhao;

  placa: string;

  numeroFolha?: string;

  kgBruto: string;

  controleInterno: boolean;

  qualidadeFruta: "GRAUDA" | "MEDIA" | "MIUDA" | "";

  cargueiro: string;

  motoristaNome: string;

  motoristaTelefone: string;

  icmsOutros: string;

  quantidadeFrutas: string;

  tipoDesconto: TipoDescontoCompra;

  descontoPercentualAplicado: string;

  descontoKgManual: string;

  precoKg: string;

  despesas: string;

  valorTotalManual: string;

  editarValorFinal: boolean;

  caminhoes: string;

  observacoes: string;
}

export type CompraFormChangeHandler = <K extends keyof CompraFormValues>(
  field: K,
  value: CompraFormValues[K],
) => void;

interface CompraFormProps {
  mode: "create" | "edit";
  originalValues?: CompraFormValues;

  values: CompraFormValues;

  loading: boolean;

  submitLabel: string;

  onChange: CompraFormChangeHandler;

  onSubmit: (payload: CreateCompraPayload) => Promise<void>;

  /** Edição: motivo da alteração (auditoria) exibido junto ao botão de salvar. */
  motivo?: string;
  onMotivoChange?: (value: string) => void;
  /** Edição: erro do último salvamento, exibido junto ao botão de salvar. */
  errorMessage?: string | null;
}

export function CompraForm({
  mode,
  originalValues,
  values,
  loading,
  submitLabel,
  onChange,
  onSubmit,
  motivo = "",
  onMotivoChange,
  errorMessage,
}: CompraFormProps) {
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  ////////////////////////////////////////////////////////////
  // NORMALIZAÇÃO
  ////////////////////////////////////////////////////////////

  const parsed = useMemo(() => {
    const toNumber = (value: string): number => {
      return parseDecimalInput(value);
    };

    return {
      kgBruto: parseWeightInput(values.kgBruto),

      quantidadeFrutas: parseIntegerInput(values.quantidadeFrutas),

      precoKg: parseMoneyInput(values.precoKg),

      despesas: parseMoneyInput(values.despesas),

      icmsOutros: parseMoneyInput(values.icmsOutros),

      descontoPercentualAplicado: parseOptionalDecimalInput(values.descontoPercentualAplicado),

      descontoKgManual: parseWeightInput(values.descontoKgManual, true),

      caminhoes: toNumber(values.caminhoes),
    };
  }, [values]);

  ////////////////////////////////////////////////////////////
  // CÁLCULO
  ////////////////////////////////////////////////////////////

  const calculo = useMemo(() => {
    const mediaFruta =
      parsed.quantidadeFrutas > 0
        ? Math.floor((parsed.kgBruto / parsed.quantidadeFrutas) * 10) / 10
        : 0;

    let descontoKgCalculado = 0;

    if (values.tipoDesconto === "AUTOMATICO_MODELO") {
      const descontoPercentual = parsed.kgBruto * 0.02;

      const pesoParcial = parsed.kgBruto - descontoPercentual;

      let descontoFixo = 0;

      switch (values.modeloCaminhao) {
        case "TRUCK":
          descontoFixo = 1000;
          break;

        case "BITRUCK":
          descontoFixo = 1500;
          break;

        case "CARRETA":
          descontoFixo = 2000;
          break;
      }

      descontoKgCalculado = parsed.kgBruto - (pesoParcial - descontoFixo);

      descontoKgCalculado = Number(descontoKgCalculado.toFixed(2));
    }

    if (values.tipoDesconto === "PERCENTUAL") {
      descontoKgCalculado =
        Number((parsed.kgBruto * (parsed.descontoPercentualAplicado / 100)).toFixed(2));
    }

    if (values.tipoDesconto === "MANUAL_KG") {
      descontoKgCalculado = Number(parsed.descontoKgManual.toFixed(2));
    }

    const kgLiquido = Number((parsed.kgBruto - descontoKgCalculado).toFixed(2));

    const totalBruto = kgLiquido * parsed.precoKg;

    // Registro antigo só passa a descontar o ICMS se o valor for informado de novo.
    const aplicaIcms = mode !== "edit" || values.icmsNoCalculo || values.icmsOutros !== values.icmsOutrosAnterior;
    const valorTotal = totalBruto - parsed.despesas - (aplicaIcms && parsed.icmsOutros > 0 ? parsed.icmsOutros : 0);

    return {
      mediaFruta,
      descontoKgCalculado,
      kgLiquido,
      totalBruto,
      valorTotal,
    };
  }, [parsed, values, mode]);

  ////////////////////////////////////////////////////////////
  // VALOR FINAL EFETIVO
  ////////////////////////////////////////////////////////////

  const valorFinalEfetivo = useMemo(() => {
    if (mode === "edit") {
      if (values.confirmacaoComercial === ConfirmacaoComercial.RECALCULAR) return calculo.valorTotal;
      if (values.confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR) return parseMoneyInput(values.valorTotalManual);
      return values.valorTotalAnterior ?? calculo.valorTotal;
    }
    if (!values.editarValorFinal) {
      return calculo.valorTotal;
    }

    const parsedManual =
      parseMoneyInput(values.valorTotalManual);

    if (parsedManual > 0 && !Number.isNaN(parsedManual)) {
      return parsedManual;
    }

    return calculo.valorTotal;
  }, [mode, values.confirmacaoComercial, values.valorTotalAnterior, values.editarValorFinal, values.valorTotalManual, calculo.valorTotal]);

  ////////////////////////////////////////////////////////////
  // VALIDAÇÃO
  ////////////////////////////////////////////////////////////

  const desconto = parseMoneyInput(values.descontoFinanceiro ?? "");
  const descontoAnterior = parseMoneyInput(originalValues?.descontoFinanceiro ?? "");
  const descontoAlterado = desconto !== descontoAnterior;
  const erroDesconto = valorFinalEfetivo > 0 && descontoInvalido(valorFinalEfetivo, desconto);

  /** O que será devido: o valor comercial (calculado ou negociado) menos o desconto. */
  const valorFinalComDesconto = erroDesconto || !Number.isFinite(valorFinalEfetivo) ? 0 : valorComDesconto(valorFinalEfetivo, desconto);

  const baseComercialAlterada = originalValues !== undefined && purchaseCommercialRevision(values) !== purchaseCommercialRevision(originalValues);

  // Espelha as regras do backend: data, vencimento, valores, vínculos e folha exigem motivo auditável.
  const motivoObrigatorio = mode === "edit" && originalValues !== undefined && (
    baseComercialAlterada ||
    values.confirmacaoComercial !== undefined ||
    values.dataCompra !== originalValues.dataCompra ||
    values.vencimento !== originalValues.vencimento ||
    values.fornecedorId !== originalValues.fornecedorId ||
    values.fazendaFornecedorId !== originalValues.fazendaFornecedorId ||
    (values.numeroFolha ?? "").trim() !== (originalValues.numeroFolha ?? "").trim() ||
    values.valorTotalManual !== originalValues.valorTotalManual ||
    descontoAlterado
  );

  const isValid =
    !erroDesconto && Number.isFinite(desconto) &&
    (!motivoObrigatorio || motivo.trim().length > 0) &&
    ((mode === "edit" && !baseComercialAlterada) || (Number.isFinite(calculo.kgLiquido) && calculo.kgLiquido > 0 &&
    Number.isFinite(calculo.descontoKgCalculado) && calculo.descontoKgCalculado >= 0)) &&
    values.fornecedorId.length > 0 &&
    values.fazendaFornecedorId.length > 0 &&
    parsed.kgBruto > 0 &&
    Number.isInteger(parsed.quantidadeFrutas) && parsed.quantidadeFrutas > 0 &&
    parsed.precoKg > 0 &&
    Number.isFinite(parsed.despesas) && Number.isFinite(parsed.icmsOutros) &&
    Number.isFinite(parsed.kgBruto) &&
    (!(baseComercialAlterada || (mode === "edit" && originalValues && values.valorTotalManual !== originalValues.valorTotalManual)) || values.confirmacaoComercial !== undefined) &&
    (values.confirmacaoComercial !== ConfirmacaoComercial.NEGOCIAR || valorFinalEfetivo > 0) &&
    values.placa.trim().length > 0 &&
    values.dataCompra.trim().length > 0;

  ////////////////////////////////////////////////////////////
  // SUBMIT
  ////////////////////////////////////////////////////////////

  async function handleSubmit() {
    if (submittingRef.current || loading || !isValid) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {

    const payload: CreateCompraPayload = {
      fornecedorId: values.fornecedorId,

      fazendaFornecedorId: values.fazendaFornecedorId,

      safra: values.safra.trim() || undefined,

      dataCompra: values.dataCompra,
      vencimento: mode === "edit" && values.vencimento === originalValues?.vencimento
        ? undefined : values.vencimento || null,

      controleInterno: values.controleInterno,

      qualidadeFruta: values.qualidadeFruta || undefined,

      modeloCaminhao: values.modeloCaminhao,

      placa: values.placa,

      cargueiro: values.cargueiro.trim() || undefined,

      motoristaNome: values.motoristaNome.trim() || undefined,

      motoristaTelefone: values.motoristaTelefone.trim() || undefined,

      numeroFolha: values.numeroFolha?.trim() || undefined,

      kgBruto: parsed.kgBruto,

      quantidadeFrutas: parsed.quantidadeFrutas,

      tipoDesconto: values.tipoDesconto,

      descontoPercentualAplicado:
        values.tipoDesconto === "PERCENTUAL"
          ? parsed.descontoPercentualAplicado
          : undefined,

      descontoKgManual:
        values.tipoDesconto === "MANUAL_KG"
          ? parsed.descontoKgManual
          : undefined,

      precoKg: parsed.precoKg,

      despesas: parsed.despesas,

      // Na edição, zerar o adiantamento precisa ser enviado como 0 (undefined significa "não alterar").
      icmsOutros: parsed.icmsOutros > 0 ? parsed.icmsOutros
        : mode === "edit" && originalValues && parseMoneyInput(originalValues.icmsOutros) > 0 ? 0 : undefined,

      caminhoes: parsed.caminhoes,

      observacoes: values.observacoes,
    };

    if (mode === "edit" ? descontoAlterado || (values.confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR && descontoAnterior > 0) : desconto > 0) payload.descontoFinanceiro = desconto;
    payload.confirmacaoComercial = values.confirmacaoComercial;
    if ((mode === "create" && values.editarValorFinal) || values.confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR) {
      payload.valorTotal = valorFinalEfetivo;
    }

    await onSubmit(payload);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* FORNECEDOR + FAZENDA */}

      <div
        className="
        grid
        gap-4

        lg:grid-cols-2
      "
      >
        <div>
          <label
            className="
            mb-2
            block

            text-sm
            font-medium
          "
          >
            Fornecedor
          </label>

          <FornecedorSelect
            preservarId={values.fornecedorId || undefined}
            fornecedorSelecionadoId={values.fornecedorId}
            onSelectFornecedor={(fornecedor) => {
              onChange("fornecedorId", fornecedor.id);

              onChange("fazendaFornecedorId", "");
            }}
          />
        </div>

        <div>
          <label
            className="
            mb-2
            block

            text-sm
            font-medium
          "
          >
            Fazenda
          </label>

          <FazendaSelect
            preservarId={values.fazendaFornecedorId || undefined}
            fornecedorId={values.fornecedorId}
            fazendaSelecionadaId={values.fazendaFornecedorId}
            onSelectFazenda={(fazenda) => {
              onChange("fazendaFornecedorId", fazenda.id);
            }}
          />
        </div>
      </div>

      {/* IDENTIFICAÇÃO */}

      <div
        className="
    grid
    gap-4

    md:grid-cols-2
    xl:grid-cols-5
  "
      >
        <div>
          <label className="mb-2 block text-sm font-medium">Safra</label>

          <input
            value={values.safra}
            onChange={(e) => onChange("safra", e.target.value)}
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Data da Compra
          </label>

          <input
            type="date"
            value={values.dataCompra}
            onChange={(e) => onChange("dataCompra", e.target.value)}
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Vencimento (opcional)</label>
          <input type="date" aria-label="Vencimento da compra" value={values.vencimento ?? ""}
            onChange={(event) => onChange("vencimento", event.target.value)} className="h-11 w-full rounded-xl border px-3" />
          <p className="mt-1 text-xs text-slate-600">Em branco: sem data de vencimento.</p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium">Desconto (R$)</label>
          <Input label="Desconto (R$)" value={values.descontoFinanceiro ?? ""} onChange={(value) => onChange("descontoFinanceiro", value)} />
          <p role="status" className={`mt-1 text-xs ${erroDesconto ? "text-red-700" : "text-slate-600"}`}>
            {erroDesconto ? MENSAGEM_DESCONTO_INVALIDO : `Valor final: ${valorFinalComDesconto.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`}
          </p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium">Nº Folha</label>

          <input
            value={values.numeroFolha ?? ""}
            onChange={(e) =>
              onChange("numeroFolha", e.target.value.replace(/\D/g, ""))
            }
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Controle Interno
          </label>

          <div
            className="
        h-11

        rounded-xl

        border

        px-3

        flex
        items-center
      "
          >
            <input
              type="checkbox"
              checked={values.controleInterno}
              onChange={(e) => onChange("controleInterno", e.target.checked)}
              className="h-4 w-4"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Qualidade da Fruta
          </label>

          <select
            value={values.qualidadeFruta}
            onChange={(e) =>
              onChange(
                "qualidadeFruta",
                e.target.value as "GRAUDA" | "MEDIA" | "MIUDA" | "",
              )
            }
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          >
            <option value="">Selecionar</option>
            <option value="GRAUDA">Graúda</option>
            <option value="MEDIA">Média</option>
            <option value="MIUDA">Miúda</option>
          </select>
        </div>
      </div>

      {/* TRANSPORTE */}

      <div
        className="
    grid
    gap-4

    md:grid-cols-2
    xl:grid-cols-5
  "
      >
        <div>
          <label className="mb-2 block text-sm font-medium">
            Modelo do Caminhão
          </label>

          <select
            value={values.modeloCaminhao}
            onChange={(e) =>
              onChange("modeloCaminhao", e.target.value as ModeloCaminhao)
            }
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          >
            <option value="TRUCK">Truck</option>
            <option value="BITRUCK">Bitruck</option>
            <option value="CARRETA">Carreta</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Placa</label>

          <input
            value={values.placa}
            onChange={(e) => onChange("placa", e.target.value.toUpperCase())}
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Cargueiro</label>

          <input
            value={values.cargueiro}
            onChange={(e) => onChange("cargueiro", e.target.value)}
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Motorista</label>

          <input
            value={values.motoristaNome}
            onChange={(e) => onChange("motoristaNome", e.target.value)}
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Telefone Motorista
          </label>

          <input
            value={values.motoristaTelefone}
            onChange={(e) => onChange("motoristaTelefone", e.target.value)}
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          />
        </div>
      </div>

      {/* PESAGEM */}

      <div
        className="
          grid
          gap-4

          md:grid-cols-2
          xl:grid-cols-4
        "
      >
        <div>
          <label className="mb-2 block text-sm font-medium">KG Bruto</label>

          <Input
            label="KG Bruto"
            value={values.kgBruto}
            onChange={(value) => onChange("kgBruto", value)}
          />
          <p className="mt-1 text-xs text-[color:var(--muted)]">pt-BR: 18.500 kg ou 18.500,75 kg. Use vírgula para frações.</p>
          {values.kgBruto.trim() && !Number.isFinite(parsed.kgBruto) && <p role="alert" className="text-sm text-red-700">Peso inválido. Use o formato brasileiro, por exemplo 1.000,75.</p>}
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Qtd. Frutas</label>

          <Input
            label="Qtd. Frutas"
            value={values.quantidadeFrutas}
            onChange={(value) => onChange("quantidadeFrutas", value)}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Média fruta</label>

          <div
            className="
              h-11
              rounded-xl
              border
              bg-slate-50
              px-3
              flex
              items-center
              font-medium
            "
          >
            {calculo.mediaFruta > 0 ? calculo.mediaFruta.toFixed(1) : "-"}
          </div>
        </div>
      </div>

      {/* DESCONTO */}

      <div
        className="
    grid
    gap-4

    lg:grid-cols-4
  "
      >
        <div>
          <label className="mb-2 block text-sm font-medium">
            Tipo Desconto
          </label>

          <select
            value={values.tipoDesconto}
            onChange={(e) =>
              onChange("tipoDesconto", e.target.value as TipoDescontoCompra)
            }
            className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
          >
            <option value="AUTOMATICO_MODELO">Automático</option>

            <option value="PERCENTUAL">Percentual</option>

            <option value="MANUAL_KG">Manual KG</option>
          </select>
        </div>

        {values.tipoDesconto === "PERCENTUAL" && (
          <div>
            <label className="mb-2 block text-sm font-medium">
              Percentual %
            </label>

            <Input
              label="Percentual"
              value={values.descontoPercentualAplicado}
              onChange={(value) =>
                onChange("descontoPercentualAplicado", value)
              }
            />
          </div>
        )}

        {values.tipoDesconto === "MANUAL_KG" && (
          <div>
            <label className="mb-2 block text-sm font-medium">
              Desconto KG
            </label>

            <Input
              label="Desconto KG"
              value={values.descontoKgManual}
              onChange={(value) => onChange("descontoKgManual", value)}
            />
          </div>
        )}

        <div>
          <label className="mb-2 block text-sm font-medium">
            KG Descontado
          </label>

          <div
            className="
        h-11

        rounded-xl

        border

        bg-slate-50

        px-3

        flex
        items-center

        font-medium
      "
          >
            {calculo.descontoKgCalculado.toFixed(2)}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">KG Líquido</label>

          <div
            className="
        h-11

        rounded-xl

        border

        bg-slate-50

        px-3

        flex
        items-center

        font-medium
      "
          >
            {calculo.kgLiquido.toFixed(2)}
          </div>
        </div>
      </div>

      {/* FINANCEIRO */}

      <div
        className="
    grid
    gap-4

    md:grid-cols-2
    xl:grid-cols-5
  "
      >
        <div>
          <label className="mb-2 block text-sm font-medium">Preço KG</label>

          <Input
            label="Preço KG"
            value={values.precoKg}
            onChange={(value) => onChange("precoKg", value)}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Despesas</label>

          <Input
            label="Despesas"
            value={values.despesas}
            onChange={(value) => onChange("despesas", value)}
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            ICMS / Outros
          </label>

          <Input
            label="ICMS / Outros"
            value={values.icmsOutros}
            onChange={(value) => onChange("icmsOutros", value)}
          />
        </div>

        {(mode === "create" || values.editarValorFinal) && (
          <div>
            <label className="mb-2 block text-sm font-medium">
              Valor negociado (antes do desconto)
            </label>

            <Input
              label="Valor negociado (antes do desconto)"
              value={values.valorTotalManual}
              onChange={(value) => onChange("valorTotalManual", value)}
            />
          </div>
        )}
      </div>

      {mode === "edit" && (
        <div className="space-y-2">
        <CommercialConfirmation
          value={values.confirmacaoComercial}
          onChange={(value) => onChange("confirmacaoComercial", value)}
          label="valor final da compra"
        />
        {baseComercialAlterada && values.confirmacaoComercial === undefined &&
          <p role="status" className="text-sm text-amber-700">Dados comerciais alterados. Escolha a confirmação para habilitar o salvamento.</p>}
        </div>
      )}

      {mode === "create" && (
        <div
          className="
      flex
      items-center
      gap-3
    "
        >
          <input
            type="checkbox"
            checked={values.editarValorFinal}
            onChange={(e) => onChange("editarValorFinal", e.target.checked)}
          />

          <span className="text-sm font-medium">
            Editar valor final manualmente
          </span>
        </div>
      )}

      {/* RESULTADOS */}

      <div
        className="
    grid
    gap-4

    md:grid-cols-2
    xl:grid-cols-4
  "
      >
        <Result label="Total Bruto" value={calculo.totalBruto} />

        <Result label="Despesas" value={parsed.despesas} />

        <Result label="Valor Final" value={valorFinalComDesconto} />

        <Result label="Peso Líquido" value={calculo.kgLiquido} suffix="kg" />
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium">Observações</label>

        <textarea
          value={values.observacoes}
          onChange={(e) => onChange("observacoes", e.target.value)}
          rows={4}
          className="
      w-full

      rounded-xl

      border

      px-3
      py-3
    "
        />
      </div>

      {((values.kgBruto && !Number.isFinite(parsed.kgBruto)) || (values.quantidadeFrutas && !Number.isFinite(parsed.quantidadeFrutas)) || (values.descontoKgManual && !Number.isFinite(parsed.descontoKgManual))) && <p role="alert" className="text-sm text-red-700">Confira os pesos em pt-BR e a quantidade inteira de frutas. Entradas inválidas não podem ser confirmadas.</p>}

      {mode === "edit" && onMotivoChange && (
        <label className="block text-sm font-medium">
          Motivo da alteração{motivoObrigatorio ? " (obrigatório)" : " (opcional)"}
          <textarea
            value={motivo}
            maxLength={2000}
            onChange={(e) => onMotivoChange(e.target.value)}
            aria-invalid={motivoObrigatorio && motivo.trim().length === 0}
            className="mt-1 min-h-16 w-full rounded-xl border p-3"
          />
          <span className="text-xs text-slate-600">
            Data, vencimento, valores e adiantamento exigem motivo para ficar registrado no histórico. Observações simples não exigem.
          </span>
        </label>
      )}

      {mode === "edit" && !isValid && !loading && !submitting && motivoObrigatorio && motivo.trim().length === 0 && values.confirmacaoComercial !== undefined &&
        <p role="status" className="text-sm text-amber-700">Informe o motivo da alteração para habilitar o salvamento.</p>}
      {mode === "edit" && values.confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR && !(valorFinalEfetivo > 0) &&
        <p role="status" className="text-sm text-amber-700">Informe o valor negociado para habilitar o salvamento.</p>}
      {errorMessage && <p role="alert" ref={(el) => el?.scrollIntoView({ block: "nearest" })} className="text-sm font-medium text-red-700">{errorMessage}</p>}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!isValid || loading || submitting}
        className="
    px-5
    py-3

    rounded-xl

    bg-blue-600

    text-white

    disabled:opacity-50
  "
      >
        {submitting ? "Salvando..." : submitLabel}
      </button>
    </div>
  );
}

function Result({
  label,
  value,
  suffix,
}: {
  label: string;

  value: number;

  suffix?: string;
}) {
  return (
    <div
      className="
        rounded-xl

        border

        bg-slate-50

        p-4
      "
    >
      <div
        className="
          text-xs

          text-slate-500
        "
      >
        {label}
      </div>

      <div
        className="
          mt-1

          text-lg
          font-semibold
        "
      >
        {value.toLocaleString("pt-BR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
        {suffix ? ` ${suffix}` : ""}
      </div>
    </div>
  );
}
function Input({
  label,
  value,
  onChange,
  placeholder,
  disabled,
  type = "text",
}: {
  label: string;

  value: string;

  onChange?: (value: string) => void;

  placeholder?: string;

  disabled?: boolean;

  type?: "text" | "date";
}) {
  const normalizedLabel = label.toLowerCase();

  const isMoneyField =
    normalizedLabel.includes("valor") ||
    normalizedLabel.includes("r$") ||
    normalizedLabel.includes("preço") ||
    normalizedLabel.includes("despesa") ||
    normalizedLabel.includes("icms");

  const isIntegerField =
    !isMoneyField &&
    (normalizedLabel.includes("quantidade") ||
      normalizedLabel.includes("qtd") ||
      normalizedLabel.includes("caminhões") ||
      normalizedLabel.includes("folha"));

  const isFruitCount = normalizedLabel.includes("qtd") || normalizedLabel.includes("quantidade");

  const isWeightField = !isMoneyField && /\bkg\b/.test(normalizedLabel);
  const invalidNumeric = !!value && ((isFruitCount && !Number.isFinite(parseIntegerInput(value))) || (isWeightField && !Number.isFinite(parseWeightInput(value))));
  const displayValue =
    type === "date"
      ? value
      : isFruitCount ? displayInteger(value)
      : isWeightField ? displayWeight(value)
      : isMoneyField
        ? formatCurrencyInput(value)
        : isIntegerField && !isFruitCount
          ? formatIntegerBR(value)
          : value;

  return (
    <input
      type={type}
      aria-label={label}
      aria-invalid={invalidNumeric || (isMoneyField && moneyInputDigits(value) === null)}
      inputMode={type === "date" ? undefined : isIntegerField ? "numeric" : "decimal"}
      value={displayValue}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(event) => {
        if (!onChange) {
          return;
        }

        let raw = event.target.value;

        if (type === "date") {
          onChange(raw);
          return;
        }

        if (isMoneyField) {
          raw = normalizeMoneyEdit(raw, value, event.nativeEvent);

          onChange(raw);

          return;
        }

        if (isFruitCount) {
          onChange(raw);
          return;
        }

        if (isFruitCount || isWeightField) {
          handleMaskedChange(event, isFruitCount ? maskInteger : maskWeight, onChange, displayValue);
          return;
        }

        if (isIntegerField) {
          raw = raw.replace(/\D/g, "");

          onChange(raw);

          return;
        }

        onChange(raw);
      }}
      className="
        w-full
        h-11

        rounded-xl

        border

        px-3
      "
    />
  );
}
