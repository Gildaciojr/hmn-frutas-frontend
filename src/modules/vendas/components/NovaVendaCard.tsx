"use client";
import { previewMoneyProduct, previewMoneyDifference } from "@/shared/utils/decimal-preview";
import { getCarga } from '@/modules/cargas/cargas.service';
import { acknowledgeResolvedCreation } from '@/shared/utils/durable-creation';
import { isVersionConflict, operationalMessage } from '@/shared/utils/operational-message';
import { expectedVersion, type ExpectedVersion } from "@/shared/utils/operational-version";
import { OperationReview } from "@/shared/components/OperationReview";
import { PendingCreation } from "@/shared/components/PendingCreation";
import { FormStepFooter, FormStepper, PendingFields, ReviewList, SummaryPair, formatKgDisplay } from "@/ui/forms/FormSteps";
import { resetDraftTracking } from "@/ui/layout/AppNavigation";

import { parseMoneyInput, normalizeMoneyEdit, moneyInputDigits } from "@/shared/utils/money-input";
import { apiDecimalToInput, parseDecimalInput, parseOptionalDecimalInput, formatWeightBR } from "@/shared/utils/decimal-input";
import { ConfirmacaoComercial } from "@/shared/types/commercial-confirmation";
import { CommercialConfirmation } from "@/shared/components/CommercialConfirmation";
import { getBusinessTodayYmd, formatOperationalDate } from "@/shared/utils/report-period";

import { useEffect, useMemo, useRef, useState } from "react";

import { api } from "@/core/http/api";

import { RomaneioShareActions, type RomaneioShareActionsProps } from "@/shared/components/RomaneioShareActions";

import { motion } from "framer-motion";

import { ClienteSelect } from "@/modules/clientes/components/ClienteSelect";

import { useClienteStore } from "@/modules/clientes/store/useClienteStore";

import { useVendaMutations } from "../hooks/useVendas";

import type { CreateVendaPayload, Venda } from "../services/vendas.service";

const VENDA_STEPS = [
  { label: "Cliente" },
  { label: "Transporte" },
  { label: "Mercadoria e pesos" },
  { label: "Valores" },
  { label: "Revisão" },
] as const;

type ModeloCaminhaoVenda = "TRUCK" | "BITRUCK" | "CARRETA";

type QualidadeCompra = "GRAUDA" | "MEDIA" | "MIUDA";

type VendaSubmitMode = "NORMAL" | "SEM_CLIENTE";

interface CompraOrigemOption {
  saldoNominalExatoKg?: string; estoqueGlobalDisponivelExatoKg?: string; disponibilidadeMaximaExataKg?: string; disponibilidadeMaximaKg?: number;
  id: string;

  numeroFolha?: string | null;

  placa: string;

  modeloCaminhao: ModeloCaminhaoVenda;

  motoristaNome?: string | null;

  motoristaTelefone?: string | null;

  kgBruto: number;

  descontoKgCalculado: number;

  quantidadeFrutas: number;

  mediaFruta: number;

  qualidadeFruta?: QualidadeCompra | null;

  status: "ABERTA" | "FECHADA" | "CANCELADA";

  dataCompra: string;
}
interface ApiResponse<T> {
  success: boolean;
  data: T;
}

interface NovaVendaCardProps {
  mode?: "create" | "edit";
  venda?: Venda | null;
  onSuccess?: () => void;
  onSavingChange?: (saving: boolean) => void;
}

export function NovaVendaCard({
  mode = "create",
  venda: incomingVenda = null,
  onSuccess,
  onSavingChange,
}: NovaVendaCardProps) {
  const snapshotRef = useRef<Venda | null>(incomingVenda);
  if (snapshotRef.current?.id !== incomingVenda?.id) snapshotRef.current = incomingVenda;
  const venda = snapshotRef.current;
  const isEditMode = mode === "edit" && !!venda;
  const [version, setVersion] = useState<ExpectedVersion | undefined>();
  const [conflict, setConflict] = useState(false);
  const [negotiating, setNegotiating] = useState(false);
  // Etapa visual (somente apresentação abaixo de 1280 px; não afeta dados nem envio).
  const [formStep, setFormStep] = useState(1);
  const formRootId = isEditMode ? "venda-form-edicao" : "venda-form-nova";

  function goToStep(step: number) {
    setFormStep(step);
    document.getElementById(`${formRootId}-etapas`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  const [motivoAlteracao,setMotivoAlteracao]=useState('');
  const [confirmacaoComercial, setConfirmacaoComercial] = useState<ConfirmacaoComercial | undefined>();
  const [valorNegociadoInput, setValorNegociadoInput] = useState("");
  ////////////////////////////////////////////////////////////
  // CLIENTE
  ////////////////////////////////////////////////////////////

  const cliente = useClienteStore((state) => state.clienteSelecionado);

  ////////////////////////////////////////////////////////////
  // MUTATION
  ////////////////////////////////////////////////////////////

  const { createVenda, updateVenda, creating, updating } = useVendaMutations();

  const submissionRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const saving = creating || updating || submitting;
  useEffect(() => { onSavingChange?.(saving); }, [saving, onSavingChange]);

  ////////////////////////////////////////////////////////////
  // IDENTIFICAÇÃO
  ////////////////////////////////////////////////////////////

  const [numeroPedido, setNumeroPedido] = useState("");

  const [numeroRomaneio, setNumeroRomaneio] = useState("");

  const [numeroVendaManual, setNumeroVendaManual] = useState(false);

  const [dataVenda, setDataVenda] = useState(
    getBusinessTodayYmd,
  );

  ////////////////////////////////////////////////////////////
  // ENTREGA
  ////////////////////////////////////////////////////////////

  const [localEntrega, setLocalEntrega] = useState("");

  const [cidade, setCidade] = useState("");

  ////////////////////////////////////////////////////////////
  // PRODUTO
  ////////////////////////////////////////////////////////////

  const [produto, setProduto] = useState("MELANCIA");

  const [qualidade, setQualidade] = useState("MANCHESTER");

  ////////////////////////////////////////////////////////////
  // MOTORISTA / CAMINHÃO
  ////////////////////////////////////////////////////////////

  const [motoristaNome, setMotoristaNome] = useState("");

  const [motoristaTelefone, setMotoristaTelefone] = useState("");

  const [telefone, setTelefone] = useState("");

  const [placa, setPlaca] = useState("");

  const [selectedOrigin, setSelectedOrigin] = useState<CompraOrigemOption | null>(null);
  const [originLoading, setOriginLoading] = useState(false);
  const contextOrigin = useRef<string | null>(null);
  const [compraOrigemId, setCompraOrigemId] = useState<string | null>(null);

  const [compraOrigemNumeroFolha, setCompraOrigemNumeroFolha] = useState<
    string | null
  >(null);

  const [comprasOrigemOptions, setComprasOrigemOptions] = useState<
    CompraOrigemOption[]
  >([]);

  const [buscandoComprasOrigem, setBuscandoComprasOrigem] = useState(false);

  const [erroBuscaOrigem, setErroBuscaOrigem] = useState<string | null>(null);

  const [modeloCaminhao, setModeloCaminhao] = useState<
    ModeloCaminhaoVenda | ""
  >("");

  ////////////////////////////////////////////////////////////
  // PESAGEM
  ////////////////////////////////////////////////////////////

  const [pesoBruto, setPesoBruto] = useState("");

  const [pesoDesconto, setPesoDesconto] = useState("");

  const [quantidadeFrutas, setQuantidadeFrutas] = useState("");

  ////////////////////////////////////////////////////////////
  // FINANCEIRO
  ////////////////////////////////////////////////////////////

  const [precoMelanciaInput, setPrecoMelanciaInput] = useState("");

  const [freteTotalInput, setFreteTotalInput] = useState("");
  const [icmsInput, setIcmsInput] = useState("");
  const [vencimento, setVencimento] = useState("");

  ////////////////////////////////////////////////////////////
  // STATUS
  ////////////////////////////////////////////////////////////

////////////////////////////////////////////////////////////
  // OBS
  ////////////////////////////////////////////////////////////

  const [observacoes, setObservacoes] = useState("");

  ////////////////////////////////////////////////////////////
  // CONTROLE
  ////////////////////////////////////////////////////////////

  const [error, setError] = useState<string | null>(null);

  const [success, setSuccess] = useState(false);

  const [successClientePendente, setSuccessClientePendente] = useState(false);

  const [romaneioSalvo, setRomaneioSalvo] = useState<RomaneioShareActionsProps | null>(null);

  const [confirmandoSemCliente, setConfirmandoSemCliente] = useState(false);

  const hydratedVendaIdRef = useRef<string | null>(null);

  const buscaOrigemRequestRef = useRef(0);

  useEffect(() => {
    if (!isEditMode || !venda) {
      hydratedVendaIdRef.current = null;
      return;
    }

    if (hydratedVendaIdRef.current === venda.id) {
      return;
    }

    hydratedVendaIdRef.current = venda.id;
    setVersion(expectedVersion(venda));
    setConfirmacaoComercial(undefined);
    setValorNegociadoInput("");

    buscaOrigemRequestRef.current += 1;

    setNumeroPedido(venda.numeroPedido ?? "");

    setNumeroRomaneio(venda.numeroRomaneio ?? "");

    setNumeroVendaManual(!venda.compraOrigemId);

    setDataVenda(
      venda.dataVenda
        ? venda.dataVenda.slice(0, 10)
        : getBusinessTodayYmd(),
    );

    setLocalEntrega(venda.localEntrega ?? "");
    setCidade(venda.cidade ?? "");

    setProduto(venda.produto ?? "MELANCIA");
    setQualidade(venda.qualidade ?? "MANCHESTER");

    setMotoristaNome(venda.motoristaNome ?? "");
    setMotoristaTelefone(venda.motoristaTelefone ?? "");
    setTelefone(venda.telefone ?? "");

    setPlaca(venda.placa ? normalizarPlaca(venda.placa) : "");
    setModeloCaminhao(venda.modeloCaminhao ?? "");

    setCompraOrigemId(venda.compraOrigemId ?? null);
    setCompraOrigemNumeroFolha(
      venda.compraOrigemNumeroFolha ?? venda.numeroFolhaOrigemSnapshot ?? null,
    );

    setPesoBruto(apiDecimalToInput(venda.pesoBruto));
    setPesoDesconto(apiDecimalToInput(venda.pesoDesconto));
    setQuantidadeFrutas(
      String(Math.trunc(Number(venda.quantidadeFrutas ?? 0))),
    );

    setPrecoMelanciaInput(
      String(Math.round(Number(venda.precoMelancia ?? 0) * 100)),
    );

    setFreteTotalInput(String(Math.round(Number(venda.freteTotal ?? 0) * 100)));
    setIcmsInput(String(Math.round(Number(venda.icmsOutros ?? 0) * 100)));
    setVencimento("");


    setObservacoes(venda.observacoes ?? "");

    setComprasOrigemOptions([]);
    setBuscandoComprasOrigem(false);
    setErroBuscaOrigem(null);
  }, [isEditMode, venda]);

  useEffect(() => {
    const unsubscribe = useClienteStore.subscribe((state, previousState) => {
      if (state.clienteSelecionado !== previousState.clienteSelecionado) {
        setConfirmandoSemCliente(false);
      }
    });

    return unsubscribe;
  }, []);

  ////////////////////////////////////////////////////////////
  // HELPERS
  ////////////////////////////////////////////////////////////

  function formatNumberBR(value: string): string {
    if (!value) {
      return "";
    }

    const numeric = Number(value.replace(/\D/g, ""));

    if (Number.isNaN(numeric)) {
      return "";
    }

    return numeric.toLocaleString("pt-BR");
  }

  function formatDecimalBR(value: number): string {
    if (!value || Number.isNaN(value)) {
      return "0,0";
    }

    return value.toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }

  function formatCurrencyInput(value: string): string {
    if (!value) {
      return "";
    }

    const digits = moneyInputDigits(value);
    if (digits === null) return value;
    const numeric = Number(digits);

    if (Number.isNaN(numeric)) {
      return "";
    }

    return (numeric / 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
    });
  }

  function parseNumber(value: string): number {
    return parseOptionalDecimalInput(value);
  }

  function updateCommercialText(setter: (value: string) => void, current: string, next: string, money = false) {
    const oldNumber = money ? parseMoneyInput(current) : parseOptionalDecimalInput(current);
    const nextNumber = money ? parseMoneyInput(next) : parseOptionalDecimalInput(next);
    if (!Object.is(oldNumber, nextNumber)) setConfirmacaoComercial(undefined);
    setter(next);
  }

  function parseCurrency(value: string): number {
    if (!value) {
      return 0;
    }

    return parseMoneyInput(value);
  }

  function formatCurrency(value: number): string {
    return `R$ ${(Number.isFinite(value) ? value : 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  function formatPhone(value: string): string {
    const numbers = value.replace(/\D/g, "");

    if (numbers.length <= 10) {
      return numbers.replace(
        /(\d{0,2})(\d{0,4})(\d{0,4})/,
        (_, ddd, parte1, parte2) => {
          let result = "";

          if (ddd) result += `(${ddd}`;
          if (ddd.length === 2) result += ") ";

          result += parte1;

          if (parte2) {
            result += `-${parte2}`;
          }

          return result;
        },
      );
    }

    return numbers.replace(
      /(\d{0,2})(\d{0,5})(\d{0,4})/,
      (_, ddd, parte1, parte2) => {
        let result = "";

        if (ddd) result += `(${ddd}`;
        if (ddd.length === 2) result += ") ";

        result += parte1;

        if (parte2) {
          result += `-${parte2}`;
        }

        return result;
      },
    );
  }
  function normalizarPlaca(value: string): string {
    return value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 7);
  }

  function formatDataCompra(value: string): string {
    return formatOperationalDate(value);
  }

  function limparCompraOrigem() {
    setSelectedOrigin(null); contextOrigin.current = null;
    setCompraOrigemId(null);
    setCompraOrigemNumeroFolha(null);
    setErroBuscaOrigem(null);
  }

  function handleNumeroPedidoChange(value: string) {
    setNumeroPedido(value.replace(/\D/g, ""));
  }

  function handleNumeroRomaneioChange(value: string) {
    setNumeroRomaneio(value.replace(/\D/g, ""));
  }

  async function buscarComprasOrigem(placaBusca: string) {
    const placaNormalizada = normalizarPlaca(placaBusca);

    buscaOrigemRequestRef.current += 1;

    const requestId = buscaOrigemRequestRef.current;

    if (placaNormalizada.length < 3) {
      setComprasOrigemOptions([]);
      setBuscandoComprasOrigem(false);
      setErroBuscaOrigem(null);

      return;
    }

    setBuscandoComprasOrigem(true);
    setErroBuscaOrigem(null);

    try {
      const response = await api.get<ApiResponse<CompraOrigemOption[]>>(
        "/compras/origem",
        {
          params: {
            placa: placaNormalizada,
          },
        },
      );

      if (requestId !== buscaOrigemRequestRef.current) {
        return;
      }

      setComprasOrigemOptions(response.data.data);
    } catch {
      if (requestId !== buscaOrigemRequestRef.current) {
        return;
      }

      setComprasOrigemOptions([]);
      setErroBuscaOrigem("Não foi possível buscar compras para esta placa.");
    } finally {
      if (requestId === buscaOrigemRequestRef.current) {
        setBuscandoComprasOrigem(false);
      }
    }
  }

  function selecionarCompraOrigem(compra: CompraOrigemOption) {
    setSelectedOrigin(compra);
    if (parseDecimalInput(pesoBruto) !== compra.kgBruto || parseOptionalDecimalInput(pesoDesconto) !== compra.descontoKgCalculado || parseOptionalDecimalInput(quantidadeFrutas) !== compra.quantidadeFrutas) setConfirmacaoComercial(undefined);
    setCompraOrigemId(compra.id);

    setNumeroVendaManual(false);

    setCompraOrigemNumeroFolha(compra.numeroFolha ?? null);

    setPlaca(normalizarPlaca(compra.placa));

    setModeloCaminhao(compra.modeloCaminhao);

    setMotoristaNome(compra.motoristaNome ?? "");

    setMotoristaTelefone(formatPhone(compra.motoristaTelefone ?? ""));

    setPesoBruto("");

    setPesoDesconto("0");

    setQuantidadeFrutas("");

    setErroBuscaOrigem(null);

    setComprasOrigemOptions([]);
  }

  useEffect(() => {
    if (isEditMode) {
      return;
    }

    const placaNormalizada = normalizarPlaca(placa);

    if (compraOrigemId) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void buscarComprasOrigem(placaNormalizada);
    }, 300);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [placa, compraOrigemId, isEditMode]);

  ////////////////////////////////////////////////////////////
  // PARSED
  ////////////////////////////////////////////////////////////

  useEffect(() => {
    if (isEditMode) return;
    const id = new URLSearchParams(window.location.search).get('carga');
    if (!id) return;
    contextOrigin.current = id;
    let cancelled = false;
    void Promise.resolve().then(() => { if (cancelled) return null; setOriginLoading(true); return getCarga(id); }).then(data => { if (cancelled || !data) return; if (!data.novaVendaVinculada.permitida) { setErroBuscaOrigem('Esta carga não permite uma nova venda vinculada. Reconsulte sua disponibilidade.'); return; } selecionarCompraOrigem({ ...data.compra, ...data.estoque }); }).catch((e: unknown) => { if (!cancelled) setErroBuscaOrigem(operationalMessage(e)); }).finally(() => { if (!cancelled) setOriginLoading(false); });
    return () => { cancelled = true; };
  }, [isEditMode]);

  const pesoBrutoNumber = useMemo(() => parseDecimalInput(pesoBruto), [pesoBruto]);

  const pesoDescontoNumber = useMemo(
    () => parseNumber(pesoDesconto),
    [pesoDesconto],
  );

  const quantidadeFrutasNumber = useMemo(
    () => parseNumber(quantidadeFrutas),
    [quantidadeFrutas],
  );

  const precoMelancia = useMemo(
    () => parseCurrency(precoMelanciaInput),
    [precoMelanciaInput],
  );

  const freteTotal = useMemo(
    () => parseCurrency(freteTotalInput),
    [freteTotalInput],
  );

  const icms = useMemo(() => parseCurrency(icmsInput), [icmsInput]);
  const icmsAlterado = Boolean(isEditMode && venda && icms !== Number(venda.icmsOutros ?? 0));
  // Venda antiga só passa a descontar o ICMS se o valor for informado de novo.
  const icmsDescontado = !isEditMode || venda?.icmsNoCalculo || icmsAlterado ? icms : 0;

  const baseComercialAlterada = Boolean(isEditMode && venda && (
    icmsAlterado ||
    pesoBrutoNumber !== Number(venda.pesoBruto) || pesoDescontoNumber !== Number(venda.pesoDesconto ?? 0) ||
    precoMelancia !== Number(venda.precoMelancia) || freteTotal !== Number(venda.freteTotal ?? 0) ||
    quantidadeFrutasNumber !== Number(venda.quantidadeFrutas ?? 0)
  ));

  ////////////////////////////////////////////////////////////
  // PESO LÍQUIDO
  ////////////////////////////////////////////////////////////

  const pesoLiquido = useMemo(() => {
    const calculado = pesoBrutoNumber - pesoDescontoNumber;

    if (calculado <= 0) {
      return 0;
    }

    return calculado;
  }, [pesoBrutoNumber, pesoDescontoNumber]);

  ////////////////////////////////////////////////////////////
  // MÉDIA
  ////////////////////////////////////////////////////////////

  const mediaFruta = useMemo(() => {
    if (!pesoBrutoNumber || !quantidadeFrutasNumber) {
      return 0;
    }

    return Number((pesoBrutoNumber / quantidadeFrutasNumber).toFixed(1));
  }, [pesoBrutoNumber, quantidadeFrutasNumber]);

  ////////////////////////////////////////////////////////////
  // VALOR MELANCIA
  ////////////////////////////////////////////////////////////

  const valorMelancia = useMemo(() => {
    if (confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR) return parseCurrency(valorNegociadoInput);
    if (isEditMode && venda && (confirmacaoComercial === ConfirmacaoComercial.MANTER ||
      (!baseComercialAlterada && confirmacaoComercial === undefined))) return Number(venda.valorMelancia ?? 0);
    if (!pesoLiquido || !precoMelancia) {
      return 0;
    }

    return previewMoneyProduct(pesoLiquido, precoMelancia);
  }, [pesoLiquido, precoMelancia, confirmacaoComercial, valorNegociadoInput, isEditMode, venda, baseComercialAlterada]);

  ////////////////////////////////////////////////////////////
  // TOTAL FINAL
  ////////////////////////////////////////////////////////////

  const valorTotal = useMemo(() => {
    if (isEditMode && venda && !baseComercialAlterada && confirmacaoComercial === undefined) return Number(venda.valorTotal);
    const calculado = previewMoneyDifference(valorMelancia, freteTotal, icmsDescontado);

    if (calculado <= 0) {
      return 0;
    }

    return calculado;
  }, [valorMelancia, freteTotal, icmsDescontado, isEditMode, venda, baseComercialAlterada, confirmacaoComercial]);

  ////////////////////////////////////////////////////////////
  // ESTOQUE
  ////////////////////////////////////////////////////////////



  ////////////////////////////////////////////////////////////
  // STATUS VISUAL
  ////////////////////////////////////////////////////////////

  const hasValue = valorTotal > 0;

  const vendaVinculada = Boolean(compraOrigemId);

  const numeroOperacionalManual = numeroVendaManual;

  const numerosOperacionaisValidos =
    !numeroOperacionalManual ||
    (numeroPedido.length > 0 && numeroRomaneio.length > 0);

  const podeRegistrarSemCliente =
    !isEditMode &&
    !cliente &&
    !saving &&
    Boolean(
      pesoBrutoNumber &&
      precoMelancia &&
      quantidadeFrutasNumber &&
      valorTotal &&
      numerosOperacionaisValidos,
    );

  const erroClienteObrigatorio = !cliente && error === "Selecione um cliente";

  ////////////////////////////////////////////////////////////
  // AUTO PREENCHIMENTO OPERACIONAL
  ////////////////////////////////////////////////////////////

  const cidadePreenchida = useMemo(
    () => cidade || cliente?.cidade || "",
    [cidade, cliente?.cidade],
  );

  const telefonePreenchido = useMemo(
    () => telefone || cliente?.telefone || "",
    [telefone, cliente?.telefone],
  );

  const localEntregaPreenchido = useMemo(
    () =>
      localEntrega ||
      [cliente?.endereco, cliente?.bairro].filter(Boolean).join(" • "),
    [localEntrega, cliente?.endereco, cliente?.bairro],
  );

  ////////////////////////////////////////////////////////////
  // SUBMIT
  ////////////////////////////////////////////////////////////

  async function handleSubmit(mode: VendaSubmitMode) {
    if (submissionRef.current || creating || updating) return;
    if ((baseComercialAlterada || negotiating) && confirmacaoComercial === undefined) {
      setError("Selecione a confirmação comercial para os dados-base alterados.");
      return;
    }
    if (!Number.isFinite(pesoBrutoNumber) || !Number.isFinite(pesoDescontoNumber) ||
      (quantidadeFrutasNumber !== 0 && !Number.isInteger(quantidadeFrutasNumber))) {
      setError("Confira os pesos e a quantidade inteira de frutas.");
      return;
    }
    //////////////////////////////////////////////////////////
    // RESET
    //////////////////////////////////////////////////////////

    setError(null);

    setSuccess(false);

    setSuccessClientePendente(false);

    setRomaneioSalvo(null);

    //////////////////////////////////////////////////////////
    // CLIENTE
    //////////////////////////////////////////////////////////

    if (mode === "SEM_CLIENTE" && cliente) {
      setConfirmandoSemCliente(false);

      setError("Utilize Finalizar venda para registrar uma venda com cliente");

      return;
    }

    if (mode === "NORMAL" && !cliente) {
      setError("Selecione um cliente");

      return;
    }

    //////////////////////////////////////////////////////////
    // PESO
    //////////////////////////////////////////////////////////

    if (!pesoBrutoNumber || pesoBrutoNumber <= 0) {
      setError("Informe o peso bruto");

      return;
    }

    //////////////////////////////////////////////////////////
    // FRUTAS
    //////////////////////////////////////////////////////////

    if ((!isEditMode && !quantidadeFrutasNumber) || quantidadeFrutasNumber < 0) {
      setError("Informe a quantidade de frutas");

      return;
    }

    //////////////////////////////////////////////////////////
    // PREÇO
    //////////////////////////////////////////////////////////

    if (!precoMelancia || precoMelancia <= 0) {
      setError("Informe o preço da melancia");

      return;
    }

    //////////////////////////////////////////////////////////
    // TOTAL
    //////////////////////////////////////////////////////////

    if (!valorTotal || valorTotal <= 0) {
      setError("Valor total inválido");

      return;
    }

    if (numeroOperacionalManual && !numeroPedido) {
      setError("Informe o número do pedido");

      return;
    }

    if (numeroOperacionalManual && !numeroRomaneio) {
      setError("Informe o número do romaneio");

      return;
    }

    if (!isEditMode && (originLoading || (contextOrigin.current && !compraOrigemId))) { setError('Confira a carga de origem antes de registrar a venda.'); return; }
    submissionRef.current = true;
    setSubmitting(true);
    onSavingChange?.(true);
    try {
      ////////////////////////////////////////////////////////
      // CREATE
      ////////////////////////////////////////////////////////

      const numeroPedidoPayload = numeroOperacionalManual
        ? numeroPedido
        : undefined;

      const numeroRomaneioPayload = numeroOperacionalManual
        ? numeroRomaneio
        : undefined;

      const payload: CreateVendaPayload = {
        confirmacaoComercial,
        //////////////////////////////////////////////////////
        // CLIENTE
        //////////////////////////////////////////////////////

        ...(cliente ? { clienteId: cliente.id } : {}),

        compraOrigemId: compraOrigemId ?? undefined,

        //////////////////////////////////////////////////////
        // IDENTIFICAÇÃO
        //////////////////////////////////////////////////////

        numeroPedido: numeroPedidoPayload,

        numeroRomaneio: numeroRomaneioPayload,

        dataVenda,

        //////////////////////////////////////////////////////
        // ENTREGA
        //////////////////////////////////////////////////////

        localEntrega: localEntregaPreenchido,

        cidade: cidadePreenchida,

        //////////////////////////////////////////////////////
        // PRODUTO
        //////////////////////////////////////////////////////

        produto,

        qualidade,

        //////////////////////////////////////////////////////
        // TRANSPORTE
        //////////////////////////////////////////////////////

        placa: placa.trim() || undefined,

        modeloCaminhao: modeloCaminhao || undefined,

        motoristaNome,

        motoristaTelefone,

        telefone: telefonePreenchido,

        //////////////////////////////////////////////////////
        // PESAGEM
        //////////////////////////////////////////////////////

        pesoBruto: pesoBrutoNumber,

        pesoDesconto: pesoDescontoNumber,

        quantidadeFrutas: quantidadeFrutasNumber > 0 ? quantidadeFrutasNumber : undefined,

        //////////////////////////////////////////////////////
        // ESTOQUE
        //////////////////////////////////////////////////////



        //////////////////////////////////////////////////////
        // FINANCEIRO
        //////////////////////////////////////////////////////

        precoMelancia,

        ...(confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR ? { valorMelancia } : {}),

        freteTotal,

        ...(isEditMode ? (icmsAlterado ? { icmsOutros: icms } : {}) : icms > 0 ? { icmsOutros: icms } : {}),
        ...(vencimento ? { vencimento } : {}),

        //////////////////////////////////////////////////////
        // STATUS
        //////////////////////////////////////////////////////


        //////////////////////////////////////////////////////
        // OBS
        //////////////////////////////////////////////////////

        observacoes,
      };

      const vendaSalva = isEditMode
        ? await updateVenda({
            id: venda.id,
            payload: { ...payload, versaoEsperada: version, motivoAlteracao: motivoAlteracao.trim() || undefined },
          })
        : await createVenda(payload);

      if (isEditMode) {
        setSuccess(true);
        setSuccessClientePendente(false);
        onSuccess?.();
        return;
      }

      ////////////////////////////////////////////////////////
      // RESET
      ////////////////////////////////////////////////////////
      resetDraftTracking();
      goToStep(1);


      setNumeroPedido("");
      setConfirmacaoComercial(undefined);
      setValorNegociadoInput("");

      setNumeroRomaneio("");

      setNumeroVendaManual(false);

      setLocalEntrega("");

      setCidade("");

      setProduto("MELANCIA");

      setQualidade("MANCHESTER");

      setMotoristaNome("");

      setMotoristaTelefone("");

      setTelefone("");

      setPlaca("");

      setModeloCaminhao("");

      setPesoBruto("");

      setPesoDesconto("");

      setQuantidadeFrutas("");

      setPrecoMelanciaInput("");

      setFreteTotalInput("");
      setIcmsInput("");
      setVencimento("");

      setObservacoes("");


      setCompraOrigemId(null);

      setCompraOrigemNumeroFolha(null);

      setComprasOrigemOptions([]);

      setErroBuscaOrigem(null);

      buscaOrigemRequestRef.current += 1;

      ////////////////////////////////////////////////////////
      // SUCCESS
      ////////////////////////////////////////////////////////

      setSuccess(true);

      setSuccessClientePendente(mode === "SEM_CLIENTE");

      setConfirmandoSemCliente(false);

      if (mode === "NORMAL" && cliente && vendaSalva.clienteId) {
        setRomaneioSalvo({
          documentUrl: `/romaneios/venda/${vendaSalva.id}/pdf`,
          filename: `romaneio-${vendaSalva.id}.pdf`,
          title: `Romaneio de venda ${vendaSalva.numeroRomaneio ?? vendaSalva.id}`,
          destinatarioNome: cliente.nome,
          destinatarioTelefone: vendaSalva.telefone?.trim() || cliente.telefone,
          contexto: "VENDA",
        });
      }
    } catch (err) {
 if(isEditMode&&isVersionConflict(err))setConflict(true);
 setError(operationalMessage(err));
 } finally {
      submissionRef.current = false;
      setSubmitting(false);
      onSavingChange?.(false);
    }
  }


  ////////////////////////////////////////////////////////////
  // REVISÃO (somente exibição do que será enviado; sem cálculo novo)
  ////////////////////////////////////////////////////////////

  const rotuloConfirmacao =
    confirmacaoComercial === ConfirmacaoComercial.MANTER
      ? "Manter valor"
      : confirmacaoComercial === ConfirmacaoComercial.RECALCULAR
        ? "Recalcular"
        : confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR
          ? "Valor negociado"
          : "Cálculo padrão";

  const numerosRevisao = numeroOperacionalManual
    ? [numeroPedido, numeroRomaneio].filter(Boolean).join(" · ") || "Informar manualmente"
    : isEditMode
      ? "Mantidos (sem alteração)"
      : "Automático";

  const revisaoVenda = [
    { label: "Cliente", value: cliente?.nome ?? "Sem cliente selecionado" },
    { label: "Data", value: dataVenda ? dataVenda.split("-").reverse().join("/") : "—" },
    { label: "Pedido / romaneio", value: numerosRevisao },
    { label: "Compra de origem", value: compraOrigemNumeroFolha ? `Folha ${compraOrigemNumeroFolha}` : compraOrigemId ? "Vinculada" : "Sem vínculo" },
    { label: "Motorista", value: motoristaNome || "—" },
    { label: "Tel. motorista", value: motoristaTelefone || "—" },
    { label: "Placa", value: placa || "—" },
    { label: "Modelo", value: modeloCaminhao || "—" },
    { label: "Produto", value: produto || "—" },
    { label: "Qualidade", value: qualidade || "—" },
    { label: "Cidade", value: cidadePreenchida || "—" },
    { label: "Local de entrega", value: localEntregaPreenchido || "—" },
    { label: "Tel. cliente", value: telefonePreenchido || "—" },
    { label: "Peso bruto", value: formatKgDisplay(pesoBrutoNumber) },
    { label: "Peso desconto", value: formatKgDisplay(pesoDescontoNumber) },
    { label: "Peso líquido", value: formatKgDisplay(pesoLiquido) },
    { label: "Frutas", value: quantidadeFrutasNumber > 0 ? quantidadeFrutasNumber.toLocaleString("pt-BR") : "—" },
    { label: "Preço da melancia (kg)", value: formatCurrency(precoMelancia) },
    { label: "Confirmação comercial", value: rotuloConfirmacao },
    { label: confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR ? "Valor negociado" : "Valor da mercadoria", value: formatCurrency(valorMelancia) },
    { label: "Frete", value: formatCurrency(freteTotal) },
    { label: "ICMS / outros", value: formatCurrency(icms) },
    { label: "Vencimento", value: vencimento ? vencimento.split("-").reverse().join("/") : "—" },
    { label: "Observações", value: observacoes || "—" },
    { label: "Total", value: formatCurrency(valorTotal), strong: true },
  ];

  // Mesmas condições que já desabilitam "Finalizar venda".
  const pendenciasVenda = [
    { falta: !cliente, label: "Cliente", step: 1 },
    { falta: !numerosOperacionaisValidos, label: "Pedido e romaneio", step: 2 },
    { falta: !pesoBrutoNumber, label: "Peso bruto", step: 3 },
    { falta: !isEditMode && !quantidadeFrutasNumber, label: "Quantidade de frutas", step: 3 },
    { falta: !precoMelancia, label: "Preço da melancia", step: 4 },
    { falta: Boolean(precoMelancia) && Boolean(pesoBrutoNumber) && !valorTotal, label: "Total acima de zero", step: 4 },
  ].filter((item) => item.falta);

  return (
    <motion.div
      id={formRootId}
      data-wizard="venda"
      data-form-step={formStep} data-draft-selection={cliente?.id??""} data-draft-partner={cliente?.nome??""}
      initial={{
        opacity: 0,
        y: 18,
        scale: 0.992,
      }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
      }}
      transition={{
        duration: 0.32,
      }}
      className="
        group
        @container
        scroll-mt-[calc(var(--app-header-h)+12px)]
        relative
        overflow-clip

        rounded-[18px]
        sm:rounded-[20px]

        border
        border-[color:var(--border-strong)]

        bg-[linear-gradient(180deg,rgba(255,255,255,0.76),rgba(248,250,252,0.60))]

        backdrop-blur-none
        sm:backdrop-blur-xl

        shadow-[0_12px_36px_rgba(15,23,42,0.06)]
        sm:shadow-[0_24px_80px_rgba(15,23,42,0.08)]

        sm:hover:border-black/25

        sm:hover:shadow-[0_34px_100px_rgba(15,23,42,0.12)]

        transition-all
        duration-300

        p-3
        sm:p-4
        xl:p-4

        space-y-4
      "
    >
      <div className="relative z-10 space-y-3">
        
        {pesoBruto.trim() && !Number.isFinite(pesoBrutoNumber) && <p role="alert" className="text-sm text-red-700">Peso inválido. Exemplo: 1.000,75 kg.</p>}
        {!isEditMode && <PendingCreation resource="/vendas" />}
        {originLoading && <p role="status" className="text-sm text-emerald-800">Conferindo carga e disponibilidade…</p>}
        {selectedOrigin && <div className="my-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950"><p className="font-semibold">Origem: folha {selectedOrigin.numeroFolha ?? 'sem número'} · {selectedOrigin.placa}</p><p className="mt-1 break-words text-xs">Saldo nominal: {formatWeightBR(selectedOrigin.saldoNominalExatoKg ?? '0')} kg · Estoque global: {formatWeightBR(selectedOrigin.estoqueGlobalDisponivelExatoKg ?? '0')} kg · Máximo consultado: {formatWeightBR(selectedOrigin.disponibilidadeMaximaExataKg ?? '0')} kg</p><p className="mt-1 text-xs">Informe o peso desta venda parcial. O saldo consultado não é uma reserva.</p></div>}
        {conflict && venda && <OperationReview resource={`/vendas/${venda.id}`} onReviewed={(reviewed) => { setVersion(reviewed); setConflict(false); setConfirmacaoComercial(undefined); }} />}
      </div>
      {/* ================================================= */}
      {/* CAMADA VISUAL */}
      {/* ================================================= */}

      <div className="absolute inset-0 pointer-events-none">
        {/* ================================================= */}
        {/* GLOW OPERACIONAL */}
        {/* ================================================= */}

        <div
          className={`
            hidden sm:block
            absolute inset-0

            opacity-40

            transition-all
            duration-500

            ${
              hasValue
                ? `
                  bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.14),transparent_55%)]
                `
                : `
                  bg-[radial-gradient(circle_at_85%_12%,rgba(4,120,87,0.08),transparent_55%)]
                `
            }
          `}
        />

        {/* ================================================= */}
        {/* LIGHT LAYER */}
        {/* ================================================= */}

        <div
          className="
            hidden sm:block
            absolute
            inset-0

            bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]

            opacity-60
          "
        />

        {/* ================================================= */}
        {/* TOP LINE */}
        {/* ================================================= */}

        <div
          className="
            absolute
            inset-x-0
            top-0
            h-[1px]

            bg-gradient-to-r
            from-transparent
            via-white/30
            to-transparent
          "
        />

        {/* ================================================= */}
        {/* DEPTH SHADOW */}
        {/* ================================================= */}

        <div
          className="
            hidden sm:block
            absolute
            inset-0

            bg-[linear-gradient(to_bottom,transparent,rgba(15,23,42,0.03))]
          "
        />
      </div>

      {/* ================================================= */}
      {/* HEADER */}
      {/* ================================================= */}

      <div
        className="
          relative
          z-10

          flex
          flex-col
          xl:flex-row

          xl:items-center
          justify-between

          gap-3
        "
      >
        {/* ============================================= */}
        {/* ESQUERDA */}
        {/* ============================================= */}

        <div className="min-w-0 space-y-2">
          {/* TOP BAR */}
          <div className="flex items-center gap-2">
            {/* INDICADOR */}
            <div className="relative">
              <div
                className="
                  w-[4px]
                  h-4

                  rounded-full

                  bg-emerald-500
                "
              />

              <div
                className="
                  absolute
                  inset-0

                  rounded-full

                  bg-emerald-500/60

                  hidden sm:block
                  blur-[6px]
                "
              />
            </div>

            {/* LABELS */}
            
          </div>

          {/* TITLE */}
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h2
                className="
                  text-[24px]

                  sm:text-[22px]

                  xl:text-[22px]

                  leading-none

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                {isEditMode ? "Editar venda" : "Nova venda"}
              </h2>

              {/* BADGE */}
              
            </div>
          </div>
        </div>

        {/* ============================================= */}
        {/* STATUS */}
        {/* ============================================= */}

        
      </div>
      {/* ETAPAS (mobile/tablet) */}
      <div id={`${formRootId}-etapas`} className="relative z-10 scroll-mt-[calc(var(--app-header-h)+12px)]">
        <FormStepper always steps={VENDA_STEPS} current={formStep} onChange={goToStep} idPrefix={formRootId} />
      </div>

      {/* ================================================= */}
      {/* CLIENTE */}
      {/* ================================================= */}

      <div data-step="1"
        className="
          relative
          z-20

          space-y-1
        "
      >
        {/* ============================================= */}
        {/* HEADER */}
        {/* ============================================= */}

        <div
          className="
            flex
            items-center
            justify-between

            gap-2
          "
        >
          {/* ========================================= */}
          {/* TITLE */}
          {/* ========================================= */}

          <div className="flex items-center gap-2">
            {/* INDICADOR */}
            <div className="relative">
              <div
                className="
                  w-[6px]
                  h-[6px]

                  rounded-full

                  bg-[color:var(--brand)]
                "
              />

              <div
                className="
                  absolute
                  inset-0

                  rounded-full

                  bg-[color:var(--brand)]

                  hidden sm:block
                  blur-[4px]
                  opacity-50
                "
              />
            </div>

            {/* LABEL */}
            <span
              className="
                text-[10.5px]

                uppercase

                tracking-[0.12em]

                text-[color:var(--muted-soft)]
              "
            >
              cliente da venda
            </span>
          </div>

          {/* ========================================= */}
          {/* STATUS */}
          {/* ========================================= */}

          {cliente && (
            <div
              className="
                relative
                overflow-hidden

                flex
                items-center
                gap-1.5

                h-[24px]

                px-2.5

                rounded-full

                border
                border-emerald-300/20

                bg-[linear-gradient(180deg,rgba(16,185,129,0.12),rgba(16,185,129,0.06))]

                backdrop-blur-none
                sm:backdrop-blur-xl

                shadow-[0_4px_12px_rgba(16,185,129,0.08)]
                sm:shadow-[0_8px_20px_rgba(16,185,129,0.10)]
              "
            >
              {/* GLOW */}
              <div
                className="
                  hidden sm:block
                  absolute
                  inset-0

                  bg-[radial-gradient(circle_at_80%_10%,rgba(16,185,129,0.12),transparent_60%)]
                "
              />

              {/* DOT */}
              <div className="relative z-10">
                <div
                  className="
                    w-[6px]
                    h-[6px]

                    rounded-full

                    bg-emerald-500
                  "
                />

                <div
                  className="
                    absolute
                    inset-0

                    rounded-full

                    bg-emerald-500

                    sm:animate-ping

                    opacity-40
                  "
                />
              </div>

              {/* TEXT */}
              <span
                className="
                  relative
                  z-10

                  text-[10.5px]
                  font-medium

                  tracking-[0.10em]

                  uppercase

                  text-emerald-600
                "
              >
                conectado
              </span>
            </div>
          )}
        </div>

        {/* ============================================= */}
        {/* CONTAINER */}
        {/* ============================================= */}

        <div
          className={`
    group
    relative

    overflow-visible

    rounded-[16px]

    border

    bg-white

    px-2.5
    py-1

    transition-all
    duration-200

    ${
      erroClienteObrigatorio
        ? `
          border-red-300/50

          shadow-[0_10px_24px_rgba(239,68,68,0.10)]
        `
        : `
          border-slate-200/70

          shadow-[0_6px_20px_rgba(15,23,42,0.04)]
        `
    }

    sm:hover:border-slate-300

    sm:hover:shadow-[0_12px_28px_rgba(15,23,42,0.06)]

    focus-within:border-[color:var(--brand)]/40

    focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.14)]
  `}
        >
          {/* ================================================= */}
          {/* FX */}
          {/* ================================================= */}

          <div
            className="
              absolute
              inset-0

              pointer-events-none
            "
          >
            {/* GLOW */}
            <div
              className="
                hidden sm:block
                absolute
                inset-0

                opacity-40

                transition-all
                duration-500
              "
            >
              <div
                className={`
                  absolute
                  inset-0

                  ${
                    cliente
                      ? `
                        bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                      `
                      : `
                        bg-[radial-gradient(circle_at_85%_12%,rgba(4,120,87,0.10),transparent_58%)]
                      `
                  }
                `}
              />
            </div>
          </div>
          {/* ============================================= */}
          {/* SELECT */}
          {/* ============================================= */}

          <div className="relative z-10">
            <ClienteSelect preservarId={isEditMode ? (venda?.clienteId ?? undefined) : undefined} />
          </div>
        </div>

        {/* ================= ERRO ================= */}
        {erroClienteObrigatorio && (
          <div
            className="
              flex items-center gap-2

              px-2.5 py-2

              rounded-[12px]

              border border-red-200

              bg-red-50

              text-[12px]
              md:text-[11px]

              text-red-600

              shadow-[0_6px_18px_rgba(239,68,68,0.08)]
            "
          >
            <span className="w-[5px] h-[5px] rounded-full bg-red-500" />

            <span>Selecione um cliente para continuar</span>
          </div>
        )}
      </div>
      {/* ================================================= */}
      {/* GRID OPERACIONAL */}
      {/* ================================================= */}

      <div
        className="
          relative
          z-10

          grid

          grid-cols-1
          @3xl:grid-cols-2
          @5xl:grid-cols-12

          gap-2
          xl:gap-3

          items-start
        "
      >
        {/* ================================================= */}
        {/* DADOS DA VENDA */}
        {/* ================================================= */}

        <div data-step="2 3"
          className="
            col-span-1
            @3xl:col-span-2
            @5xl:col-span-8

            relative
            overflow-hidden

            min-h-auto
            xl:min-h-[340px]

            rounded-[16px]

            border
            border-[color:var(--border-strong)]

            bg-[linear-gradient(180deg,rgba(255,255,255,0.74),rgba(248,250,252,0.56))]

            backdrop-blur-none
            sm:backdrop-blur-xl

            p-2
            xl:p-3

            shadow-[0_3px_10px_rgba(15,23,42,0.04)]
            sm:shadow-[0_6px_20px_rgba(15,23,42,0.05)]

            transition-all
            duration-300

            sm:hover:border-black/25

            sm:hover:shadow-[0_16px_40px_rgba(15,23,42,0.08)]
          "
        >
          {/* ================================================= */}
          {/* FX */}
          {/* ================================================= */}

          <div className="absolute inset-0 pointer-events-none">
            {/* GLOW */}
            <div
              className="
                absolute
                inset-0

                hidden
                sm:block

                opacity-40
                
                transition-all
                duration-700

                bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.08),transparent_58%)]
              "
            />

            {/* LIGHT */}
            <div
              className="
                absolute
                inset-0

                hidden
                sm:block

                bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent_35%)]
              "
            />

            {/* TOP LINE */}
            <div
              className="
                absolute
                inset-x-0
                top-0
                h-[1px]

                bg-gradient-to-r
                from-transparent
                via-white/30
                to-transparent
              "
            />
          </div>

          {/* ================================================= */}
          {/* HEADER */}
          {/* ================================================= */}

          <div
            className="
              relative
              z-10

              flex
              flex-col
              sm:flex-row

              sm:items-center
              justify-between

              gap-2

              mb-2.5
            "
          >
            {/* ============================================= */}
            {/* LEFT */}
            {/* ============================================= */}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <div
                    className="
                      w-[4px]
                      h-[4px]

                      rounded-full

                      bg-emerald-500
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-0

                      hidden
                      sm:block

                      rounded-full

                      bg-emerald-500/60

                      blur-[4px]
                    "
                  />
                </div>

                <p
                  className="
                    text-[11px]

                    uppercase

                    tracking-[0.18em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  dados operacionais
                </p>
              </div>

              <h3
                className="
                  mt-3

                  text-[18px]
                  xl:text-[20px]

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                Fechamento da venda
              </h3>
            </div>

            {/* ============================================= */}
            {/* STATUS */}
            {/* ============================================= */}

            <div
              className="
                relative
                overflow-hidden

                flex
                items-center
                gap-2

                h-[42px]
                xl:h-[40px]

                px-3

                rounded-full

                border
                border-emerald-300/70

                bg-[linear-gradient(180deg,rgba(16,185,129,0.12),rgba(16,185,129,0.06))]

                backdrop-blur-none
                sm:backdrop-blur-xl

                shadow-[0_4px_12px_rgba(16,185,129,0.05)]
                sm:shadow-[0_10px_30px_rgba(16,185,129,0.08)]
              "
            >
              {/* FX */}
              <div
                className="
                  absolute
                  inset-0

                  hidden
                  sm:block

                  bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                "
              />

              {/* DOT */}
              <div className="relative z-10">
                <div
                  className="
                    w-[6px]
                    h-[6px]

                    rounded-full

                    bg-emerald-500
                  "
                />

                <div
                  className="
                    absolute
                    inset-0

                    rounded-full

                    bg-emerald-500

                    sm:animate-ping

                    opacity-40
                  "
                />
              </div>

              {/* TEXT */}
              <span
                className="
                  relative
                  z-10

                  text-[11px]
                  font-medium

                  tracking-[0.12em]

                  uppercase

                  text-emerald-600
                "
              >
                Prévia</span>
            </div>
          </div>

          <div
            className="
              grid

              grid-cols-1
              @@4xl:grid-cols-2
              @3xl:grid-cols-4
              @5xl:grid-cols-12

              gap-1.5
              xl:gap-2
            "
          >
            {/* DATA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-0.5">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Data
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[46px]
                  xl:h-[40px]

                  rounded-[16px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-none
                  sm:backdrop-blur-xl

                  transition-all
                  duration-300

                  sm:hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_2px_rgba(4,120,87,0.08)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      hidden
                      sm:block

                      opacity-0
                      sm:group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="date"
                  aria-label="Data da venda"
                  value={dataVenda}
                  onChange={(e) => setDataVenda(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full
                    min-w-0
                    max-w-full

                    appearance-none
                    [-webkit-appearance:none]

                    bg-transparent

                    px-3

                    text-[16px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* NÚMEROS */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-3">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Pedido / Romaneio
                </span>
              </div>

              {(
                <>
                  <div
                    className="
                      flex
                      items-center

                      rounded-[14px]

                      border
                      border-[color:var(--border-strong)]

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                      px-4
                    "
                  >
                    <div className="flex flex-col gap-2 py-3">
                      <label
                        className="
                          flex
                          items-center
                          gap-3

                          text-[13px]
                          md:text-[12px]
                          font-medium

                          text-[color:var(--foreground)]
                        "
                      >
                        <input
                          type="radio"
                          checked={!numeroVendaManual}
                          onChange={() => setNumeroVendaManual(false)}
                          className="
                            h-4
                            w-4
                          "
                        />
                        {isEditMode ? "Manter os identificadores atuais" : "Gerar automaticamente"}
                      </label>

                      <label
                        className="
                          flex
                          items-center
                          gap-3

                          text-[13px]
                          md:text-[12px]
                          font-medium

                          text-[color:var(--foreground)]
                        "
                      >
                        <input
                          type="radio"
                          checked={numeroVendaManual}
                          onChange={() => setNumeroVendaManual(true)}
                          className="
                            h-4
                            w-4
                          "
                        />
                        Informar manualmente
                      </label>
                    </div>
                  </div>

                  {numeroVendaManual && (
                    <div className="grid grid-cols-1 @@4xl:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span
                          className="
                            text-[10px]

                            uppercase

                            tracking-[0.16em]

                            text-[color:var(--muted-soft)]
                          "
                        >
                          Número do Pedido
                        </span>

                        <div
                          className="
                            group
                            relative
                            overflow-hidden

                            h-[42px]
                            xl:h-[40px]

                            rounded-[14px]

                            border
                            border-[color:var(--border-strong)]

                            bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                            backdrop-blur-xl

                            transition-all
                            duration-300

                            hover:border-black/25

                            focus-within:border-[color:var(--brand)]/40

                            focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                          "
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            value={numeroPedido}
                            onChange={(e) =>
                              handleNumeroPedidoChange(e.target.value)
                            }
                            className="
                              relative
                              z-10

                              w-full
                              h-full

                              bg-transparent

                              px-4

                              text-[14px]
                              md:text-[12px]
                              font-medium

                              tracking-tight

                              text-[color:var(--foreground)]

                              outline-none
                            "
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span
                          className="
                            text-[10px]

                            uppercase

                            tracking-[0.16em]

                            text-[color:var(--muted-soft)]
                          "
                        >
                          Número do Romaneio
                        </span>

                        <div
                          className="
                            group
                            relative
                            overflow-hidden

                            h-[42px]
                            xl:h-[40px]

                            rounded-[14px]

                            border
                            border-[color:var(--border-strong)]

                            bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                            backdrop-blur-xl

                            transition-all
                            duration-300

                            hover:border-black/25

                            focus-within:border-[color:var(--brand)]/40

                            focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                          "
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            value={numeroRomaneio}
                            onChange={(e) =>
                              handleNumeroRomaneioChange(e.target.value)
                            }
                            className="
                              relative
                              z-10

                              w-full
                              h-full

                              bg-transparent

                              px-4

                              text-[14px]
                              md:text-[12px]
                              font-medium

                              tracking-tight

                              text-[color:var(--foreground)]

                              outline-none
                            "
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* MOTORISTA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Motorista
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Motorista"
                  value={motoristaNome}
                  onChange={(e) => setMotoristaNome(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* TELEFONE MOTORISTA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted-soft)]">
                  Tel. motorista
                </span>
              </div>

              <div className="group relative overflow-hidden h-[44px] xl:h-[40px] rounded-[14px] border border-[color:var(--border-strong)] bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))] backdrop-blur-xl transition-all duration-300 hover:border-black/25 focus-within:border-[color:var(--brand)]/40 focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]">
                <input
                  type="text"
                  inputMode="tel"
                  aria-label="Telefone do motorista"
                  value={motoristaTelefone}
                  onChange={(e) =>
                    setMotoristaTelefone(formatPhone(e.target.value))
                  }
                  className="relative z-10 w-full h-full bg-transparent px-4 text-[12px] font-medium tracking-tight text-[color:var(--foreground)] placeholder:text-[color:var(--muted-soft)] outline-none"
                />
              </div>
            </div>

            {/* PLACA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
        text-[10px]
        uppercase
        tracking-[0.16em]
        text-[color:var(--muted-soft)]
      "
                >
                  Placa
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
      group
      relative
      overflow-visible

      h-[44px] xl:h-[40px]

      rounded-[14px]

      border
      border-[color:var(--border-strong)]

      bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

      backdrop-blur-xl

      transition-all
      duration-300

      hover:border-black/25

      focus-within:border-[color:var(--brand)]/40

      focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
    "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
          absolute
          inset-0

          opacity-0
          group-hover:opacity-100

          transition-all
          duration-500

          bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.08),transparent_60%)]
        "
                  />

                  <div
                    className="
          absolute
          inset-x-0
          top-0
          h-[1px]

          bg-gradient-to-r
          from-transparent
          via-white/30
          to-transparent
        "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Placa"
                  value={placa}
                  onChange={(e) => {
                    const placaNormalizada = normalizarPlaca(e.target.value);

                    setPlaca(placaNormalizada);

                    if (isEditMode) {
                      return;
                    }

                    if (compraOrigemId) return;
                    limparCompraOrigem();

                    if (placaNormalizada.length < 3) {
                      setComprasOrigemOptions([]);
                    }
                  }}
                  className="
        relative
        z-10

        w-full
        h-full

        bg-transparent

        px-4

        text-[14px]
        md:text-[12px]
        font-semibold

        uppercase
        tracking-[0.08em]

        text-[color:var(--foreground)]

        placeholder:text-[color:var(--muted-soft)]

        outline-none
      "
                />

                {!isEditMode &&
                  (buscandoComprasOrigem ||
                    erroBuscaOrigem ||
                    comprasOrigemOptions.length > 0) && (
                    <div
                      className="
            absolute
            left-0
            right-0

            bottom-full

            mb-2

            md:top-full
            md:bottom-auto
            md:mt-2
            md:mb-0

            z-[9999]

            max-h-[260px]

            overflow-y-auto

            rounded-[14px]

            border
            border-slate-200

            bg-white

            shadow-[0_18px_40px_rgba(15,23,42,0.14)]
          "
                    >
                      {buscandoComprasOrigem && (
                        <div className="px-3 py-2 text-[12px] text-slate-500">
                          Buscando compras...
                        </div>
                      )}

                      {erroBuscaOrigem && !buscandoComprasOrigem && (
                        <div className="px-3 py-2 text-[12px] text-red-600">
                          {erroBuscaOrigem}
                        </div>
                      )}

                      {!buscandoComprasOrigem &&
                        comprasOrigemOptions.map((compra) => (
                          <button
                            key={compra.id}
                            type="button"
                            onClick={() => selecionarCompraOrigem(compra)}
                            className="
                  w-full
                  border-t
                  border-slate-100
                  px-3
                  py-2
                  text-left
                  hover:bg-emerald-50
                  transition-colors
                "
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-slate-800">
                                Folha {compra.numeroFolha ?? "-"}
                              </span>

                              <span className="text-[11px] text-emerald-600">
                                {compra.placa}
                              </span>
                            </div>

                            <div className="mt-1 text-[11px] text-slate-500">
                              {formatDataCompra(compra.dataCompra)}
                              {" • "}
                              {formatWeightBR(compra.disponibilidadeMaximaExataKg ?? compra.kgBruto)}{" "}
                              kg
                              {" • "}
                              {formatNumberBR(
                                String(
                                  Math.trunc(compra.quantidadeFrutas ?? 0),
                                ),
                              )}{" "}
                              frutas
                              {" • "}
                              {compra.qualidadeFruta ?? "-"}
                            </div>
                          </button>
                        ))}
                    </div>
                  )}
              </div>

              {compraOrigemNumeroFolha && (
                <div
                  className="
        mt-2
        flex
        items-center
        gap-2
        min-h-[34px]

        rounded-[12px]

        border
        border-emerald-200/80

        bg-emerald-50
        bg-linear-to-r
        from-emerald-50
        to-white

        px-3
        py-2

        text-[11px]
        font-semibold
        text-emerald-700
      "
                >
                  <span>✓</span>

                  <span>
                    Compra vinculada • Folha {compraOrigemNumeroFolha}
                  </span>
                </div>
              )}
            </div>

            {/* MODELO CAMINHÃO */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted-soft)]">
                  Modelo
                </span>
              </div>

              <div className="group relative overflow-visible h-[44px] xl:h-[40px] rounded-[12px] border border-[color:var(--border-strong)] bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))] backdrop-blur-xl transition-all duration-300 hover:border-black/25 focus-within:border-[color:var(--brand)]/40 focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]">
                <select
                  aria-label="Modelo do caminhão"
                  value={modeloCaminhao}
                  onChange={(e) =>
                    setModeloCaminhao(
                      e.target.value as ModeloCaminhaoVenda | "",
                    )
                  }
                  className="relative z-[1] w-full h-full bg-transparent px-4 text-[12px] font-semibold tracking-tight text-[color:var(--foreground)] outline-none"
                >
                  <option value="">Selecione</option>
                  <option value="TRUCK">TRUCK</option>
                  <option value="BITRUCK">BITRUCK</option>
                  <option value="CARRETA">CARRETA</option>
                </select>
              </div>
            </div>

            {/* PRODUTO */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Produto
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Produto"
                  value={produto}
                  onChange={(e) => setProduto(e.target.value)}
                  placeholder="Melancia"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* CIDADE */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Cidade
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Cidade"
                  value={cidadePreenchida}
                  onChange={(e) => setCidade(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* LOCAL DE ENTREGA */}
            <div data-step="3" className="col-span-1 @5xl:col-span-4 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Local de entrega
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Local de entrega"
                  value={localEntregaPreenchido}
                  onChange={(e) => setLocalEntrega(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* QUALIDADE */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Qualidade
                </span>

                <span
                  className="
                    text-[10.5px]

                    uppercase

                    tracking-[0.12em]

                    text-emerald-600
                  "
                ></span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Qualidade"
                  value={qualidade}
                  onChange={(e) => setQualidade(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* TELEFONE */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Telefone
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  inputMode="tel"
                  aria-label="Telefone do cliente"
                  value={telefonePreenchido}
                  onChange={(e) => setTelefone(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* PESO BRUTO */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Peso bruto
                </span>

                {pesoBrutoNumber > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-emerald-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-emerald-600
                      "
                    >
                      estoque
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT WRAPPER */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.10),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-emerald-300/28

                  focus-within:border-emerald-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
                "
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* LEFT ICON */}
                {/* ================================================= */}

                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-emerald-500
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* INPUT */}
                {/* ================================================= */}

                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Peso bruto" value={pesoBruto}
                  onChange={(e) =>
                    updateCommercialText(setPesoBruto, pesoBruto, e.target.value)
                  }
                  placeholder="0"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-11
                    pr-4

                    text-[14px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* ================================================= */}
                {/* RIGHT UNIT */}
                {/* ================================================= */}

                {pesoBrutoNumber > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-emerald-600
                    "
                  >
                    kg
                  </div>
                )}
              </div>
            <p className="mt-1 text-xs text-[color:var(--muted)]">Pesos em pt-BR: use vírgula para frações. {selectedOrigin&&<>Disponível nesta carga: <strong>{formatWeightBR(selectedOrigin.disponibilidadeMaximaExataKg)} kg</strong>. Saldo consultado, sem reserva.</>}</p></div>

            {/* PESO DESCONTO */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Peso desconto
                </span>

                {pesoDescontoNumber > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-amber-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-amber-600
                      "
                    >
                      ajuste
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-amber-300/70

                  bg-[linear-gradient(180deg,rgba(251,191,36,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-amber-300/24

                  focus-within:border-amber-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(251,191,36,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-amber-500/10

                    border
                    border-amber-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-amber-500
                    "
                  />
                </div>

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Peso desconto" value={pesoDesconto}
                  onChange={(e) =>
                    updateCommercialText(setPesoDesconto, pesoDesconto, e.target.value)
                  }
                  placeholder="0"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-11
                    pr-4

                    text-[14px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* UNIT */}
                {pesoDescontoNumber > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-amber-600
                    "
                  >
                    kg
                  </div>
                )}
              </div>
            </div>

            {/* FRUTAS */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Frutas
                </span>

                {quantidadeFrutasNumber > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-violet-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-violet-600
                      "
                    >
                      carga
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-violet-300/70

                  bg-[linear-gradient(180deg,rgba(139,92,246,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-violet-300/24

                  focus-within:border-violet-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(139,92,246,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(139,92,246,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-violet-500/10

                    border
                    border-violet-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-violet-500
                    "
                  />
                </div>

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Quantidade de frutas" value={quantidadeFrutas}
                  onChange={(e) =>
                    updateCommercialText(setQuantidadeFrutas, quantidadeFrutas, e.target.value)
                  }
                  placeholder="0"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-11
                    pr-4

                    text-[14px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* UNIT */}
                {quantidadeFrutasNumber > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-violet-600
                    "
                  >
                    un
                  </div>
                )}
              </div>
            </div>
            {/* MÉDIA */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Média
                </span>

                {mediaFruta > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-emerald-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-emerald-600
                      "
                    >
                      cálculo
                    </span>
                  </div>
                )}
              </div>

              {/* DISPLAY */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.10),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-emerald-300/28

                  hover:shadow-[0_10px_30px_rgba(16,185,129,0.08)]
                "
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* LEFT ICON */}
                {/* ================================================= */}

                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-7
                    md:h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-emerald-500
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* VALUE */}
                {/* ================================================= */}

                <div
                  className="
                    relative
                    z-10

                    h-full

                    flex
                    items-center
                    gap-3

                    pl-11
                    pr-4
                  "
                >
                  <p
                    className="
                      text-[14px]
                      font-semibold

                      tracking-tight

                      text-[color:var(--foreground)]
                    "
                  >
                    {mediaFruta > 0 ? `${formatDecimalBR(mediaFruta)} kg` : "-"}
                  </p>

                  {mediaFruta > 0 && (
                    <span
                      className="
                        text-[10.5px]
                        font-medium

                        tracking-[0.10em]

                        uppercase

                        text-emerald-600
                      "
                    >
                      média
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================= */}
        {/* FINANCEIRO */}
        {/* ================================================= */}

        <div data-step="4"
          className="
            col-span-1
            @3xl:col-span-2
            @5xl:col-span-3

            relative
            overflow-hidden

            rounded-[18px]
            xl:rounded-[16px]

            border
            border-[color:var(--border-strong)]

            bg-[linear-gradient(180deg,rgba(255,255,255,0.74),rgba(248,250,252,0.56))]

            backdrop-blur-xl

            p-3
            xl:p-3

            shadow-[0_10px_30px_rgba(15,23,42,0.06)]

            transition-all
            duration-300

            hover:border-black/25

            hover:shadow-[0_26px_70px_rgba(15,23,42,0.12)]
          "
        >
          {/* ================================================= */}
          {/* FX */}
          {/* ================================================= */}

          <div className="absolute inset-0 pointer-events-none">
            {/* GLOW */}
            <div
              className="
                absolute
                inset-0

                opacity-0
                group-hover:opacity-100

                transition-all
                duration-700

                bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.08),transparent_58%)]
              "
            />

            {/* LIGHT */}
            <div
              className="
                absolute
                inset-0

                bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent_35%)]
              "
            />

            {/* TOP LINE */}
            <div
              className="
                absolute
                inset-x-0
                top-0
                h-[1px]

                bg-gradient-to-r
                from-transparent
                via-white/30
                to-transparent
              "
            />
          </div>

          {/* ================================================= */}
          {/* HEADER */}
          {/* ================================================= */}

          <div
            className="
              relative
              z-10

              flex
              flex-col
              sm:flex-row

              sm:items-center
              justify-between

              gap-3

              mb-2.5
            "
          >
            {/* ============================================= */}
            {/* LEFT */}
            {/* ============================================= */}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <div
                    className="
                      w-[7px]
                      h-[7px]

                      rounded-full

                      bg-emerald-500
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-0

                      rounded-full

                      bg-emerald-500/60

                      blur-[4px]
                    "
                  />
                </div>

                <p
                  className="
                    text-[10.5px]

                    uppercase

                    tracking-[0.12em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  fechamento
                </p>
              </div>

              <h3
                className="
                  mt-2

                  text-[24px]

                  sm:text-[22px]

                  xl:text-[20px]

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                Valores da venda
              </h3>
            </div>

            {/* ============================================= */}
            {/* STATUS */}
            {/* ============================================= */}

            <div
              className="
                relative
                overflow-hidden

                flex
                items-center
                gap-2

                h-[42px]
                xl:h-[40px]

                px-3

                rounded-full

                border
                border-emerald-300/70

                bg-[linear-gradient(180deg,rgba(16,185,129,0.12),rgba(16,185,129,0.06))]

                backdrop-blur-md

                shadow-[0_10px_30px_rgba(16,185,129,0.08)]
              "
            >
              {/* FX */}
              <div
                className="
                  absolute
                  inset-0

                  bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                "
              />

              {/* DOT */}
              <div className="relative z-10">
                <div
                  className="
                    w-[6px]
                    h-[6px]

                    rounded-full

                    bg-emerald-500
                  "
                />

                <div
                  className="
                    absolute
                    inset-0

                    rounded-full

                    bg-emerald-500

                    animate-ping

                    opacity-40
                  "
                />
              </div>

              {/* TEXT */}
              <span
                className="
                  relative
                  z-10

                  text-[11px]
                  font-medium

                  tracking-[0.12em]

                  uppercase

                  text-emerald-600
                "
              >
                financeiro
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {/* PREÇO DA MELANCIA */}
            <div className="space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Preço da melancia
                </span>

                {precoMelancia > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-emerald-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-emerald-600
                      "
                    >
                      financeiro
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  xl:h-[40px]

                  rounded-[18px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.10),rgba(255,255,255,0.72))]

                  backdrop-blur-md

                  transition-all
                  duration-300

                  hover:border-emerald-300/28

                  focus-within:border-emerald-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
                "
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* LEFT ICON */}
                {/* ================================================= */}

                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <span
                    className="
                      text-[11px]
                      font-semibold

                      text-emerald-600
                    "
                  >
                    R$
                  </span>
                </div>

                {/* ================================================= */}
                {/* INPUT */}
                {/* ================================================= */}

                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Preço da melancia" value={formatCurrencyInput(precoMelanciaInput)}
                  onChange={(e) =>
                    updateCommercialText(setPrecoMelanciaInput, precoMelanciaInput, normalizeMoneyEdit(e.target.value, precoMelanciaInput, e.nativeEvent), true)
                  }
                  placeholder="0,00"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-14
                    pr-4

                    text-[17px]
                    md:text-[12px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* ================================================= */}
                {/* RIGHT LABEL */}
                {/* ================================================= */}

                {precoMelancia > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      md:text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-emerald-600
                    "
                  >
                    unitário
                  </div>
                )}
              </div>
            </div>

            {/* MELANCIA */}
            <div className="space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Melancia
                </span>

                {valorMelancia > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-emerald-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-emerald-600
                      "
                    >
                      parcial
                    </span>
                  </div>
                )}
              </div>

              {/* DISPLAY */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[46px]

                  rounded-[18px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-md

                  transition-all
                  duration-300

                  hover:border-emerald-300/24

                  hover:shadow-[0_10px_30px_rgba(16,185,129,0.08)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <span
                    className="
                      text-[11px]
                      font-semibold

                      text-emerald-600
                    "
                  >
                    R$
                  </span>
                </div>

                {/* VALUE */}
                <div
                  className="
                    relative
                    z-10

                    h-full

                    flex
                    items-center
                    justify-between

                    pl-14
                    pr-4
                  "
                >
                  <p
                    className="
                      text-[14px]
                      md:text-[12px]
                      font-semibold

                      tracking-tight

                      text-[color:var(--foreground)]
                    "
                  >
                    {formatCurrency(valorMelancia)}
                  </p>

                  {valorMelancia > 0 && (
                    <span
                      className="
                        text-[11px]
                        font-medium

                        tracking-[0.12em]

                        uppercase

                        text-emerald-600
                      "
                    >
                      bruto
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* VALOR DO FRETE */}
            <div className="space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Valor do frete
                </span>

                {freteTotal > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-amber-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-amber-600
                      "
                    >
                      logística
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  xl:h-[40px]

                  rounded-[18px]

                  border
                  border-amber-300/70

                  bg-[linear-gradient(180deg,rgba(251,191,36,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-md

                  transition-all
                  duration-300

                  hover:border-amber-300/24

                  focus-within:border-amber-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(251,191,36,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    rounded-full

                    bg-amber-500/12

                    border
                    border-amber-300/70
                  "
                >
                  <span
                    className="
                      text-[11px]
                      font-semibold

                      text-amber-600
                    "
                  >
                    R$
                  </span>
                </div>

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Valor do frete" value={formatCurrencyInput(freteTotalInput)}
                  onChange={(e) =>
                    updateCommercialText(setFreteTotalInput, freteTotalInput, normalizeMoneyEdit(e.target.value, freteTotalInput, e.nativeEvent), true)
                  }
                  placeholder="0,00"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-14
                    pr-4

                    text-[14px]
                    md:text-[12px]

                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* RIGHT LABEL */}
                {freteTotal > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      md:text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-amber-600
                    "
                  >
                    frete
                  </div>
                )}
              </div>
            </div>
            {/* TOTAL */}
            <div className="space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Total
                </span>

                <div
                  className="
                    flex
                    items-center
                    gap-1.5
                  "
                >
                  <div
                    className={`
                      w-[4px]
                      h-[4px]

                      rounded-full

                      ${
                        hasValue
                          ? "bg-emerald-500"
                          : "bg-[color:var(--muted-soft)]"
                      }
                    `}
                  />

                  <span
                    className={`
                      text-[10.5px]

                      uppercase

                      tracking-[0.12em]

                      ${
                        hasValue
                          ? "text-emerald-600"
                          : "text-[color:var(--muted-soft)]"
                      }
                    `}
                  >
                    {hasValue ? "live" : "standby"}
                  </span>
                </div>
              </div>

              {/* TOTAL CARD */}
              <div
                className={`
                  group
                  relative
                  overflow-hidden

                  h-[72px]
                  md:h-[62px]

                  rounded-[22px]

                  border

                  backdrop-blur-md

                  transition-all
                  duration-300

                  ${
                    hasValue
                      ? `
                        border-emerald-300/70

                        bg-[linear-gradient(180deg,rgba(16,185,129,0.14),rgba(255,255,255,0.78))]

                        shadow-[0_18px_50px_rgba(16,185,129,0.14)]

                        hover:border-emerald-300/30
                      `
                      : `
                        border-[color:var(--border-strong)]

                        bg-[linear-gradient(180deg,rgba(255,255,255,0.78),rgba(248,250,252,0.62))]

                        shadow-[0_12px_34px_rgba(15,23,42,0.06)]

                        hover:border-black/25
                      `
                  }
                `}
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className={`
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      ${
                        hasValue
                          ? `
                            bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.14),transparent_58%)]
                          `
                          : `
                            bg-[radial-gradient(circle_at_85%_12%,rgba(255,255,255,0.10),transparent_58%)]
                          `
                      }
                    `}
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* CONTENT */}
                {/* ================================================= */}

                <div
                  className="
                    relative
                    z-10

                    h-full

                    flex

                    flex-col

                    sm:flex-row

                    sm:items-center

                    justify-between

                    gap-2

                    px-4
                  "
                >
                  {/* LEFT */}
                  <div className="flex items-center gap-3">
                    {/* ICON */}
                    <div
                      className={`
                        flex
                        items-center
                        justify-center

                        w-10
                        h-10

                        md:w-9
                        md:h-9

                        rounded-full

                        border

                        ${
                          hasValue
                            ? `
                              border-emerald-300/70
                              bg-emerald-500/12
                            `
                            : `
                              border-[color:var(--border-strong)]
                              bg-white/10
                            `
                        }
                      `}
                    >
                      <span
                        className={`
                          text-[14px]
                          md:text-[12px]
                          font-semibold

                          ${
                            hasValue
                              ? "text-emerald-600"
                              : "text-[color:var(--muted-soft)]"
                          }
                        `}
                      >
                        R$
                      </span>
                    </div>

                    {/* VALUE */}
                    <div>
                      <p
                        className={`
                          text-[24px]

                          sm:text-[22px]
                          md:text-[20px]
                          font-semibold

                          tracking-[-0.05em]

                          ${
                            hasValue
                              ? "text-emerald-700"
                              : "text-[color:var(--foreground)]"
                          }
                        `}
                      >
                        {formatCurrency(valorTotal)}
                      </p>
                    </div>
                  </div>

                  {/* RIGHT */}
                  <div
                    className={`
                      flex
                      items-center
                      gap-2

                      px-3
                      py-2

                      rounded-full

                      border

                      ${
                        hasValue
                          ? `
                            border-emerald-300/70
                            bg-emerald-500/10
                          `
                          : `
                            border-[color:var(--border-strong)]
                            bg-white/10
                          `
                      }
                    `}
                  >
                    {/* DOT */}
                    <div className="relative">
                      <div
                        className={`
                          w-[6px]
                          h-[6px]

                          rounded-full

                          ${
                            hasValue
                              ? "bg-emerald-500"
                              : "bg-[color:var(--muted-soft)]"
                          }
                        `}
                      />

                      {hasValue && (
                        <div
                          className="
                            absolute
                            inset-0

                            rounded-full

                            bg-emerald-500

                            animate-ping

                            opacity-40
                          "
                        />
                      )}
                    </div>

                    {/* TEXT */}
                    <span
                      className={`
                        text-[11px]
                        md:text-[11px]

                        font-medium

                        tracking-[0.14em]

                        uppercase

                        ${
                          hasValue
                            ? "text-emerald-600"
                            : "text-[color:var(--muted-soft)]"
                        }
                      `}
                    >
                      {hasValue ? "calculado" : "aguardando"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================= */}
        {/* CONFIRMAÇÃO COMERCIAL + OBSERVAÇÕES (junto dos valores; mesmos campos e handlers) */}
        {/* ============================================= */}

        <div data-step="4" className="col-span-full relative z-10 min-w-0 space-y-3 rounded-[16px] border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
        {isEditMode && <label className="block text-sm font-medium">Motivo da alteração comercial ou financeira<textarea value={motivoAlteracao} maxLength={2000} onChange={e=>setMotivoAlteracao(e.target.value)} className="mt-1 min-h-20 w-full rounded-xl border p-3"/><span className="text-xs text-slate-600">Obrigatório quando houver alteração comercial efetiva.</span></label>}
          <CommercialConfirmation
            value={confirmacaoComercial}
            onChange={(value) => { setConfirmacaoComercial(value); setNegotiating(value === ConfirmacaoComercial.NEGOCIAR); }}
            label="valor da mercadoria; frete e ICMS deduzidos no total"
            creation={!isEditMode}
          />
          {negotiating && (
            <label className="block text-sm space-y-2">
              <span>Valor negociado da mercadoria (R$)</span>
              <input className="input-base" inputMode="decimal"
                aria-label="Valor negociado da mercadoria" value={formatCurrencyInput(valorNegociadoInput)}
                onChange={(event) => { const next = normalizeMoneyEdit(event.target.value, valorNegociadoInput, event.nativeEvent); if (parseCurrency(next) !== parseCurrency(valorNegociadoInput)) setConfirmacaoComercial(undefined); setValorNegociadoInput(next); }} />
            </label>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm space-y-2">
              <span>ICMS / outros (R$, opcional)</span>
              <input className="input-base" inputMode="numeric" aria-label="ICMS / outros da venda" placeholder="0,00"
                value={formatCurrencyInput(icmsInput)}
                onChange={(event) => updateCommercialText(setIcmsInput, icmsInput, normalizeMoneyEdit(event.target.value, icmsInput, event.nativeEvent), true)} />
            </label>
            <label className="block text-sm space-y-2">
              <span>{isEditMode ? "Novo vencimento (em branco mantém o atual)" : "Vencimento (opcional)"}</span>
              <input type="date" className="input-base" aria-label="Vencimento da venda" value={vencimento} onChange={(event) => setVencimento(event.target.value)} />
            </label>
          </div>
          <label className="block text-sm space-y-2">
            <span>Observações</span>
            <textarea className="input-base min-h-[88px]" rows={3}
              value={observacoes} onChange={(event) => setObservacoes(event.target.value)} />
          </label>
        </div>

        {/* ============================================= */}
        {/* FEEDBACK */}
        {/* ============================================= */}

        <div
          className="
                col-span-1
                @5xl:col-span-3

                relative
                z-10

                flex
                flex-col
                justify-between

                gap-4
              "
        >
          {/* ========================================= */}
          {/* ERRO */}
          {/* ========================================= */}

          {error && (
            <div
              className="
                    relative
                    overflow-hidden

                    px-3
                    py-2.5

                    rounded-[18px]

                    border
                    border-red-200

                    bg-[linear-gradient(135deg,rgba(254,242,242,0.96),rgba(254,226,226,0.88))]

                    shadow-[0_10px_24px_rgba(239,68,68,0.10)]
                  "
            >
              {/* FX */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-0 opacity-[0.04] bg-[radial-gradient(circle,rgba(239,68,68,0.7)_1px,transparent_1px)] bg-[size:18px_18px]" />

                <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-red-300/60 to-transparent" />
              </div>

              <div className="relative z-10 flex items-start gap-2">
                {/* DOT */}
                <div className="mt-[3px] relative shrink-0">
                  <div className="w-[7px] h-[7px] rounded-full bg-red-500" />

                  <div className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-40" />
                </div>

                {/* CONTENT */}
                <div className="min-w-0">
                  <p
                    className="
                          text-[10.5px]
                          uppercase
                          tracking-[0.18em]

                          text-red-500/80
                        "
                  >
                    Erro operacional
                  </p>

                  <p
                    className="
                          mt-1.5

                          text-[12px]
                          md:text-[11px]
                          leading-relaxed

                          font-medium

                          text-red-700
                        "
                  >
                    {error}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ========================================= */}
          {/* SUCCESS */}
          {/* ========================================= */}

          {success && (
            <div
              className="
      flex
      w-full
      xl:justify-center
    "
            >
              <div
                className="
        flex

        items-center

        justify-center

        gap-2

        w-full

        max-w-[220px]

        min-h-[42px]

        px-5
        py-2

        rounded-full

        border
        border-emerald-200/80

        bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(248,250,252,0.86))]

        backdrop-blur-xl

        shadow-[0_10px_30px_rgba(16,185,129,0.08)]

        animate-in
        fade-in
        duration-300
      "
              >
                <div
                  className="
          flex
          items-center
          justify-center

          w-6
          h-6

          rounded-full

          bg-emerald-500
        "
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="w-3.5 h-3.5 text-white"
                  >
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M16.704 5.29a1 1 0 010 1.42l-7.2 7.2a1 1 0 01-1.414 0L3.296 9.116a1 1 0 111.414-1.414l4.087 4.086 6.493-6.497a1 1 0 011.414 0z"
                    />
                  </svg>
                </div>

                <span
                  className="
          min-w-0
          whitespace-normal

          text-center
          text-[11px]
          leading-tight

          font-medium
          tracking-[0.01em]

          text-emerald-700
        "
                >
                  {successClientePendente
                    ? "Venda registrada • Cliente pendente"
                    : "Venda Finalizada"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* REVISÃO (mobile/tablet): leitura dos valores já calculados acima, sem nova fórmula */}
        <section data-step="5" data-step-review aria-labelledby={`${formRootId}-revisao`} className="col-span-full relative z-10 min-w-0 rounded-[16px] border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
          <h3 id={`${formRootId}-revisao`} className="mb-2 text-[15px] font-semibold">Revisão da venda</h3>
          <ReviewList rows={revisaoVenda} />
          <div className="mt-2">
            <PendingFields items={pendenciasVenda} onGo={goToStep} />
          </div>
        </section>

        {!isEditMode && success && !successClientePendente && romaneioSalvo && (
          <div className="col-span-full relative z-10 min-w-0">
            <RomaneioShareActions key={romaneioSalvo.documentUrl} {...romaneioSalvo} />
          </div>
        )}

        {/* ============================================= */}
        {/* BOTÃO FINAL */}
        {/* ============================================= */}

        <div data-step="5"
          className="
                col-span-1
                @5xl:col-span-3

                flex
                flex-col
                gap-3

                -translate-y-0

              "
        >

          {!isEditMode && !cliente && confirmandoSemCliente && (
            <div
              className="
                w-full
                xl:w-[340px]

                rounded-[16px]

                border
                border-amber-200

                bg-amber-50

                px-4
                py-3
              "
            >
              <p className="text-sm font-semibold text-amber-900">
                Registrar venda sem cliente?
              </p>

              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                A venda será registrada agora e movimentará estoque e
                financeiro. Pagamento, faturamento e romaneio ficarão bloqueados
                até um cliente ser vinculado.
              </p>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setConfirmandoSemCliente(false)}
                  disabled={saving}
                  className="h-11 w-full rounded-xl border border-amber-200 bg-white px-3 text-sm font-medium text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Voltar
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void handleSubmit("SEM_CLIENTE");
                  }}
                  disabled={!podeRegistrarSemCliente}
                  className="h-11 w-full rounded-xl border border-amber-700 bg-amber-700 px-3 text-sm font-semibold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Registrando..." : "Confirmar registro"}
                </button>
              </div>
            </div>
          )}

          <motion.button
            whileTap={{
              scale: 0.985,
            }}
            onClick={() => {
              void handleSubmit("NORMAL");
            }}
            disabled={
              saving ||
              !cliente ||
              !pesoBrutoNumber ||
              !precoMelancia ||
              (!isEditMode && !quantidadeFrutasNumber) ||
              !valorTotal ||
              !numerosOperacionaisValidos
            }
            className={`hidden 
                  group
                  relative
                  overflow-hidden

                  w-full

                  xl:w-[340px]

                  h-[56px]

                  xl:h-[50px]

                  rounded-[16px]

                  border

                  backdrop-blur-sm

                  transition-all
                  duration-500

                  ${
                    saving ||
                    !cliente ||
                    !pesoBrutoNumber ||
                    !precoMelancia ||
                    (!isEditMode && !quantidadeFrutasNumber) ||
                    !valorTotal ||
                    !numerosOperacionaisValidos
                      ? `
  border-[color:var(--border-strong)]

  bg-[linear-gradient(135deg,#0f172a,#1e293b)]

  text-white

  shadow-[0_10px_28px_rgba(15,23,42,0.22)]

  opacity-60
  cursor-not-allowed
`
                      : `
                        border-emerald-300/70

                        bg-[linear-gradient(135deg,#059669,#047857)]

                        text-white

                        shadow-[0_14px_36px_rgba(16,185,129,0.20)]

                        hover:translate-y-[-2px]

                        hover:shadow-[0_34px_90px_rgba(16,185,129,0.42)]

                        active:scale-[0.985]
                      `
                  }
                `}
          >
            {/* ================================================= */}
            {/* FX */}
            {/* ================================================= */}

            {!creating &&
              !(
                !cliente ||
                !pesoBrutoNumber ||
                !precoMelancia ||
                (!isEditMode && !quantidadeFrutasNumber) ||
                !valorTotal ||
                !numerosOperacionaisValidos
              ) && (
                <>
                  {/* SHINE */}
                  <div
                    className="
                          absolute
                          inset-0

                          opacity-0
                          group-hover:opacity-100

                          transition-all
                          duration-1000

                          bg-[linear-gradient(120deg,transparent,rgba(255,255,255,0.18),transparent)]

                          translate-x-[-140%]
                          group-hover:translate-x-[140%]
                        "
                  />

                  {/* GLOW */}
                  <div
                    className="
                          absolute
                          inset-0

                          
                          group-hover:opacity-100

                          transition-all
                          duration-500

                          bg-[radial-gradient(circle_at_82%_18%,rgba(255,255,255,0.22),transparent_60%)]
                        "
                  />

                  {/* TOP LIGHT */}
                  <div
                    className="
                          absolute
                          inset-x-0
                          top-0
                          h-[1px]

                          bg-gradient-to-r
                          from-transparent
                          via-white/50
                          to-transparent
                        "
                  />
                </>
              )}

            {/* ================================================= */}
            {/* CONTEÚDO */}
            {/* ================================================= */}

            <div
              className="
  relative
  z-10

  h-full

  flex
  justify-center
  xl:justify-between


  gap-4

  px-4
"
            >
              {/* ============================================= */}
              {/* TOP */}
              {/* ============================================= */}

              <div className="flex items-center justify-between gap-4">
                {/* STATUS */}
                <div className="flex items-center gap-2">
                  {/* DOT */}
                  <div
                    className={`
        w-[8px]
        h-[8px]

        rounded-full

        shrink-0

        ${saving ? "bg-white" : "bg-emerald-300"}
      `}
                  />

                  {/* LABEL */}
                  <div className="flex items-center gap-1 leading-none">
                    <span
                      className="
          text-[10.5px]

          uppercase

          tracking-[0.16em]

          text-white/72
        "
                    >
                      operação
                    </span>

                    <div
                      className="
          w-[3px]
          h-[3px]

          rounded-full

          bg-white/20
        "
                    />

                    <span
                      className="
          text-[11px]
          font-medium

          tracking-tight

          text-white/88
        "
                    >
                      Prévia</span>
                  </div>
                </div>

                {/* BADGE */}
                <div
                  className="
  shrink-0

  flex
  items-center
  gap-1

  h-[22px]

  px-1.8

  rounded-full

  border
  border-white/80

  bg-white/[0.04]
"
                >
                  <div
                    className="
        w-[3.5px]
        h-[3.5px]

        rounded-full

        bg-white/80
      "
                  />

                  <span
                    className="
        text-[10.5px]

        uppercase

        tracking-[0.14em]

        text-white/72
      "
                  >
                    venda
                  </span>
                </div>
              </div>

              {/* ============================================= */}
              {/* CENTER */}
              {/* ============================================= */}

              <div className="flex items-center gap-3">
                {/* LOADER */}
                {creating && (
                  <div
                    className="
                          shrink-0

                          w-4
                          h-4

                          border-[2px]
                          border-white/20
                          border-t-white

                          rounded-full

                          animate-spin
                        "
                  />
                )}

                {/* TEXT */}
                <div className="space-y-0">
                  <span
                    className="
                          block

                          text-[18px]

                          sm:text-[17px]
                          xl:text-[17px]

                          font-semibold

                          leading-none

                          tracking-tight
                        "
                  >
                    {saving ? "Registrando venda..." : "Finalizar venda"}
                  </span>
                </div>
              </div>
            </div>
          </motion.button>

          {!isEditMode && !cliente && !confirmandoSemCliente && (
            <button
              type="button"
              onClick={() => setConfirmandoSemCliente(true)}
              disabled={!podeRegistrarSemCliente}
              className="
                h-11
                w-full
                xl:w-[340px]

                rounded-xl

                border
                border-amber-200

                bg-amber-50

                px-4

                text-sm
                font-medium

                text-amber-800

                transition
                hover:bg-amber-100

                disabled:cursor-not-allowed
                disabled:opacity-60
              "
            >
              Registrar sem cliente
            </button>
          )}
        </div>
      </div>

      {/* RODAPÉ DE ETAPAS (mobile/tablet): navegação + resumo já calculado */}
      <FormStepFooter always action={<button type="button" onClick={() => {
              void handleSubmit("NORMAL");
            }} disabled={
              saving ||
              !cliente ||
              !pesoBrutoNumber ||
              !precoMelancia ||
              (!isEditMode && !quantidadeFrutasNumber) ||
              !valorTotal ||
              !numerosOperacionaisValidos
            } className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">Confirmar venda</button>}
        current={formStep}
        total={VENDA_STEPS.length}
        flush={isEditMode}
        onBack={() => goToStep(Math.max(1, formStep - 1))}
        onNext={() => goToStep(Math.min(VENDA_STEPS.length, formStep + 1))}
        summary={
          <div className="grid grid-cols-2 gap-3">
            <SummaryPair label="Peso líquido" value={formatKgDisplay(pesoLiquido)} />
            <SummaryPair label="Total da venda" value={formatCurrency(valorTotal)} tone="brand" />
          </div>
        }
      />
    </motion.div>
  );
}
