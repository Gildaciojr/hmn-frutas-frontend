"use client";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getClientesHistoricos,
  getClienteRelatorio,
} from "@/modules/clientes/services/clientes.service";
import { getFornecedoresHistoricos } from "@/modules/fornecedores/services/fornecedores.service";
import { ClienteRelatorioCard } from "@/modules/clientes/components/ClienteRelatorioCard";
import { FornecedorHistorico } from "@/modules/fornecedores/components/FornecedorHistorico";
import { SmartSelect } from "@/shared/components/SmartSelect";
import { useDocumentActions } from "@/shared/hooks/useDocumentActions";

function ClientReport({ id }: { id: string }) {
  const report = useQuery({
    queryKey: ["cliente-relatorio", id],
    queryFn: () => getClienteRelatorio(id),
    staleTime: 0,
  });
  const { download } = useDocumentActions();
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const busy = useRef(false);
  async function pdf() {
    if (busy.current) return;
    busy.current = true;
    setPdfLoading(true);
    setPdfError(null);
    try {
      await download({
        url: `/clientes/${id}/relatorio-pdf`,
        filename: `extrato-cliente-${id}.pdf`,
      });
    } catch (cause: unknown) {
      setPdfError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível gerar o PDF. Tente novamente.",
      );
    } finally {
      busy.current = false;
      setPdfLoading(false);
    }
  }
  return (
    <ClienteRelatorioCard
      data={report.data}
      loading={report.isFetching}
      error={report.error?.message}
      onRetry={() => void report.refetch()}
      onPdf={() => void pdf()}
      pdfLoading={pdfLoading}
      pdfError={pdfError}
    />
  );
}
export function PartyReports({ kind }: { kind: "clientes" | "fornecedores" }) {
  const [id, setId] = useState("");
  const parties = useQuery({
    queryKey: ["relatorios-parceiros", kind],
    queryFn: async () => {
      if (kind === "clientes")
        return (await getClientesHistoricos()).map((item) => ({
          id: item.id,
          nome: item.nome,
          inativo: item.ativo === false,
        }));
      return (await getFornecedoresHistoricos()).map((item) => ({
        id: item.id,
        nome: [item.nome, item.sobrenome].filter(Boolean).join(" "),
        inativo: item.ativo === false,
      }));
    },
  });
  const options = (parties.data ?? []).map((item) => ({
    id: item.id,
    title: item.nome,
    badge: item.inativo ? "Inativo" : undefined,
  }));
  return (
    <section className="space-y-4 min-w-0">
      <div className="hmn-party-filters rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Relatório de {kind}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Localize e selecione{" "}
            {kind === "clientes"
              ? "um cliente para consultar o extrato consolidado."
              : "um fornecedor para consultar o histórico consolidado."}
          </p>
        </div>
        <div className="min-w-0 md:max-w-xl">
          <SmartSelect
            label={kind === "clientes" ? "Cliente" : "Fornecedor"}
            placeholder={kind === "clientes" ? "Buscar cliente" : "Buscar fornecedor"}
            emptyText="Nenhum cadastro encontrado"
            options={options}
            selectedId={id || undefined}
            loading={parties.isFetching}
            error={Boolean(parties.error)}
            onRetry={() => void parties.refetch()}
            onOpen={() => void parties.refetch()}
            onSelect={setId}
            onClear={() => setId("")}
          />
        </div>
      </div>
      {parties.error && (
        <p role="alert" className="text-sm text-red-600">
          Não foi possível carregar {kind}.{" "}
          <button
            type="button"
            onClick={() => void parties.refetch()}
            className="underline min-h-[44px]"
          >
            Tentar novamente
          </button>
        </p>
      )}
      {id ? (
        kind === "clientes" ? (
          <ClientReport key={id} id={id} />
        ) : (
          <div className="min-w-0 max-w-full overflow-x-auto">
            <FornecedorHistorico key={id} fornecedorId={id} />
          </div>
        )
      ) : (
        <p className="text-sm text-[color:var(--muted)]">
          Selecione um cadastro para consultar o relatório e gerar o PDF.
        </p>
      )}
    </section>
  );
}
