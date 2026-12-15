/** Coleta os dados atuais da API a cada emissão: não há PDF em cache. */
import { acordosDe } from "./acordos-relatorio";
import { searchCompras, type SearchCompraParams } from "@/modules/compras-relatorios/services/compras-relatorios.service";
import { searchVendas, type SearchVendaParams } from "@/modules/vendas-relatorios/services/vendas-relatorios.service";
import { getVenda, type Venda } from "@/modules/vendas/services/vendas.service";
import { describeFilters } from "@/modules/relatorios/analytical-export";
import { collectReport } from "@/shared/report-export/report-export";
import { getBusinessTodayYmd } from "@/shared/utils/report-period";

import {
  montarRelatorioCompras,
  montarRelatorioVendas,
  type RelatorioCargas,
} from "./cargas-report";
import { criarPdfCargas } from "./cargas-report-pdf";

const LOTE = 6;

export async function coletarCargasCompras(
  filtros: SearchCompraParams,
  arredondar: boolean,
): Promise<RelatorioCargas> {
  const { items } = await collectReport((page, pageSize) =>
    searchCompras({ ...filtros, page, pageSize }),
  );
  return montarRelatorioCompras(
    items,
    describeFilters({
      ...filtros,
      fornecedor:
        filtros.fornecedor ??
        (filtros.fornecedorId ? items[0].fornecedor?.nome : undefined),
      fazenda:
        filtros.fazenda ??
        (filtros.fazendaId ? items[0].fazendaFornecedor?.nome : undefined),
    }),
    arredondar,
    await acordosDe(items),
  );
}

export async function coletarCargasVendas(
  filtros: SearchVendaParams,
  arredondar: boolean,
  cliente?: string,
): Promise<RelatorioCargas> {
  const { items } = await collectReport((page, pageSize) =>
    searchVendas({ ...filtros, page, pageSize }),
  );
  // O detalhe existente traz pesos, títulos e pagamentos de cada venda.
  const vendas: Venda[] = [];
  for (let inicio = 0; inicio < items.length; inicio += LOTE) {
    vendas.push(
      ...(await Promise.all(
        items.slice(inicio, inicio + LOTE).map(async (item) => {
          const venda = await getVenda(item.id);
          if (venda.id !== item.id || (filtros.clienteId && venda.clienteId !== filtros.clienteId)) {
            throw new Error("A pessoa da operação mudou durante a emissão. Gere novamente o relatório.");
          }
          return venda;
        }),
      )),
    );
  }
  return montarRelatorioVendas(
    vendas,
    describeFilters(
      filtros,
      filtros.clienteId
        ? `Cliente: ${cliente || vendas[0].cliente?.nome || vendas[0].clienteNomeSnapshot}`
        : undefined,
    ),
    arredondar,
    await acordosDe(vendas),
  );
}

async function lerLogo(): Promise<string | null> {
  try {
    const resposta = await fetch("/logo-hmn.png");
    if (!resposta.ok) return null;
    const blob = await resposta.blob();
    return await new Promise<string | null>((resolve) => {
      const leitor = new FileReader();
      leitor.onload = () =>
        resolve(typeof leitor.result === "string" ? leitor.result : null);
      leitor.onerror = () => resolve(null);
      leitor.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function baixarRelatorioCargas(relatorio: RelatorioCargas) {
  const doc = await criarPdfCargas(relatorio, await lerLogo());
  doc.save(`hmn-relatorio-cargas-${relatorio.tipo}-${getBusinessTodayYmd()}.pdf`);
}
