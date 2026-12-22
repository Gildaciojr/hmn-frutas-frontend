"use client";
import { descontoInvalido, valorComDesconto } from "@/shared/utils/desconto-financeiro";
import { previewMoneyProduct, previewMoneyDifference } from "@/shared/utils/decimal-preview";
import { operationalMessage } from "@/shared/utils/operational-message";
import { ConfirmacaoComercial } from "@/shared/types/commercial-confirmation";
import { acknowledgeResolvedCreation,
  durableCreation, intentionSnapshot } from "@/shared/utils/durable-creation";
import { PendingCreation } from "@/shared/components/PendingCreation";
import { QuickActionTile } from "@/ui/dashboard/QuickActionTile";
import { Truck } from "lucide-react";
import Link from "next/link";
import { FormStepFooter, FormStepper, PendingFields, ReviewList, SummaryPair, formatKgDisplay } from "@/ui/forms/FormSteps";
import { resetDraftTracking } from "@/ui/layout/AppNavigation";
import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { parseMoneyInput, normalizeMoneyEdit, moneyInputDigits } from "@/shared/utils/money-input";
import { handleMaskedChange, maskInteger, maskWeight, displayInteger, displayWeight, parseWeightInput, parseIntegerInput } from "@/shared/utils/weight-input";
import { parseDecimalInput, parseOptionalDecimalInput } from "@/shared/utils/decimal-input";

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { getBusinessTodayYmd } from "@/shared/utils/report-period";

import { motion, AnimatePresence } from "framer-motion";

import { useFornecedorStore } from "@/modules/fornecedores/store/useFornecedorStore";

import { FornecedorSelect } from "@/modules/fornecedores/components/FornecedorSelect";

import { FazendaSelect } from "@/modules/fornecedores/components/FazendaSelect";

import { FazendaForm } from "@/modules/fornecedores/components/FazendaForm";

import { useFazendasFornecedor } from "@/modules/fornecedores/hooks/useFornecedores";

import { useCompras } from "./hooks/useCompras";
import { useQueryClient } from "@tanstack/react-query";
import { novaVendaInicial, initialSalePending, initialSaleTotals, type InitialSaleDraft } from "./initial-sale";
import { composicaoRegraAtual } from "@/shared/utils/venda-modalidade";
import { rotuloResponsabilidade } from "@/shared/utils/responsabilidade-frete";
import { Segmented, VendaInicialStep, WizardField, money, useWizardClients, weight } from "./components/VendaInicialStep";
import { RomaneioShareActions, type RomaneioShareActionsProps } from "@/shared/components/RomaneioShareActions";

import type { ModeloCaminhao, TipoDescontoCompra } from "./hooks/useCompras";

const COMPRA_STEPS = [
  { label: "Origem" },
  { label: "Pesagem e compra" },
  { label: "Venda" },
  { label: "Frete e motorista" },
  { label: "Revisão" },
] as const;

interface HttpErrorResponse {
  response?: {
    data?: unknown;
    status?: number;
  };
}

function isHttpError(error: unknown): error is HttpErrorResponse {
  return typeof error === "object" && error !== null && "response" in error;
}

export function NovaCompraCard() {
  ////////////////////////////////////////////////////////////
  // FORNECEDOR / FAZENDA
  ////////////////////////////////////////////////////////////

  const fornecedor = useFornecedorStore((state) => state.fornecedorSelecionado);

  const fazenda = useFornecedorStore((state) => state.fazendaSelecionada);

  const selecionarFornecedor = useFornecedorStore(
    (state) => state.selecionarFornecedor,
  );

  const selecionarFazenda = useFornecedorStore(
    (state) => state.selecionarFazenda,
  );

  const limparFazenda = useFornecedorStore((state) => state.limparFazenda);

  ////////////////////////////////////////////////////////////
  // HOOKS
  ////////////////////////////////////////////////////////////

  const { createCompra, creating: mutationCreating } = useCompras();
  const submissionRef = useRef(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const creating = mutationCreating || submitting;

  const { createFazenda, creating: creatingFazenda } = useFazendasFornecedor(
    fornecedor?.id,
  );

  ////////////////////////////////////////////////////////////
  // UI
  ////////////////////////////////////////////////////////////

  const [open, setOpen] = useState(false);
  // Etapa visual do modal (somente apresentação abaixo de 1280 px).
  const [formStep, setFormStep] = useState(1);
  const [venda, setVenda] = useState<InitialSaleDraft>(novaVendaInicial);
  const queryClient = useQueryClient();
  const patchVenda = useCallback((patch: Partial<InitialSaleDraft>) => setVenda((current) => ({ ...current, ...patch })), []);
  const [stepBlocked, setStepBlocked] = useState(0);

  const [compraRegistradaId, setCompraRegistradaId] = useState<string | null>(null);
  const [romaneioSalvo, setRomaneioSalvo] = useState<RomaneioShareActionsProps | null>(null);
  // Preenchido quando compra e venda foram gravadas juntas.
  const [romaneioVenda, setRomaneioVenda] = useState<RomaneioShareActionsProps | null>(null);
  const [vendaGravada, setVendaGravada] = useState(false);

  ////////////////////////////////////////////////////////////
  /// FAZENDA
  ////////////////////////////////////////////////////////////
  const [mostrarNovaFazenda, setMostrarNovaFazenda] = useState<boolean>(false);

  ////////////////////////////////////////////////////////////
  // IDENTIFICAÇÃO
  ////////////////////////////////////////////////////////////

  const [safra, setSafra] = useState<string>("");

  const [dataCompra, setDataCompra] = useState<string>(
    getBusinessTodayYmd,
  );

  const [vencimentoCompra, setVencimentoCompra] = useState("");
  const [descontoCompra, setDescontoCompra] = useState("");

  const [numeroFolhaManual, setNumeroFolhaManual] = useState<boolean>(false);

  const [numeroFolha, setNumeroFolha] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // CONTROLE INTERNO HMN
  ////////////////////////////////////////////////////////////

  const [controleInterno, setControleInterno] = useState<boolean>(false);

  const [qualidadeFruta, setQualidadeFruta] = useState<
    "GRAUDA" | "MEDIA" | "MIUDA" | ""
  >("");

  ////////////////////////////////////////////////////////////
  // LOGÍSTICA
  ////////////////////////////////////////////////////////////

  const [cargueiro, setCargueiro] = useState<string>("");

  const [motoristaNome, setMotoristaNome] = useState<string>("");

  const [motoristaTelefone, setMotoristaTelefone] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // FINANCEIRO
  ////////////////////////////////////////////////////////////

  const [icmsOutros, setIcmsOutros] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // CAMINHÃO
  ////////////////////////////////////////////////////////////

  const [modeloCaminhao, setModeloCaminhao] = useState<ModeloCaminhao>("TRUCK");

  const [placa, setPlaca] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // PESAGEM
  ////////////////////////////////////////////////////////////

  const [kgBruto, setKgBruto] = useState<string>("");

  const [quantidadeFrutas, setQuantidadeFrutas] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // DESCONTO
  ////////////////////////////////////////////////////////////

  const [tipoDesconto, setTipoDesconto] =
    useState<TipoDescontoCompra>("AUTOMATICO_MODELO");

  const [descontoPercentualAplicado, setDescontoPercentualAplicado] =
    useState<string>("");

  const [descontoKgManual, setDescontoKgManual] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // FINANCEIRO
  ////////////////////////////////////////////////////////////

  const [precoKg, setPrecoKg] = useState<string>("");

  const [despesas, setDespesas] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // VALOR FINAL MANUAL
  ////////////////////////////////////////////////////////////

  const [editarValorFinal, setEditarValorFinal] = useState<boolean>(false);

  const [valorTotalManual, setValorTotalManual] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // LEGADO / COMPATIBILIDADE
  ////////////////////////////////////////////////////////////

  const [caminhoes, setCaminhoes] = useState<string>("1");

  ////////////////////////////////////////////////////////////
  // OBS
  ////////////////////////////////////////////////////////////

  const [observacoes, setObservacoes] = useState<string>("");

  ////////////////////////////////////////////////////////////
  // DESCONTO CLIENTE
  ////////////////////////////////////////////////////////////

  // O cálculo continua exatamente igual ao atual.
  // O domínio Fornecedor não possui descontoPercentual.
  const descontoFornecedor = 0;

  ////////////////////////////////////////////////////////////
  // HANDLERS
  ////////////////////////////////////////////////////////////
  const handleOpen = useCallback(() => {
    if (intentionSnapshot("/compras") === "CONFIRMADA") acknowledgeResolvedCreation("/compras");
    if (intentionSnapshot("/operacoes/compra-venda") === "CONFIRMADA") acknowledgeResolvedCreation("/operacoes/compra-venda");
    setFormStep(1);
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    if (!creating) {
      setOpen(false);
    }
  }, [creating]);

  ////////////////////////////////////////////////////////////
  // NORMALIZAÇÃO
  ////////////////////////////////////////////////////////////

  const dialogRef = useModalFocus(open, handleClose);
  const wizardClients = useWizardClients(open && venda.ativa);

  const parsed = useMemo(() => {
    const toNumber = (value: string): number => {
      ////////////////////////////////////////////////////////////
      // EMPTY
      ////////////////////////////////////////////////////////////

      if (!value || !value.trim()) {
        return Number.NaN;
      }

      ////////////////////////////////////////////////////////////
      // NORMALIZAÇÃO BR
      ////////////////////////////////////////////////////////////

      const normalized = value;

      ////////////////////////////////////////////////////////////
      // PARSE
      ////////////////////////////////////////////////////////////

      const parsed = parseDecimalInput(normalized);

      ////////////////////////////////////////////////////////////
      // FALLBACK
      ////////////////////////////////////////////////////////////

      if (Number.isNaN(parsed)) return Number.NaN;

      return parsed;
    };

    return {
      kgBruto: parseWeightInput(kgBruto),

      quantidadeFrutas: parseIntegerInput(quantidadeFrutas),

      precoKg: parseMoneyInput(precoKg),

      despesas: parseMoneyInput(despesas),

      icmsOutros: parseMoneyInput(icmsOutros),

      descontoPercentualAplicado: parseOptionalDecimalInput(descontoPercentualAplicado),

      descontoKgManual: parseWeightInput(descontoKgManual, true),

      caminhoes: toNumber(caminhoes),
    };
  }, [
    kgBruto,
    quantidadeFrutas,
    precoKg,
    despesas,
    icmsOutros,
    descontoPercentualAplicado,
    descontoKgManual,
    caminhoes,
  ]);

  ////////////////////////////////////////////////////////////
  // CÁLCULO
  ////////////////////////////////////////////////////////////

  const calculo = useMemo(() => {
    //////////////////////////////////////////////////////////
    // MÉDIA
    //////////////////////////////////////////////////////////

    const mediaFruta =
      parsed.quantidadeFrutas > 0
        ? Math.floor((parsed.kgBruto / parsed.quantidadeFrutas) * 10) / 10
        : 0;

    //////////////////////////////////////////////////////////
    // DESCONTO
    //////////////////////////////////////////////////////////

    let descontoKgCalculado = 0;

    //////////////////////////////////////////////////////////
    // AUTOMÁTICO MODELO
    //////////////////////////////////////////////////////////

    if (tipoDesconto === "AUTOMATICO_MODELO") {
      ////////////////////////////////////////////////////////
      // 2%
      ////////////////////////////////////////////////////////

      const descontoPercentual = parsed.kgBruto * 0.02;

      ////////////////////////////////////////////////////////
      // PESO PARCIAL
      ////////////////////////////////////////////////////////

      const pesoParcial = parsed.kgBruto - descontoPercentual;

      ////////////////////////////////////////////////////////
      // DESCONTO FIXO
      ////////////////////////////////////////////////////////

      let descontoFixo = 0;

      switch (modeloCaminhao) {
        //////////////////////////////////////////////////////
        // TRUCK
        //////////////////////////////////////////////////////

        case "TRUCK":
          descontoFixo = 1000;
          break;

        //////////////////////////////////////////////////////
        // BITRUCK
        //////////////////////////////////////////////////////

        case "BITRUCK":
          descontoFixo = 1500;
          break;

        //////////////////////////////////////////////////////
        // CARRETA
        //////////////////////////////////////////////////////

        case "CARRETA":
          descontoFixo = 2000;
          break;

        default:
          descontoFixo = 0;
          break;
      }

      ////////////////////////////////////////////////////////
      // DESCONTO FINAL
      ////////////////////////////////////////////////////////

      descontoKgCalculado = parsed.kgBruto - (pesoParcial - descontoFixo);

      ////////////////////////////////////////////////////////
      // ARREDONDAMENTO
      ////////////////////////////////////////////////////////

      descontoKgCalculado = Number(descontoKgCalculado.toFixed(2));
    }

    //////////////////////////////////////////////////////////
    // PERCENTUAL
    //////////////////////////////////////////////////////////

    if (tipoDesconto === "PERCENTUAL") {
      descontoKgCalculado =
        Number((parsed.kgBruto * (parsed.descontoPercentualAplicado / 100)).toFixed(2));
    }

    //////////////////////////////////////////////////////////
    // MANUAL KG
    //////////////////////////////////////////////////////////

    if (tipoDesconto === "MANUAL_KG") {
      descontoKgCalculado = Number(parsed.descontoKgManual.toFixed(2));
    }

    //////////////////////////////////////////////////////////
    // PESO
    //////////////////////////////////////////////////////////

    const kgLiquido = Number((parsed.kgBruto - descontoKgCalculado).toFixed(2));

    //////////////////////////////////////////////////////////
    // FINANCEIRO
    //////////////////////////////////////////////////////////

    const totalBruto = previewMoneyProduct(kgLiquido, parsed.precoKg);

    // ICMS/outros informado é descontado do valor devido ao fornecedor.
    const valorTotal = previewMoneyDifference(totalBruto, parsed.despesas, parsed.icmsOutros > 0 ? parsed.icmsOutros : 0);

    //////////////////////////////////////////////////////////
    // RESULTADO
    //////////////////////////////////////////////////////////

    return {
      mediaFruta,

      descontoKgCalculado,

      kgLiquido,

      totalBruto,

      valorTotal,
    };
  }, [parsed, tipoDesconto, descontoFornecedor, modeloCaminhao]);

  ////////////////////////////////////////////////////////////
  // VALOR FINAL EFETIVO
  ////////////////////////////////////////////////////////////

  const valorFinalEfetivo = useMemo(() => {
    //////////////////////////////////////////////////////////
    // MANUAL
    //////////////////////////////////////////////////////////

    if (editarValorFinal) {
      return parseMoneyInput(valorTotalManual);
    }

    //////////////////////////////////////////////////////////
    // AUTOMÁTICO
    //////////////////////////////////////////////////////////

    return calculo.valorTotal;
  }, [editarValorFinal, valorTotalManual, calculo.valorTotal]);

  const descontoFinanceiro = parseMoneyInput(descontoCompra);
  const erroDesconto = valorFinalEfetivo > 0 && descontoInvalido(valorFinalEfetivo, descontoFinanceiro);
  const valorAPagar = erroDesconto ? 0 : valorComDesconto(valorFinalEfetivo, descontoFinanceiro);

  ////////////////////////////////////////////////////////////
  // VALIDAÇÃO
  ////////////////////////////////////////////////////////////

  const isValid =
    !erroDesconto && Number.isFinite(descontoFinanceiro) &&
    Number.isFinite(calculo.kgLiquido) && calculo.kgLiquido > 0 &&
    Number.isFinite(calculo.descontoKgCalculado) && calculo.descontoKgCalculado >= 0 &&
    parsed.kgBruto > 0 &&
    Number.isInteger(parsed.quantidadeFrutas) && parsed.quantidadeFrutas > 0 &&
    parsed.precoKg > 0 &&
    Number.isFinite(parsed.despesas) && parsed.despesas >= 0 && Number.isFinite(parsed.icmsOutros) && parsed.icmsOutros >= 0 &&
    Number.isFinite(valorFinalEfetivo) && valorFinalEfetivo > 0 &&
    (!editarValorFinal || (Number.isFinite(valorFinalEfetivo) && valorFinalEfetivo > 0)) &&
    !!placa &&
    !!dataCompra &&
    !!fornecedor &&
    !!fazenda &&
    (!numeroFolhaManual || numeroFolha.length > 0);

  ////////////////////////////////////////////////////////////
  // SUBMIT
  ////////////////////////////////////////////////////////////

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled && new URLSearchParams(window.location.search).get("novaCompra") === "1") handleOpen(); });
    return () => { cancelled = true; };
  }, [handleOpen]);
  const handleSubmit = useCallback(async () => {
    if (submissionRef.current) return;
    //////////////////////////////////////////////////////////
    // FORNECEDOR
    //////////////////////////////////////////////////////////

    if (!fornecedor) {
      return;
    }

    //////////////////////////////////////////////////////////
    // FAZENDA
    //////////////////////////////////////////////////////////

    if (!fazenda) {
      return;
    }

    //////////////////////////////////////////////////////////
    // VALIDAÇÃO
    //////////////////////////////////////////////////////////

    if (!isValid || initialSalePending(venda, parsed.kgBruto > 0 ? parsed.kgBruto : 0).length) {
      return;
    }

    submissionRef.current = true;
    setSubmissionError(null);
    setSubmitting(true);
    try {
      const payload = {
        //////////////////////////////////////////////////////
        // FORNECEDOR
        //////////////////////////////////////////////////////

        fornecedorId: fornecedor?.id,

        fazendaFornecedorId: fazenda?.id,

        //////////////////////////////////////////////////////
        // IDENTIFICAÇÃO
        //////////////////////////////////////////////////////

        safra: safra || undefined,

        dataCompra,
        vencimento: vencimentoCompra || null,

        controleInterno,

        qualidadeFruta: qualidadeFruta || undefined,

        numeroFolha: numeroFolhaManual ? numeroFolha : undefined,

        //////////////////////////////////////////////////////
        // CAMINHÃO
        //////////////////////////////////////////////////////

        modeloCaminhao,

        placa,

        cargueiro: cargueiro || undefined,

        motoristaNome: motoristaNome || undefined,

        motoristaTelefone: motoristaTelefone || undefined,

        //////////////////////////////////////////////////////
        // PESAGEM
        //////////////////////////////////////////////////////

        kgBruto: parsed.kgBruto,

        quantidadeFrutas: parsed.quantidadeFrutas,

        //////////////////////////////////////////////////////
        // DESCONTO
        //////////////////////////////////////////////////////

        tipoDesconto,

        descontoPercentualAplicado:
          tipoDesconto === "PERCENTUAL"
            ? parsed.descontoPercentualAplicado
            : undefined,

        descontoKgManual:
          tipoDesconto === "MANUAL_KG" ? parsed.descontoKgManual : undefined,

        //////////////////////////////////////////////////////
        // FINANCEIRO
        //////////////////////////////////////////////////////

        precoKg: parsed.precoKg,

        despesas: parsed.despesas,

        icmsOutros: parsed.icmsOutros > 0 ? parsed.icmsOutros : undefined,

        valorTotal: editarValorFinal ? valorFinalEfetivo : undefined,
        confirmacaoComercial: editarValorFinal ? ConfirmacaoComercial.NEGOCIAR : undefined,
        descontoFinanceiro: descontoFinanceiro > 0 ? descontoFinanceiro : undefined,

        //////////////////////////////////////////////////////
        // LEGADO
        //////////////////////////////////////////////////////

        caminhoes: parsed.caminhoes,

        //////////////////////////////////////////////////////
        // OBS
        //////////////////////////////////////////////////////

        observacoes,
      };

      let compraSalva: { id: string; numeroFolha?: string | null };
      if (venda.ativa) {
        // Um único comando: o servidor grava compra, venda e títulos juntos, ou nada.
        const vendaInicial = initialSaleTotals(venda);
        const operacao = await durableCreation<{ id: string; compra: { id: string; numeroFolha: string | null }; venda: { id: string; numeroRomaneio: string | null; telefone: string | null } }>("/operacoes/compra-venda", {
          compra: payload,
          venda: {
            clienteId: venda.clienteId,
            dataVenda: dataCompra,
            vencimento: venda.vencimento || undefined,
            placa,
            modeloCaminhao,
            pesoBruto: vendaInicial.pesoBruto,
            pesoDesconto: vendaInicial.pesoDesconto,
            quantidadeFrutas: vendaInicial.frutas,
            precoMelancia: vendaInicial.preco,
            freteTotal: vendaInicial.frete,
            ...(venda.responsabilidade
              ? { responsabilidadeFrete: venda.responsabilidade, ...(venda.responsabilidade === "EMPRESA_COBRA_DO_CLIENTE" && vendaInicial.custoTransportador > 0 ? { custoFreteTransportador: vendaInicial.custoTransportador } : {}) }
              : venda.regraAtual ? { modalidadeVenda: venda.modalidade } : { tipoFrete: venda.tipoFrete, modalidadeVenda: venda.modalidade }),
            icmsOutros: vendaInicial.icms > 0 ? vendaInicial.icms : undefined,
            descontoFinanceiro: vendaInicial.desconto > 0 ? vendaInicial.desconto : undefined,
          },
        });
        compraSalva = operacao.compra;
        const cliente = wizardClients.data?.find((item) => item.id === venda.clienteId);
        setRomaneioVenda(cliente ? {
          documentUrl: `/romaneios/venda/${operacao.venda.id}/pdf`,
          filename: `romaneio-${operacao.venda.id}.pdf`,
          title: `Romaneio de venda ${operacao.venda.numeroRomaneio ?? operacao.venda.id}`,
          destinatarioNome: cliente.nome,
          destinatarioTelefone: operacao.venda.telefone?.trim() || cliente.telefone,
          contexto: "VENDA",
        } : null);
        setVendaGravada(true);
      } else {
        compraSalva = await createCompra(payload);
        setRomaneioVenda(null);
        setVendaGravada(false);
      }
      void queryClient.invalidateQueries();
      setCompraRegistradaId(compraSalva.id);

      setRomaneioSalvo({
        documentUrl: `/romaneios/compra/${compraSalva.id}/pdf`,
        filename: `compra-${compraSalva.numeroFolha ?? compraSalva.id}.pdf`,
        title: `Romaneio de compra ${compraSalva.numeroFolha ?? compraSalva.id}`,
        destinatarioNome: [fornecedor.nome, fornecedor.sobrenome].filter(Boolean).join(" "),
        destinatarioTelefone: fornecedor.telefone,
        contexto: "COMPRA",
      });

      ////////////////////////////////////////////////////////
      // RESET
      ////////////////////////////////////////////////////////
      resetDraftTracking();

      setSafra("");

      setNumeroFolhaManual(false);

      setNumeroFolha("");

      setControleInterno(false);

      setQualidadeFruta("");

      setModeloCaminhao("TRUCK");

      setPlaca("");

      setCargueiro("");

      setMotoristaNome("");

      setMotoristaTelefone("");

      setKgBruto("");

      setQuantidadeFrutas("");

      setTipoDesconto("AUTOMATICO_MODELO");

      setDescontoPercentualAplicado("");

      setDescontoKgManual("");

      setPrecoKg("");

      setDespesas("");

      setIcmsOutros("");

      setEditarValorFinal(false);

      setValorTotalManual("");

      setCaminhoes("1");

      setObservacoes("");
      setVencimentoCompra("");
      setDescontoCompra("");
      setVenda(novaVendaInicial);

      ////////////////////////////////////////////////////////
      // FORNECEDOR / FAZENDA
      ////////////////////////////////////////////////////////
      selecionarFornecedor(null);

      selecionarFazenda(null);

      setMostrarNovaFazenda(false);

      ////////////////////////////////////////////////////////
      // CLOSE
      ////////////////////////////////////////////////////////

      setTimeout(() => {
        handleClose();
      }, 250);
    } catch (error: unknown) {
      setSubmissionError(operationalMessage(error));
      ////////////////////////////////////////////////////////
      // HTTP ERROR
      ////////////////////////////////////////////////////////

      if (isHttpError(error)) {
        console.error("ERRO COMPLETO:", error);
        console.error("RESPONSE:", error.response);
        console.error("DATA:", error.response?.data);
        console.error("STATUS:", error.response?.status);
      } else {
        console.error("ERRO COMPLETO:", error);
      }
    } finally {
      submissionRef.current = false;
      setSubmitting(false);
    }
  }, [
    fornecedor,
    fazenda,
    selecionarFornecedor,
    selecionarFazenda,
    isValid,

    safra,
    dataCompra,
    vencimentoCompra,
    descontoFinanceiro,
    numeroFolhaManual,
    numeroFolha,

    controleInterno,
    qualidadeFruta,

    modeloCaminhao,
    placa,

    cargueiro,
    motoristaNome,
    motoristaTelefone,

    tipoDesconto,
    icmsOutros,

    observacoes,

    parsed,
    valorFinalEfetivo,
    editarValorFinal,

    createCompra,
    handleClose,
    venda,
    parsed,
    queryClient,
  ]);


  ////////////////////////////////////////////////////////////
  // REVISÃO E PENDÊNCIAS (somente exibição; mesmas regras de isValid)
  ////////////////////////////////////////////////////////////

  const moedaRevisao = (valor: number) => (Number.isFinite(valor) ? `R$ ${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—");

  const revisaoCompra = [
    { label: "Fornecedor", value: fornecedor?.nome ?? "—" },
    { label: "Fazenda", value: fazenda?.nome ?? "—" },
    { label: "Data", value: dataCompra ? dataCompra.split("-").reverse().join("/") : "—" },
    { label: "Vencimento da compra", value: vencimentoCompra ? vencimentoCompra.split("-").reverse().join("/") : "Não informado" },
    { label: "Folha", value: numeroFolhaManual ? numeroFolha || "Informar manualmente" : "Automática" },
    { label: "Safra", value: safra || "—" },
    { label: "Qualidade", value: qualidadeFruta || "—" },
    { label: "Controle interno", value: controleInterno ? "Sim" : "Não" },
    { label: "Modelo", value: modeloCaminhao },
    { label: "Placa", value: placa || "—" },
    { label: "Cargueiro", value: cargueiro || "—" },
    { label: "Motorista", value: motoristaNome || "—" },
    { label: "Tel. motorista", value: motoristaTelefone || "—" },
    { label: "Kg bruto", value: formatKgDisplay(parsed.kgBruto) },
    { label: "Frutas", value: Number.isFinite(parsed.quantidadeFrutas) ? parsed.quantidadeFrutas.toLocaleString("pt-BR") : "—" },
    { label: "Desconto", value: tipoDesconto === "PERCENTUAL" ? `${parsed.descontoPercentualAplicado.toLocaleString("pt-BR")}%` : tipoDesconto === "MANUAL_KG" ? formatKgDisplay(parsed.descontoKgManual) : "Automático" },
    { label: "Preço por kg", value: moedaRevisao(parsed.precoKg) },
    { label: "Despesas", value: moedaRevisao(parsed.despesas) },
    { label: "ICMS / outros", value: moedaRevisao(parsed.icmsOutros) },
    ...(editarValorFinal ? [{ label: "Valor negociado (antes do desconto)", value: moedaRevisao(valorFinalEfetivo) }] : []),
    ...(descontoFinanceiro > 0 ? [{ label: "Desconto (R$)", value: moedaRevisao(descontoFinanceiro) }] : []),
    { label: "Observações", value: observacoes || "—" },
    { label: "Valor final", value: moedaRevisao(valorAPagar), strong: true },
  ];

  const pendenciasCompra = [
    { falta: !fornecedor, label: "Fornecedor", step: 1 },
    { falta: !fazenda, label: "Fazenda", step: 1 },
    { falta: !dataCompra, label: "Data da compra", step: 1 },
    { falta: numeroFolhaManual && numeroFolha.length === 0, label: "Número da folha", step: 1 },
    { falta: !placa, label: "Placa", step: 4 },
    { falta: !(parsed.kgBruto > 0), label: "Kg bruto", step: 2 },
    { falta: !(Number.isInteger(parsed.quantidadeFrutas) && parsed.quantidadeFrutas > 0), label: "Quantidade de frutas", step: 2 },
    { falta: !(parsed.precoKg > 0), label: "Preço por kg", step: 2 },
    { falta: !(Number.isFinite(parsed.despesas) && Number.isFinite(parsed.icmsOutros)), label: "Despesas válidas", step: 2 },
    { falta: erroDesconto || !Number.isFinite(descontoFinanceiro), label: "Desconto menor que o valor da compra", step: 1 },
    { falta: editarValorFinal && !(Number.isFinite(valorFinalEfetivo) && valorFinalEfetivo > 0), label: "Valor negociado (antes do desconto)", step: 5 },
    ...initialSalePending(venda, parsed.kgBruto > 0 ? parsed.kgBruto : 0).map((label) => ({ falta: true, label, step: 3 })),
  ].filter((item) => item.falta);

  const totaisVenda = initialSaleTotals(venda);
  const clienteVenda = wizardClients.data?.find((item) => item.id === venda.clienteId);
  const revisaoVenda = [
    { label: "Cliente", value: clienteVenda?.nome ?? "—" },
    { label: "Peso da venda", value: weight(totaisVenda.pesoBruto) },
    { label: "Peso líquido do cliente", value: weight(totaisVenda.pesoLiquido) },
    { label: "Frutas", value: venda.quantidadeFrutas || "—" },
    { label: "Preço de venda por kg", value: money(totaisVenda.preco) },
    { label: "Vencimento", value: venda.vencimento ? venda.vencimento.split("-").reverse().join("/") : "—" },
    ...(venda.regraAtual ? [{ label: "Modalidade", value: venda.modalidade === "VENDA_MAIS_FRETE" ? "+ Frete" : "Colocado" }, { label: totaisVenda.desconto > 0 ? "Valor da venda com desconto" : "Valor da venda", value: money(valorComDesconto(composicaoRegraAtual(venda.modalidade, totaisVenda.mercadoria, totaisVenda.frete, 0).valorVenda, totaisVenda.desconto)) }] : [{ label: "Frete", value: venda.responsabilidade ? rotuloResponsabilidade(venda.responsabilidade) : venda.tipoFrete === "FOB" ? "Cliente (FOB)" : "Empresa (CIF)" }]),
    { label: venda.regraAtual ? "Frete" : "Valor do frete", value: money(totaisVenda.frete) },
    ...(totaisVenda.custoPrevisto > 0 ? [{ label: "Custo previsto de frete da HMN", value: money(totaisVenda.custoPrevisto) }] : []),
    { label: "ICMS / outros da venda", value: money(totaisVenda.icms) },
    ...(totaisVenda.desconto > 0 ? [{ label: "Desconto da venda (R$)", value: money(totaisVenda.desconto) }] : []),
    { label: venda.regraAtual ? "Valor a receber" : "Total da venda", value: money(totaisVenda.total), strong: true },
  ];
  const totalCompraTexto = Number.isFinite(valorAPagar) && valorAPagar > 0 ? money(valorAPagar) : "—";
  const totalVendaTexto = venda.ativa && totaisVenda.total > 0 ? money(totaisVenda.total) : "—";
  // Diferença aritmética entre valores registrados; não é lucro ou margem efetiva.
  const margem = venda.ativa && totaisVenda.total > 0 && valorAPagar > 0 ? previewMoneyDifference(totaisVenda.total, valorAPagar) : null;
  const margemTexto = margem === null ? "—" : money(margem);
  const vendaParcial = margem !== null && totaisVenda.pesoBruto < parsed.kgBruto;
  const contextoDiferenca = vendaParcial ? "Venda parcial: esta diferença compara a venda registrada com a compra da carga inteira, sem rateio de custo. Não representa lucro ou margem efetiva." : "Diferença entre os valores registrados de venda e compra. Não representa lucro líquido; outras despesas podem não estar contempladas.";
  const pendentesDaEtapa = pendenciasCompra.filter((item) => item.step === formStep);
  const irParaEtapa = (step: number) => { setStepBlocked(0); setFormStep(step); };
  const avancar = () => {
    if (pendentesDaEtapa.length) { setStepBlocked(formStep); requestAnimationFrame(() => document.querySelector("[data-wizard] [data-pendencias-etapa]")?.scrollIntoView({ block: "center" })); return; }
    irParaEtapa(Math.min(COMPRA_STEPS.length, formStep + 1));
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      {/* ================= AÇÃO RÁPIDA (abre o modal existente) ================= */}
      <QuickActionTile
        icon={Truck}
        title="Registrar nova carga"
        description="Atualize o fluxo financeiro em tempo real"
        actionLabel="Nova carga"
        onAction={handleOpen}
        footer={<><PendingCreation resource="/compras" /><PendingCreation resource="/operacoes/compra-venda" /></>}
      />

      {romaneioSalvo && (
        <div className="mt-3 min-w-0 space-y-2">
          <p role="status" className="text-sm font-medium text-emerald-700">{vendaGravada ? "Compra e venda registradas. Os romaneios estão disponíveis abaixo." : "Compra registrada. O romaneio está disponível abaixo."}</p>
          {compraRegistradaId && <Link href={`/cargas/${compraRegistradaId}`} className="inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">{vendaGravada ? "Abrir carga" : "Abrir carga e vender parcialmente"}</Link>}
          <p className="text-xs text-slate-600">{vendaGravada ? "A venda ficou vinculada a esta carga; o saldo restante continua disponível para vender." : "A compra já foi confirmada. Cada venda será revisada e registrada separadamente."}</p>
          <RomaneioShareActions key={romaneioSalvo.documentUrl} {...romaneioSalvo} onClose={() => setRomaneioSalvo(null)} />
          {romaneioVenda && <RomaneioShareActions key={romaneioVenda.documentUrl} {...romaneioVenda} onClose={() => setRomaneioVenda(null)} />}
        </div>
      )}

      {/* ================= MODAL ================= */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="
              fixed inset-0 z-50

              bg-black/45
                backdrop-blur-[4px]
                sm:backdrop-blur-[12px]

              flex items-end md:items-center justify-center

              p-2

              sm:p-3
              md:p-4

              overflow-hidden
              overscroll-none
            "
          >
            <motion.div
              ref={dialogRef} role="dialog" aria-modal="true" aria-label="Nova carga" tabIndex={-1}
              initial={{ y: 48, opacity: 0, scale: 0.97 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.98 }}
              transition={{
                type: "spring",
                stiffness: 190,
                damping: 22,
              }}
              onClick={(e) => e.stopPropagation()}
              className="
                group relative overflow-hidden md:overflow-hidden

                w-full
                max-w-[1120px]

                max-h-[calc(100dvh-1rem)]

                sm:max-h-[calc(100dvh-1.5rem)]
                md:max-h-[92dvh]

                rounded-[22px]

                bg-[linear-gradient(180deg,#ffffff,#fbfbfb)]

                border border-[rgba(0,0,0,0.08)]

                shadow-[0_24px_60px_rgba(0,0,0,0.24)]
                sm:shadow-[0_50px_140px_rgba(0,0,0,0.28)]

                flex flex-col

                transition-all duration-300
              "
            >
              <div className="relative z-10 shrink-0 border-b px-4">
                {submissionError && <p role="alert" className="pt-2 text-sm text-red-700">{submissionError}</p>}
                <PendingCreation resource="/compras" />
                <PendingCreation resource="/operacoes/compra-venda" />
              </div>
              {/* ================= CAMADAS VISUAIS ================= */}
              <div className="absolute inset-0 pointer-events-none">
                <div
                  className="
                    absolute inset-0 opacity-[0.025]
                    bg-[radial-gradient(circle,rgba(0,0,0,0.42)_1px,transparent_1px)]
                    bg-[size:22px_22px]
                  "
                />

                <div
                  className="
                    absolute inset-x-0 top-0 h-[1px]
                    bg-gradient-to-r from-transparent via-black/20 to-transparent
                  "
                />

                <div
                  className="
                    hidden sm:block
                    absolute -top-24 right-[-80px]
                    w-[360px] h-[360px]
                    rounded-full
                    bg-[radial-gradient(circle,rgba(4,120,87,0.13),transparent_65%)]
                  "
                />

                <div
                  className="
                    hidden sm:block
                    absolute -bottom-28 left-[-80px]
                    w-[320px] h-[320px]
                    rounded-full
                    bg-[radial-gradient(circle,rgba(16,185,129,0.10),transparent_65%)]
                  "
                />
              </div>

              {/* ================= HEADER ÚNICO ================= */}
              <div
                className="
                  relative z-10
                  shrink-0

                  px-3
                  
                  sm:px-6
                  md:px-8

                  py-3

                  sm:py-5

                  border-b border-[rgba(0,0,0,0.07)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(255,255,255,0.88))]

                  flex items-start justify-between
                  gap-4
                "
              >
                <div className="min-w-0 flex items-start gap-4">
                  <div className="relative mt-[5px] shrink-0">
                    <div className="w-[4px] h-9 rounded-full bg-[color:var(--brand)]" />
                    <div className="absolute inset-0 blur-sm opacity-45 bg-[color:var(--brand)] rounded-full" />
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className="
                          text-[10.5px]
                          uppercase
                          tracking-[0.12em]
                          text-[color:var(--muted-soft)]
                        "
                      >
                        Compras
                      </span>

                      <span
                        className="
                          inline-flex items-center gap-1.5

                          px-2 py-[3px]

                          rounded-full

                          bg-emerald-50
                          border border-emerald-200

                          text-[10.5px]
                          font-semibold
                          uppercase
                          tracking-[0.14em]
                          text-emerald-700
                        "
                      >
                        <span className="w-[5px] h-[5px] rounded-full bg-emerald-500 sm:animate-pulse" />
                        Prévia</span>
                    </div>

                    <h2
                      className="
                        text-[20px]
                        sm:text-[22px]
                        font-semibold
                        tracking-[-0.02em]
                        text-[color:var(--foreground)]
                      "
                    >
                      Nova carga
                    </h2>

                    <p
                      className="
                        hidden sm:block
                        text-[13px]
                        text-[color:var(--muted)]
                        leading-relaxed
                        max-w-[620px]
                      "
                    >
                      Registre a entrada da mercadoria com pesagem, desconto
                      técnico, transporte e cálculo financeiro em tempo real.
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleClose}
                  disabled={creating}
                  className="
                    group/close relative

                    w-11 h-11

                    md:w-10
                    md:h-10

                    flex items-center justify-center

                    rounded-[14px]

                    border border-[rgba(0,0,0,0.08)]
                    bg-[linear-gradient(180deg,#ffffff,#f5f5f5)]

                    text-[color:var(--muted)]

                    transition-all duration-200

                    hover:border-[rgba(0,0,0,0.14)]
                    hover:text-[color:var(--foreground)]
                    hover:shadow-[0_10px_24px_rgba(0,0,0,0.10)]

                    active:scale-[0.94]

                    disabled:opacity-40
                    disabled:cursor-not-allowed
                  "
                >
                  <div
                    className="
                      absolute inset-0 opacity-0 group-hover/close:opacity-100 transition
                      bg-[radial-gradient(circle_at_50%_0%,rgba(0,0,0,0.06),transparent_70%)]
                      rounded-[14px]
                    "
                  />

                  <span
                    className="
                      relative
                      text-[13px]
                      transition-transform duration-200
                      group-hover/close:rotate-90
                    "
                  >
                    ✕
                  </span>
                </button>
              </div>

              {/* ================= BODY ================= */}
              <div data-wizard data-form-step={formStep} data-draft-selection={`${fornecedor?.id??""}:${fazenda?.id??""}`} data-draft-partner={`${fornecedor?.nome??""} · ${fazenda?.nome??""}`}
                className="
                  relative z-10

                  px-3

                  sm:px-6

                  md:px-8

                  py-3

                  sm:py-6

                  flex-1
                  min-h-0
                  overflow-y-auto
                  overscroll-contain
                "
              >
                {/* ETAPAS (mobile/tablet; somente apresentação) */}
                <div className="mb-4">
                  <FormStepper always steps={COMPRA_STEPS} current={formStep} onChange={irParaEtapa} idPrefix="nova-compra" />
                </div>

                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-5">
                <aside aria-label="Resumo da carga" className="hidden h-fit space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-white p-4 lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1 lg:block">
                  <p className="text-[13px] font-semibold">Resumo da carga</p>
                  <SummaryPair label="Fornecedor" value={fornecedor?.nome ?? "—"} />
                  <SummaryPair label="Fazenda" value={fazenda?.nome ?? "—"} />
                  <SummaryPair label="Kg líquido" value={weight(calculo.kgLiquido)} />
                  <SummaryPair label="Compra" value={totalCompraTexto} tone="accent" />
                  <SummaryPair label="Cliente" value={venda.ativa ? clienteVenda?.nome ?? "—" : "Sem venda"} />
                  <SummaryPair label="Venda" value={totalVendaTexto} tone="brand" />
                  <SummaryPair label="Diferença comercial (venda − compra)" value={margemTexto} />
                  {venda.ativa && <p className="text-xs text-[color:var(--muted)]">{contextoDiferenca}</p>}
                </aside>
                <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
                  {/* ================= FORNECEDOR ================= */}
                  <section data-step="1"
                    className="
    relative overflow-visible

    rounded-none
    sm:rounded-[16px]

    border-0
    sm:border sm:border-[rgba(0,0,0,0.07)]

    bg-transparent
    sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

    p-0
    sm:p-3

    shadow-none
    sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
  "
                  >
                    <div className="absolute inset-0 pointer-events-none hidden sm:block">
                      <div
                        className="
        absolute inset-0 opacity-0 group-hover:opacity-100 transition
        bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.07),transparent_60%)]
      "
                      />
                    </div>

                    <div className="relative z-10 space-y-4">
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
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="w-[3px] h-4 rounded-full bg-[color:var(--brand)]" />

                            <label className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                              Fornecedor
                            </label>
                          </div>

                          <p className="text-[12px] text-[color:var(--muted)]">
                            Selecione o fornecedor e a fazenda antes de
                            registrar a entrada da carga.
                          </p>
                        </div>

                        {!fornecedor && (
                          <span
                            className="
            shrink-0

            px-2.5 py-1

            rounded-full

            bg-red-50
            border border-red-100

            text-[11px]
            font-medium
            text-red-600
          "
                          >
                            obrigatório
                          </span>
                        )}
                      </div>

                      <div
                        className="
        relative

        rounded-[14px]

        border border-[color:var(--border-soft)]
        bg-[color:var(--surface-100)]

        px-4 py-3

        transition-all duration-200

        hover:border-[color:var(--border-strong)]

        focus-within:border-[color:var(--brand)]
        focus-within:shadow-[0_0_0_2px_var(--brand-soft)]
      "
                      >
                        <div
                          className="
          absolute inset-0 opacity-0 hover:opacity-100 transition pointer-events-none
          bg-[radial-gradient(circle_at_50%_0%,rgba(4,120,87,0.07),transparent_70%)]
          rounded-[14px]
        "
                        />

                        <div className="relative z-10">
                          <FornecedorSelect
                            fornecedorSelecionadoId={fornecedor?.id}
                            onSelectFornecedor={(novoFornecedor) => {
                              selecionarFornecedor(novoFornecedor);

                              limparFazenda();
                            }}
                          />

                          {fornecedor && (
                            <div
                              className="
              mt-3

              rounded-[12px]

              border
              border-[color:var(--border-soft)]

              bg-white

              px-3
              py-3
            "
                            >
                              <p
                                className="
                text-[12px]
                font-medium

                text-[color:var(--foreground)]
              "
                              >
                                {fornecedor.nome} {fornecedor.sobrenome ?? ""}
                              </p>

                              <p
                                className="
                text-[11px]

                text-[color:var(--muted)]
              "
                              >
                                {fornecedor.telefone ?? "Sem telefone"}
                              </p>

                              {fazenda && (
                                <p
                                  className="
                  mt-1

                  text-[11px]
                  font-medium

                  text-emerald-600
                "
                                >
                                  Fazenda: {fazenda.nome}
                                </p>
                              )}
                            </div>
                          )}

                          {fornecedor && (
                            <div className="mt-4">
                              <FazendaSelect
                                fornecedorId={fornecedor.id}
                                fazendaSelecionadaId={fazenda?.id}
                                onSelectFazenda={(novaFazenda) => {
                                  selecionarFazenda(novaFazenda);
                                }}
                              />

                              {!mostrarNovaFazenda && (
                                <button
                                  type="button"
                                  onClick={() => setMostrarNovaFazenda(true)}
                                  className="
                  mt-3

                  text-[12px]
                  font-medium

                  text-[color:var(--brand)]

                  hover:underline
                "
                                >
                                  + Nova fazenda
                                </button>
                              )}

                              {mostrarNovaFazenda && (
                                <div
                                  className="
                  mt-3

                  rounded-[12px]

                  border border-[color:var(--border-soft)]

                  bg-[color:var(--surface-100)]

                  p-4
                "
                                >
                                  <FazendaForm
                                    loading={creatingFazenda}
                                    onSubmit={async (data) => {
                                      const novaFazenda = await createFazenda({
                                        fornecedorId: fornecedor.id,

                                        payload: data,
                                      });

                                      selecionarFazenda(novaFazenda);

                                      setMostrarNovaFazenda(false);
                                    }}
                                  />

                                  <button
                                    type="button"
                                    onClick={() => setMostrarNovaFazenda(false)}
                                    className="
                    mt-3

                    text-[12px]

                    text-[color:var(--muted)]

                    hover:underline
                  "
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* ================= INPUTS ================= */}
                  <div className="space-y-5">
                    {/* ===================================================== */}
                    {/* IDENTIFICAÇÃO */}
                    {/* ===================================================== */}

                    <div data-step="1"
                      className="
                        relative overflow-visible

                        rounded-none
                        sm:rounded-[16px]

                        border-0
                        sm:border sm:border-[rgba(0,0,0,0.07)]

                        bg-transparent
                        sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                        p-0
                        sm:p-3

                        shadow-none
                        sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
                      "
                    >
                      {/* CAMADA VISUAL */}
                      <div className="absolute inset-0 pointer-events-none hidden sm:block">
                        <div
                          className="
                            absolute inset-0 opacity-0 transition-opacity duration-300
                            group-hover:opacity-100

                            bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.06),transparent_60%)]
                          "
                        />

                        <div
                          className="
                            absolute inset-x-0 top-0 h-[1px]

                            bg-gradient-to-r
                            from-transparent
                            via-black/10
                            to-transparent
                          "
                        />
                      </div>

                      <div className="relative z-10 space-y-3">
                        <div
                          className="
    flex

    flex-col

    md:flex-row

    md:items-start

    justify-between

    gap-3
  "
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <div className="w-[3px] h-4 rounded-full bg-[color:var(--brand)]" />

                              <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                                Identificação da compra
                              </p>
                            </div>

                            <p className="text-[12px] leading-relaxed text-[color:var(--muted)]"></p>
                          </div>

                          <div
                            className="
                              shrink-0

                              flex items-center gap-2

                              px-2 py-[4px]

                              rounded-full

                              bg-emerald-50
                              border border-emerald-200

                              text-[11px]
                              font-medium
                              text-emerald-600
                            "
                          >
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 sm:animate-pulse" />

                            <span>Prévia</span>
                          </div>
                        </div>

                        <div
                          className="
    grid

    grid-cols-1

    sm:grid-cols-2 xl:grid-cols-5

    gap-4
  "
                        >
                          <Input
                            label="Safra"
                            value={safra}
                            onChange={(value) => {
                              const uf = value
                                .replace(/[^a-zA-Z]/g, "")
                                .toUpperCase()
                                .slice(0, 2);

                              setSafra(uf);
                            }}
                          />

                          <Input
                            label="Data da compra"
                            value={dataCompra}
                            onChange={setDataCompra}
                            type="date"
                          />
                          <Input label="Vencimento da compra (opcional)" value={vencimentoCompra}
                            onChange={setVencimentoCompra} type="date" />
                          <Input label="Desconto (R$)" value={descontoCompra} onChange={setDescontoCompra} />

                          <div className="space-y-3">
                            <div
                              className="
                                flex items-center

                                rounded-[14px]

                                border border-[color:var(--border-soft)]

                                bg-white

                                px-4
                              "
                            >
                              <div className="flex flex-col gap-2 py-3">
                                <label
                                  className="
                                    flex items-center gap-3

                                    text-[13px]
                                    font-medium

                                    text-[color:var(--foreground)]
                                  "
                                >
                                  <input
                                    type="radio"
                                    checked={!numeroFolhaManual}
                                    onChange={() => setNumeroFolhaManual(false)}
                                    className="
                                      h-4
                                      w-4
                                    "
                                  />
                                  Gerar automaticamente
                                </label>

                                <label
                                  className="
                                    flex items-center gap-3

                                    text-[13px]
                                    font-medium

                                    text-[color:var(--foreground)]
                                  "
                                >
                                  <input
                                    type="radio"
                                    checked={numeroFolhaManual}
                                    onChange={() => setNumeroFolhaManual(true)}
                                    className="
                                      h-4
                                      w-4
                                    "
                                  />
                                  Informar manualmente
                                </label>
                              </div>
                            </div>

                            {numeroFolhaManual && (
                              <Input
                                label="Número da folha"
                                value={numeroFolha}
                                onChange={setNumeroFolha}
                                numericOnly
                              />
                            )}
                          </div>

                          <div
                            className="
    flex items-center

    rounded-[14px]

    border border-[color:var(--border-soft)]

    bg-white

    px-4
  "
                          >
                            <label
                              className="
      flex items-center gap-3

      text-[13px]
      font-medium

      text-[color:var(--foreground)]
    "
                            >
                              <input
                                type="checkbox"
                                checked={controleInterno}
                                onChange={(e) =>
                                  setControleInterno(e.target.checked)
                                }
                                className="
        h-4
        w-4
      "
                              />
                              Controle interno
                            </label>
                          </div>

                          <div className="relative">
                            <label
                              className="
        absolute left-3 top-[8px]

        text-[11px]
        tracking-[0.16em]
        uppercase

        text-[color:var(--muted-soft)]

        pointer-events-none
      "
                            >
                              Qualidade da fruta
                            </label>

                            <select
                              value={qualidadeFruta}
                              onChange={(e) =>
                                setQualidadeFruta(
                                  e.target.value as
                                    | "GRAUDA"
                                    | "MEDIA"
                                    | "MIUDA"
                                    | "",
                                )
                              }
                              className="
        w-full

        h-[52px]

        rounded-[14px]

        border border-[color:var(--border-soft)]

        bg-white

        px-3
        pt-4

        text-[13px]

        outline-none
      "
                            >
                              <option value="">Selecionar</option>
                              <option value="GRAUDA">Graúda</option>
                              <option value="MEDIA">Média</option>
                              <option value="MIUDA">Miúda</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ===================================================== */}
                    {/* TRANSPORTE */}
                    {/* ===================================================== */}

                    <div data-step="4"
                      className="
                        relative overflow-hidden

                        rounded-none
                        sm:rounded-[16px]

                        border-0
                        sm:border sm:border-[rgba(0,0,0,0.07)]

                        bg-transparent
                        sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                        p-0
                        sm:p-3

                        shadow-none
                        sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
                      "
                    >
                      {/* CAMADA VISUAL */}
                      <div className="absolute inset-0 pointer-events-none hidden sm:block">
                        <div
                          className="
                            absolute inset-0 opacity-0 transition-opacity duration-300
                            group-hover:opacity-100

                            bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.06),transparent_60%)]
                          "
                        />
                      </div>

                      <div className="relative z-10 space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="w-[3px] h-4 rounded-full bg-emerald-500" />

                            <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                              Transporte
                            </p>
                          </div>

                          <p className="text-[12px] leading-relaxed text-[color:var(--muted)]">
                            Controle do caminhão responsável pela coleta e
                            movimentação da carga.
                          </p>
                        </div>

                        <div
                          className="
    grid

    grid-cols-1

    sm:grid-cols-2 xl:grid-cols-5

    gap-3
  "
                        >
                          <Input
                            label="ICMS / Outros (descontado da compra)"
                            value={icmsOutros}
                            onChange={setIcmsOutros}
                          />
                          {/* PLACA */}
                          <Input
                            label="Placa"
                            value={placa}
                            onChange={(value) => setPlaca(value.toUpperCase())}
                          />

                          {/* CARGUEIRO */}
                          <Input
                            label="Cargueiro"
                            value={cargueiro}
                            onChange={setCargueiro}
                          />

                          {/* MOTORISTA */}
                          <Input
                            label="Motorista"
                            value={motoristaNome}
                            onChange={setMotoristaNome}
                          />

                          {/* TELEFONE */}
                          <Input
                            label="Telefone motorista"
                            value={motoristaTelefone}
                            onChange={setMotoristaTelefone}
                          />
                        </div>
                      </div>
                    </div>

                    {/* ===================================================== */}
                    {/* PESAGEM */}
                    {/* ===================================================== */}

                    <div data-step="2" className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-3">
                      <Segmented<ModeloCaminhao> label="Tipo de veículo" value={modeloCaminhao} onChange={setModeloCaminhao}
                        options={[{ value: "TRUCK", label: "Truck" }, { value: "BITRUCK", label: "Bitruck" }, { value: "CARRETA", label: "Carreta" }]} />
                    </div>
                    <div data-step="2"
                      className="
                        relative overflow-hidden

                        rounded-none
                        sm:rounded-[16px]

                        border-0
                        sm:border sm:border-[rgba(0,0,0,0.07)]

                        bg-transparent
                        sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                        p-0
                        sm:p-3

                        shadow-none
                        sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
                      "
                    >
                      <div className="relative z-10 space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="w-[3px] h-4 rounded-full bg-amber-500" />

                            <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                              Pesagem e carga
                            </p>
                          </div>

                          <p className="text-[12px] leading-relaxed text-[color:var(--muted)]">
                            Cálculos automáticos.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                          <Input
                            label="KG Bruto"
                            value={kgBruto}
                            onChange={setKgBruto}
                          />
                                                    {kgBruto.trim() && !Number.isFinite(parsed.kgBruto) && <p role="alert" className="text-sm text-red-700">Peso inválido. Exemplo: 1.000,75 kg.</p>}
                          </div>

                          <Input
                            label="Qtd. Frutas"
                            value={quantidadeFrutas}
                            onChange={setQuantidadeFrutas}
                          />

                          <Input
                            label="Média fruta"
                            value={
                              calculo.mediaFruta > 0
                                ? calculo.mediaFruta.toFixed(1)
                                : ""
                            }
                            disabled
                          />
                        </div>
                      </div>
                    </div>

                    {/* ===================================================== */}
                    {/* DESCONTO */}
                    {/* ===================================================== */}

                    <div data-step="2"
                      className="
                        relative overflow-hidden

                        rounded-none
                        sm:rounded-[16px]

                        border-0
                        sm:border sm:border-[rgba(0,0,0,0.07)]

                        bg-transparent
                        sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                        p-0
                        sm:p-3

                        shadow-none
                        sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
                      "
                    >
                      <div className="relative z-10 space-y-3">
                        <div className="flex flex-col md:flex-row justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <div className="w-[3px] h-4 rounded-full bg-rose-500" />

                              <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                                Política de desconto
                              </p>
                            </div>

                            <p className="text-[12px] leading-relaxed text-[color:var(--muted)]">
                              Defina como o desconto técnico será aplicado na
                              carga desta operação.
                            </p>
                          </div>

                          <span
                            className="
                              shrink-0

                              px-2 py-[4px]

                              rounded-full

                              bg-emerald-50
                              border border-emerald-200

                              text-[11px]
                              font-semibold
                              text-emerald-600
                            "
                          >
                            fornecedor: {descontoFornecedor}%
                          </span>
                        </div>

                        {/* TIPO */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <button
                            type="button"
                            onClick={() => setTipoDesconto("AUTOMATICO_MODELO")}
                            className={`
                              group relative overflow-hidden

                              h-[48px]

                              rounded-[14px]

                              border

                              transition-all duration-300

                              ${
                                tipoDesconto === "AUTOMATICO_MODELO"
                                  ? `
                                    border-emerald-500
                                    bg-emerald-500/10
                                    text-emerald-700
                                    shadow-[0_10px_30px_rgba(16,185,129,0.18)]
                                  `
                                  : `
                                    border-[color:var(--border-soft)]
                                    bg-[linear-gradient(180deg,#ffffff,#fafafa)]
                                    text-[color:var(--muted)]
                                  `
                              }
                            `}
                          >
                            <div
                              className="
                                absolute inset-0 opacity-0 group-hover:opacity-100 transition

                                bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.08),transparent_70%)]
                              "
                            />

                            <div className="relative z-10 flex flex-col items-center justify-center">
                              <span className="text-[11px] font-semibold">
                                Automático
                              </span>

                              <span className="text-[11px] opacity-70">
                                modelo do caminhão
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setTipoDesconto("PERCENTUAL")}
                            className={`
                              group relative overflow-hidden

                              h-[48px]

                              rounded-[14px]

                              border

                              transition-all duration-300

                              ${
                                tipoDesconto === "PERCENTUAL"
                                  ? `
                                    border-amber-500
                                    bg-amber-500/10
                                    text-amber-700
                                    shadow-[0_10px_30px_rgba(245,158,11,0.18)]
                                  `
                                  : `
                                    border-[color:var(--border-soft)]
                                    bg-[linear-gradient(180deg,#ffffff,#fafafa)]
                                    text-[color:var(--muted)]
                                  `
                              }
                            `}
                          >
                            <div
                              className="
                                absolute inset-0 opacity-0 group-hover:opacity-100 transition

                                bg-[radial-gradient(circle_at_50%_0%,rgba(245,158,11,0.08),transparent_70%)]
                              "
                            />

                            <div className="relative z-10 flex flex-col items-center justify-center">
                              <span className="text-[11px] font-semibold">
                                Percentual
                              </span>

                              <span className="text-[11px] opacity-70">
                                manual %
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setTipoDesconto("MANUAL_KG")}
                            className={`
                              group relative overflow-hidden

                              h-[48px]

                              rounded-[14px]

                              border

                              transition-all duration-300

                              ${
                                tipoDesconto === "MANUAL_KG"
                                  ? `
                                    border-rose-500
                                    bg-rose-500/10
                                    text-rose-700
                                    shadow-[0_10px_30px_rgba(244,63,94,0.18)]
                                  `
                                  : `
                                    border-[color:var(--border-soft)]
                                    bg-[linear-gradient(180deg,#ffffff,#fafafa)]
                                    text-[color:var(--muted)]
                                  `
                              }
                            `}
                          >
                            <div
                              className="
                                absolute inset-0 opacity-0 group-hover:opacity-100 transition

                                bg-[radial-gradient(circle_at_50%_0%,rgba(244,63,94,0.08),transparent_70%)]
                              "
                            />

                            <div className="relative z-10 flex flex-col items-center justify-center">
                              <span className="text-[11px] font-semibold">
                                Manual KG
                              </span>

                              <span className="text-[11px] opacity-70">
                                desconto fixo
                              </span>
                            </div>
                          </button>
                        </div>

                        {/* INPUTS */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {tipoDesconto === "PERCENTUAL" && (
                            <Input
                              label="Desconto percentual"
                              value={descontoPercentualAplicado}
                              onChange={setDescontoPercentualAplicado}
                            />
                          )}

                          {tipoDesconto === "MANUAL_KG" && (
                            <Input
                              label="Desconto KG"
                              value={descontoKgManual}
                              onChange={setDescontoKgManual}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ===================================================== */}
                    {/* FINANCEIRO */}
                    {/* ===================================================== */}

                    <div data-step="2"
                      className="
                        relative overflow-hidden

                        rounded-none
                        sm:rounded-[16px]

                        border-0
                        sm:border sm:border-[rgba(0,0,0,0.07)]

                        bg-transparent
                        sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                        p-0
                        sm:p-3

                        shadow-none
                        sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
                      "
                    >
                      <div className="relative z-10 space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="w-[3px] h-4 rounded-full bg-emerald-500" />

                            <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                              Financeiro
                            </p>
                          </div>

                          <p className="text-[12px] leading-relaxed text-[color:var(--muted)]"></p>
                        </div>

                        <div
                          className="
    grid

    grid-cols-1

    md:grid-cols-[260px_260px]

    gap-4
  "
                        >
                          <Input
                            label="Preço por KG"
                            value={precoKg}
                            onChange={setPrecoKg}
                          />

                          <Input
                            label="Despesas"
                            value={despesas}
                            onChange={setDespesas}
                          />

                        </div>
                      </div>
                    </div>

                    {/* ===================================================== */}
                    {/* OBSERVAÇÕES */}
                    {/* ===================================================== */}

                    <div data-step="2"
                      className="
                        relative overflow-hidden

                        rounded-none
                        sm:rounded-[16px]

                        border-0
                        sm:border sm:border-[rgba(0,0,0,0.07)]

                        bg-transparent
                        sm:bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                        p-0
                        sm:p-3

                        shadow-none
                        sm:shadow-[0_12px_34px_rgba(0,0,0,0.045)]
                      "
                    >
                      <div className="relative z-10 space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="w-[3px] h-4 rounded-full bg-slate-500" />

                            <label className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                              Observações
                            </label>
                          </div>

                          <p className="text-[12px] leading-relaxed text-[color:var(--muted)]">
                            Informações adicionais da negociação, qualidade da
                            fruta ou carregamento.
                          </p>
                        </div>

                        <textarea
                          value={observacoes}
                          onChange={(e) => setObservacoes(e.target.value)}
                          className="
                            w-full min-h-[60px]

                            px-4 py-3

                            rounded-[10px]

                            border border-[color:var(--border-soft)]

                            bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                            text-[13px]
                            leading-relaxed

                            resize-none

                            transition-all duration-200

                            hover:border-[color:var(--border-strong)]

                            focus:border-[color:var(--brand)]
                            focus:shadow-[0_0_0_2px_var(--brand-soft)]

                            outline-none
                          "
                        />
                      </div>
                    </div>
                  </div>
                  {/* ================= RESULTADO ================= */}
                  {/* ================= PESO LÍQUIDO NA PESAGEM ================= */}
                  <dl data-step="2" className="grid grid-cols-2 gap-3 rounded-2xl bg-[color:var(--surface-100)] p-3 text-[13px]">
                    <div><dt className="text-[color:var(--muted)]">Peso líquido da compra</dt><dd className="font-semibold">{weight(calculo.kgLiquido)}</dd></div>
                    <div><dt className="text-[color:var(--muted)]">Total da compra</dt><dd className="font-semibold">{totalCompraTexto}</dd></div>
                  </dl>
                  <VendaInicialStep draft={venda} onChange={patchVenda} compraKgBruto={parsed.kgBruto > 0 ? parsed.kgBruto : 0} compraFrutas={parsed.quantidadeFrutas > 0 ? parsed.quantidadeFrutas : 0} />
                  <section data-step="4" aria-label="Frete" className="space-y-3 rounded-2xl border border-[color:var(--border-soft)] bg-white p-3">
                    {venda.ativa ? (
                      <>
                        {!venda.responsabilidade && !venda.regraAtual && <>
                        <Segmented label="Frete por conta do" value={venda.tipoFrete} onChange={(tipoFrete) => patchVenda({ tipoFrete })}
                          options={[{ value: "FOB", label: "Cliente (FOB)" }, { value: "CIF", label: "Empresa (CIF)" }]} />
                        <WizardField label="Valor do frete da venda" unit="R$" value={venda.frete} onChange={(frete) => patchVenda({ frete })} hint="Descontado do total da venda." />
                        </>}
                        <WizardField label="ICMS / outros da venda" unit="R$" value={venda.icms} onChange={(icms) => patchVenda({ icms })} hint="Opcional. Descontado do total da venda. O ICMS da compra fica no campo acima." />
                      </>
                    ) : (
                      <p className="text-[13px] text-[color:var(--muted)]">O frete é informado junto com a venda. Sem venda, registre só o transporte abaixo.</p>
                    )}
                  </section>

                  <div data-step="5" className="space-y-3">
                    {/* HEADER */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <div className="w-[3px] h-4 rounded-full bg-emerald-500" />

                          <p className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-soft)]">
                            Resultado operacional
                          </p>
                        </div>

                        <p className="text-[12px] leading-relaxed text-[color:var(--muted)]">
                          Resultados e cálculos de forma automática.
                        </p>
                      </div>

                      <div
                        className="
                          hidden md:flex items-center gap-2

                          px-3 py-1.5

                          rounded-full

                          bg-emerald-50
                          border border-emerald-200

                          text-[11px]
                          font-medium
                          text-emerald-700
                        "
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 sm:animate-pulse" />

                        <span>cálculo em tempo real</span>
                      </div>
                    </div>

                    {/* GRID */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* =============================================== */}
                      {/* KPIS */}
                      {/* =============================================== */}

                      <div className="xl:col-span-8">
                        <div
                          className="
    grid
    grid-cols-1
    sm:grid-cols-3

    gap-3
    sm:gap-5

    px-0
    sm:px-2
  "
                        >
                          <Result
                            label="KG desconto"
                            value={calculo.descontoKgCalculado}
                          />

                          <Result
                            label="KG líquido"
                            value={calculo.kgLiquido}
                          />

                          <Result
                            label="Média fruta"
                            value={calculo.mediaFruta}
                          />
                        </div>
                      </div>

                      {/* =============================================== */}
                      {/* TOTAL */}
                      {/* =============================================== */}

                      <div className="xl:col-span-4">
                        <div
                          className={`
                            group relative overflow-hidden

                            min-h-[176px]
                            sm:min-h-[220px]

                            md:min-h-[160px]

                            flex flex-col justify-between

                            rounded-[20px]

                            border

                            p-2.5
                            sm:p-3

                            transition-all duration-500

                            ${
                              valorFinalEfetivo > 0
                                ? `
                                  bg-[linear-gradient(145deg,#064e3b,#059669,#10b981)]
                                  border-emerald-600

                                  shadow-[0_18px_44px_rgba(16,185,129,0.22)]
                                  sm:shadow-[0_30px_90px_rgba(16,185,129,0.28)]
                                `
                                : `
                                  bg-[linear-gradient(180deg,#ffffff,#f7f7f7)]
                                  border-[color:var(--border-soft)]

                                  shadow-[0_10px_28px_rgba(0,0,0,0.04)]
                                  sm:shadow-[0_18px_50px_rgba(0,0,0,0.05)]
                                `
                            }

                            hover:-translate-y-[2px]
                            sm:hover:shadow-[0_38px_100px_rgba(0,0,0,0.12)]
                          `}
                        >
                          {/* =========================================== */}
                          {/* GLOW */}
                          {/* =========================================== */}

                          <div className="absolute inset-0 pointer-events-none hidden sm:block">
                            <div
                              className="
                                absolute inset-0 opacity-0 group-hover:opacity-100 transition duration-500

                                bg-[radial-gradient(circle_at_75%_10%,rgba(255,255,255,0.22),transparent_60%)]
                              "
                            />

                            <div
                              className={`
                                absolute top-0 left-0 w-full h-[1px]

                                ${
                                  valorFinalEfetivo > 0
                                    ? "bg-white/20"
                                    : "bg-black/5"
                                }
                              `}
                            />

                            <div
                              className={`
                                absolute bottom-0 left-0 h-[3px] w-full

                                ${
                                  valorFinalEfetivo > 0
                                    ? "bg-white/25"
                                    : "bg-transparent"
                                }
                              `}
                            />
                          </div>

                          {/* =========================================== */}
                          {/* HEADER */}
                          {/* =========================================== */}

                          <div className="relative z-10 flex items-start justify-between gap-4">
                            <div className="space-y-2">
                              <div
                                className={`
                                  inline-flex items-center gap-2

                                  px-2.5 py-1

                                  rounded-full

                                  border

                                  ${
                                    valorFinalEfetivo > 0
                                      ? "bg-white/10 border-white/15 text-white/80"
                                      : "bg-emerald-50 border-emerald-200 text-emerald-700"
                                  }
                                `}
                              >
                                <div
                                  className={`
                                    w-1.5 h-1.5 rounded-full

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "bg-white"
                                        : "bg-emerald-500"
                                    }
                                  `}
                                />

                                <span className="text-[11px] font-medium uppercase tracking-[0.18em]">
                                  fechamento
                                </span>
                              </div>

                              <div>
                                <p
                                  className={`
                                    text-[11px]
                                    uppercase
                                    tracking-[0.12em]

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "text-white/65"
                                        : "text-[color:var(--muted-soft)]"
                                    }
                                  `}
                                >
                                  Valor total
                                </p>

                                <p
                                  className={`
                                    mt-2

                                    text-[24px]
                                    sm:text-[28px]

                                    leading-none
                                    font-semibold
                                    tracking-[-0.04em]

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "text-white"
                                        : "text-[color:var(--foreground)]"
                                    }
                                  `}
                                >
                                  {(Number.isFinite(valorAPagar) ? valorAPagar : 0).toLocaleString("pt-BR", {
                                    style: "currency",
                                    currency: "BRL",
                                  })}
                                </p>
                              </div>
                            </div>

                            {/* BADGE */}
                            <div
                              className={`
                                shrink-0

                                flex flex-col items-end

                                ${
                                  valorFinalEfetivo > 0
                                    ? "text-white/70"
                                    : "text-[color:var(--muted)]"
                                }
                              `}
                            >
                              <span className="text-[11px] uppercase tracking-[0.12em]">
                                líquido
                              </span>

                              <span className="text-[12px] font-semibold mt-1">
                                operacional
                              </span>
                            </div>
                          </div>

                          {/* =========================================== */}
                          {/* DETALHAMENTO */}
                          {/* =========================================== */}

                          <div className="relative z-10 mt-6 space-y-3">
                            {/* ===================================================== */}
                            {/* EDITAR VALOR FINAL */}
                            {/* ===================================================== */}

                            <div className="space-y-3">
                              <button
                                type="button"
                                onClick={() => {
                                  //////////////////////////////////////////////////////
                                  // TOGGLE
                                  //////////////////////////////////////////////////////

                                  const next = !editarValorFinal;

                                  setEditarValorFinal(next);

                                  //////////////////////////////////////////////////////
                                  // PREENCHE AUTOMÁTICO
                                  //////////////////////////////////////////////////////

                                  if (next) {
                                    setValorTotalManual(
                                      calculo.valorTotal
                                        .toFixed(2)
                                        .replace(".", ","),
                                    );
                                  }
                                }}
                                className={`
      w-full

      h-[42px]

      rounded-[12px]

      border

      text-[12px]
      font-semibold

      transition-all duration-300

      ${
        editarValorFinal
          ? `
            border-amber-400
            bg-amber-500/10
            text-amber-700
          `
          : `
            border-white/10
            bg-white/5
            text-white/80
          `
      }
    `}
                              >
                                {editarValorFinal
                                  ? "Valor manual ativo"
                                  : "Editar valor final"}
                              </button>

                              {editarValorFinal && (
                                <Input
                                  label="Valor negociado (antes do desconto)"
                                  value={valorTotalManual}
                                  onChange={setValorTotalManual}
                                />
                              )}
                            </div>
                            <div
                              className={`
                                flex items-center justify-between

                                text-[12px]

                                ${
                                  valorFinalEfetivo > 0
                                    ? "text-white/85"
                                    : "text-[color:var(--foreground)]"
                                }
                              `}
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  className={`
                                    w-2 h-2 rounded-full

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "bg-white/70"
                                        : "bg-emerald-500"
                                    }
                                  `}
                                />

                                <span className="opacity-80">Total bruto</span>
                              </div>

                              <span className="font-semibold">
                                {(Number.isFinite(calculo.totalBruto) ? calculo.totalBruto : 0).toLocaleString("pt-BR", {
                                  style: "currency",
                                  currency: "BRL",
                                })}
                              </span>
                            </div>

                            <div
                              className={`
                                flex items-center justify-between

                                text-[12px]

                                ${
                                  valorFinalEfetivo > 0
                                    ? "text-white/85"
                                    : "text-[color:var(--foreground)]"
                                }
                              `}
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  className={`
                                    w-2 h-2 rounded-full

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "bg-white/50"
                                        : "bg-amber-500"
                                    }
                                  `}
                                />

                                <span className="opacity-80">
                                  Despesas operacionais
                                </span>
                              </div>

                              <span className="font-semibold">
                                {parsed.despesas.toLocaleString("pt-BR", {
                                  style: "currency",
                                  currency: "BRL",
                                })}
                              </span>
                            </div>

                            <div
                              className={`
                                mt-4 pt-4

                                border-t

                                ${
                                  valorFinalEfetivo > 0
                                    ? "border-white/15"
                                    : "border-[color:var(--border-soft)]"
                                }
                              `}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className={`
                                    text-[11px]
                                    uppercase
                                    tracking-[0.12em]

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "text-white/65"
                                        : "text-[color:var(--muted-soft)]"
                                    }
                                  `}
                                >
                                  Resultado final
                                </span>

                                <span
                                  className={`
                                    text-[15px]
                                    font-semibold

                                    ${
                                      valorFinalEfetivo > 0
                                        ? "text-white"
                                        : "text-emerald-600"
                                    }
                                  `}
                                >
                                  operação consolidada
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  {/* ================= AÇÃO ================= */}
                  <section data-step="5" data-step-review aria-label="Revisão da compra" className="space-y-2 rounded-[16px] border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
                    <h3 className="text-[15px] font-semibold">Revisão da compra</h3>
                    <ReviewList rows={revisaoCompra} />
                    {venda.ativa && (
                      <>
                        <h3 className="pt-2 text-[15px] font-semibold">Venda e frete</h3>
                        <ReviewList rows={[...revisaoVenda, { label: "Diferença comercial (venda − compra)", value: margemTexto, strong: true }]} />
                        <p className="text-[12px] text-[color:var(--muted)]">{contextoDiferenca}</p>
                      </>
                    )}
                    <PendingFields items={pendenciasCompra} onGo={irParaEtapa} />
                  </section>

                  {/* RODAPÉ DE ETAPAS (mobile/tablet) */}
                </div>
                </div>
                  {stepBlocked === formStep && pendentesDaEtapa.length > 0 && formStep < COMPRA_STEPS.length && (
                    <div data-pendencias-etapa><PendingFields items={pendentesDaEtapa} onGo={irParaEtapa} /></div>
                  )}
                  <FormStepFooter action={<button type="button" onClick={handleSubmit} disabled={
                            creating || pendenciasCompra.length > 0 || !isValid || !fornecedor || !fazenda
                          } className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{creating ? "Salvando carga..." : "Salvar carga"}</button>}
                    always
                    inModal
                    current={formStep}
                    total={COMPRA_STEPS.length}
                    onBack={() => irParaEtapa(Math.max(1, formStep - 1))}
                    onNext={avancar}
                    summary={
                      <div className="grid grid-cols-3 gap-3 lg:hidden">
                        {venda.ativa && <p className="col-span-3 text-[11px] leading-snug text-[color:var(--muted)]">{contextoDiferenca}</p>}
                        {margem === null ? <SummaryPair label="Kg líquido" value={weight(calculo.kgLiquido)} /> : <SummaryPair label="Diferença comercial" value={margemTexto} />}
                        <SummaryPair label="Compra" value={totalCompraTexto} tone="accent" />
                        <SummaryPair label="Venda" value={totalVendaTexto} tone="brand" />
                      </div>
                    }
                  />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ========================================================= */
/* FORMAT */
/* ========================================================= */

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

function formatDecimalBR(value: string): string {
  if (!value) {
    return "";
  }

  const normalized = value.replace(",", ".");

  const numeric = Number(normalized);

  if (Number.isNaN(numeric)) {
    return value;
  }

  return numeric.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

/* ========================================================= */
/* INPUT */
/* ========================================================= */

function Input({
  label,
  value,
  onChange,
  placeholder,
  disabled,
  type = "text",
  numericOnly = false,
}: {
  label: string;

  value: string;

  onChange?: (value: string) => void;

  placeholder?: string;

  disabled?: boolean;

  type?: "text" | "date";

  numericOnly?: boolean;
}) {
  ////////////////////////////////////////////////////////////
  // STATES
  ////////////////////////////////////////////////////////////

  const hasValue = value !== "";

  ////////////////////////////////////////////////////////////
  // FIELD TYPE
  ////////////////////////////////////////////////////////////

  const normalizedLabel = label.toLowerCase();

  const isMoneyField =
    normalizedLabel.includes("valor") ||
    normalizedLabel.includes("r$") ||
    normalizedLabel.includes("preço") ||
    normalizedLabel.includes("despesa") ||
    normalizedLabel.includes("icms");

  ////////////////////////////////////////////////////////////
  // DECIMAL
  ////////////////////////////////////////////////////////////

  const isDecimalField = isMoneyField;

  ////////////////////////////////////////////////////////////
  // INTEGER
  ////////////////////////////////////////////////////////////

  const isIntegerField =
    !isDecimalField &&
    (normalizedLabel.includes("qtd") ||
      normalizedLabel.includes("quantidade") ||
      normalizedLabel.includes("folha") ||
      normalizedLabel.includes("caminhões"));

  const isFruitCount = normalizedLabel.includes("qtd") || normalizedLabel.includes("quantidade");
  const shouldPreserveRawNumericValue = numericOnly || isFruitCount;
  const isWeightField = !isMoneyField && /\bkg\b/.test(normalizedLabel);

  ////////////////////////////////////////////////////////////
  // NUMERIC
  ////////////////////////////////////////////////////////////



  ////////////////////////////////////////////////////////////
  // DISPLAY VALUE
  ////////////////////////////////////////////////////////////

  const invalidNumeric = !!value && ((isFruitCount && !Number.isFinite(parseIntegerInput(value))) || (isWeightField && !Number.isFinite(parseWeightInput(value))));
  const displayValue =
    type === "date"
      ? value
      : isFruitCount
        ? displayInteger(value)
        : isWeightField
          ? displayWeight(value)
      : isMoneyField
        ? formatCurrencyInput(value)
        : isIntegerField && !shouldPreserveRawNumericValue
          ? formatIntegerBR(value)
          : value;

  ////////////////////////////////////////////////////////////
  // CHANGE
  ////////////////////////////////////////////////////////////

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!onChange) {
      return;
    }

    let raw = event.target.value;

    //////////////////////////////////////////////////////////
    // DATE
    //////////////////////////////////////////////////////////

    if (type === "date") {
      onChange(raw);

      return;
    }

    ////////////////////////////////////////////////////////////
    // INTEGER
    ////////////////////////////////////////////////////////////

    if (isFruitCount) {
      handleMaskedChange(event, maskInteger, onChange, displayValue);
      return;
    }
    if (isWeightField) {
      handleMaskedChange(event, maskWeight, onChange, displayValue);
      return;
    }

    if (numericOnly || isIntegerField) {
      raw = raw.replace(/\D/g, "");

      onChange(raw);

      return;
    }

    ////////////////////////////////////////////////////////////
    // DECIMAL
    ////////////////////////////////////////////////////////////

    if (isDecimalField) {
      //////////////////////////////////////////////////////////
      // REMOVE CARACTERES INVÁLIDOS
      //////////////////////////////////////////////////////////

      raw = normalizeMoneyEdit(raw, value, event.nativeEvent);

      onChange(raw);

      return;
    }

    //////////////////////////////////////////////////////////
    // TEXT
    //////////////////////////////////////////////////////////

    onChange(raw);
  }

  ////////////////////////////////////////////////////////////
  // UI
  ////////////////////////////////////////////////////////////

  return (
    <div className="relative group">
      <div
        className={`
          relative overflow-visible

          rounded-[14px]

          border

          transition-all duration-300

          ${
            disabled
              ? `
                opacity-70

                border-[color:var(--border-soft)]
                bg-[linear-gradient(180deg,#f7f7f7,#f1f1f1)]
              `
              : hasValue
                ? `
                  border-emerald-300

                  bg-[linear-gradient(180deg,#f0fdf4,#ecfdf5)]

                  shadow-none
                  sm:shadow-[0_12px_34px_rgba(16,185,129,0.10)]
                `
                : `
                  border-[color:var(--border-soft)]

                  bg-[linear-gradient(180deg,#ffffff,#fafafa)]

                  shadow-none
                  sm:shadow-[0_8px_26px_rgba(0,0,0,0.04)]
                `
          }

          hover:border-[color:var(--border-strong)]
          hover:shadow-none
          sm:hover:shadow-[0_16px_40px_rgba(0,0,0,0.06)]

          focus-within:border-[color:var(--brand)]
          focus-within:shadow-[0_0_0_2px_var(--brand-soft)]

          group-hover:-translate-y-[1px]
        `}
      >
        {/* ================================================= */}
        {/* TOP LIGHT */}
        {/* ================================================= */}

        <div
          className="
            absolute top-0 left-0 w-full h-[1px]

            bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.9),transparent)]
          "
        />

        {/* ================================================= */}
        {/* GLOW */}
        {/* ================================================= */}

        <div
          className="
            hidden sm:block absolute inset-0 opacity-0 group-hover:opacity-100 transition duration-300 pointer-events-none

            bg-[radial-gradient(circle_at_80%_20%,rgba(4,120,87,0.07),transparent_60%)]
          "
        />

        {/* ================================================= */}
        {/* MONEY PREFIX */}
        {/* ================================================= */}

        {isMoneyField && (
          <span
            className="
              absolute left-4 top-[23px]

              text-[11px]
              sm:text-[11px]

              font-semibold

              text-emerald-600

              pointer-events-none
            "
          >
            R$
          </span>
        )}

        {/* ================================================= */}
        {/* INPUT */}
        {/* ================================================= */}

        <input
          type={type}
          value={displayValue}
          disabled={disabled}
          placeholder={placeholder ?? " "}
          aria-label={label}
          aria-invalid={invalidNumeric || (isMoneyField && moneyInputDigits(value) === null)}
          inputMode={
            type === "date" ? undefined : normalizedLabel.includes("telefone") ? "tel" : isIntegerField ? "numeric" : isMoneyField || normalizedLabel.includes("kg") || normalizedLabel.includes("percentual") || normalizedLabel.includes("média") ? "decimal" : undefined
          }
          onChange={handleChange}
          className={`
            peer

            w-full

            ${isMoneyField ? "pl-10 pr-4" : "px-4"}

            pt-5 pb-2

            rounded-[14px]

            bg-transparent

            text-[16px]

            md:text-[13px]
            
            font-semibold
            tracking-[-0.01em]

            text-[color:var(--foreground)]

            outline-none

            disabled:cursor-not-allowed
          `}
        />

        {/* ================================================= */}
        {/* LABEL */}
        {/* ================================================= */}

        <label
          className={`
            absolute

            ${isMoneyField ? "left-10" : "left-4"}

            text-[11px]
            sm:text-[11px]

            tracking-[0.18em]

            uppercase

            transition-all duration-200

            pointer-events-none

            ${
              hasValue || type === "date"
                ? `
                  top-[6px]

                  text-emerald-600
                `
                : `
                  top-1/2
                  -translate-y-1/2

                  text-[color:var(--muted-soft)]
                `
            }

            peer-focus:top-[6px]
            peer-focus:-translate-y-0
            peer-focus:text-[color:var(--brand)]
          `}
        >
          {label}
        </label>

        {/* ================================================= */}
        {/* STATUS DOT */}
        {/* ================================================= */}

        <div
          className={`
            absolute right-4 top-1/2 -translate-y-1/2

            w-[7px] h-[7px]

            rounded-full

            transition-all duration-300

            ${
              hasValue
                ? `
                  bg-emerald-500

                  opacity-100
                  scale-100

                  shadow-[0_0_10px_rgba(16,185,129,0.45)]
                `
                : `
                  opacity-0
                  scale-50
                `
            }

            group-hover:scale-125
          `}
        />

        {/* ================================================= */}
        {/* BOTTOM LINE */}
        {/* ================================================= */}

        <div
          className={`
            absolute bottom-0 left-0 h-[2px]

            transition-all duration-300

            ${
              hasValue
                ? `
                  w-full

                  bg-[linear-gradient(90deg,#10b981,#34d399)]
                `
                : `
                  w-0
                  bg-transparent
                `
            }
          `}
        />
      </div>
      {invalidNumeric && <p role="alert" className="mt-1 text-sm text-red-700">{isFruitCount ? "Informe uma quantidade inteira, sem sinal ou fração." : "Informe um peso válido em pt-BR, sem sinal. Exemplo: 1.000,75."}</p>}
    </div>
  );
}
/* ========================================================= */
/* RESULT */
/* ========================================================= */

function Result({
  label,
  value,
  variant = "default",
}: {
  label: string;

  value: number;

  variant?: "default" | "success" | "danger";
}) {
  ////////////////////////////////////////////////////////////
  // STATES
  ////////////////////////////////////////////////////////////

  const hasValue = Math.abs(value) > 0;

  ////////////////////////////////////////////////////////////
  // FORMAT
  ////////////////////////////////////////////////////////////

  const formatted = (Number.isFinite(value) ? value : 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  ////////////////////////////////////////////////////////////
  // COLORS
  ////////////////////////////////////////////////////////////

  const isDanger = variant === "danger";

  const isSuccess = variant === "success";

  ////////////////////////////////////////////////////////////
  // UI
  ////////////////////////////////////////////////////////////

  return (
    <div
      className={`
        group relative overflow-hidden

        min-h-[72px]
        sm:min-h-[80px]

        p-3
        sm:p-4

        rounded-[14px]

        border

        transition-all duration-300

        ${
          hasValue
            ? isDanger
              ? `
                border-red-200

                bg-[linear-gradient(135deg,#fef2f2,#fff5f5)]

                shadow-none
                sm:shadow-[0_16px_40px_rgba(239,68,68,0.10)]
              `
              : `
                border-emerald-200

                bg-[linear-gradient(135deg,#ecfdf5,#f0fdf4)]

                shadow-none
                sm:shadow-[0_16px_40px_rgba(16,185,129,0.10)]
              `
            : `
              border-[color:var(--border-soft)]

              bg-[linear-gradient(180deg,#ffffff,#fafafa)]
            `
        }

        hover:border-[color:var(--border-strong)]

        hover:translate-y-[-2px]

        hover:shadow-none
        sm:hover:shadow-[0_22px_60px_rgba(0,0,0,0.08)]
      `}
    >
      {/* ================================================= */}
      {/* LEFT ACCENT */}
      {/* ================================================= */}

      <div
        className={`
          absolute left-0 top-0 h-full w-[4px]

          transition-all duration-300

          ${
            hasValue
              ? isDanger
                ? "bg-red-500 opacity-100"
                : "bg-emerald-500 opacity-100"
              : "bg-transparent opacity-0"
          }
        `}
      />

      {/* ================================================= */}
      {/* GLOW */}
      {/* ================================================= */}

      <div
        className={`
          hidden sm:block absolute inset-0

          opacity-0 group-hover:opacity-100

          transition duration-300

          pointer-events-none

          ${
            hasValue
              ? isDanger
                ? `
                  bg-[radial-gradient(circle_at_85%_15%,rgba(239,68,68,0.12),transparent_60%)]
                `
                : `
                  bg-[radial-gradient(circle_at_85%_15%,rgba(16,185,129,0.12),transparent_60%)]
                `
              : `
                bg-[radial-gradient(circle_at_85%_15%,rgba(0,0,0,0.04),transparent_60%)]
              `
          }
        `}
      />

      {/* ================================================= */}
      {/* CONTENT */}
      {/* ================================================= */}

      <div className="relative z-10 flex h-full flex-col justify-between">
        {/* TOP */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span
              className="
                text-[11px]
                uppercase
                tracking-[0.12em]

                text-[color:var(--muted-soft)]
              "
            >
              {label}
            </span>

            {hasValue && (
              <div
                className={`
                  flex items-center gap-1.5

                  px-2 py-[4px]

                  rounded-full

                  text-[11px]
                  sm:text-[10.5px]

                  font-semibold
                  uppercase
                  tracking-[0.14em]

                  ${
                    isDanger
                      ? `
                        bg-red-100
                        text-red-600
                      `
                      : `
                        bg-emerald-100
                        text-emerald-700
                      `
                  }
                `}
              >
                <span
                  className={`
                    w-[5px] h-[5px]

                    rounded-full

                    sm:animate-pulse

                    ${isDanger ? "bg-red-500" : "bg-emerald-500"}
                  `}
                />
                ativo
              </div>
            )}
          </div>

          <div
            className={`
              text-[20px]
              sm:text-[24px]

              font-semibold
              tracking-[-0.03em]
              leading-none

              ${
                hasValue
                  ? isDanger
                    ? "text-red-600"
                    : "text-emerald-600"
                  : "text-[color:var(--muted)]"
              }
            `}
          >
            {formatted}
          </div>
        </div>

        {/* FOOTER */}
        <div className="pt-4">
          {hasValue ? (
            <div
              className={`
                inline-flex items-center gap-1.5

                text-[11px]
                sm:text-[11px]

                font-medium

                ${isDanger ? "text-red-600/80" : "text-emerald-600/80"}
              `}
            >
              <span
                className={`
                  w-[4px] h-[4px]

                  rounded-full

                  ${isDanger ? "bg-red-500" : "bg-emerald-500"}
                `}
              />
              cálculo atualizado em tempo real
            </div>
          ) : (
            <div className="text-[11px] text-[color:var(--muted-soft)]">
              aguardando preenchimento
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
