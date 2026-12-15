/** Desenho A4 do Relatório de Cargas com o jsPDF já usado nas exportações. */
import type { jsPDF } from "jspdf";

import { camposConsolidados, dinheiro, type BlocoCarga, type RelatorioCargas } from "./cargas-report";

const VERDE: [number, number, number] = [22, 101, 52];
const SUAVE: [number, number, number] = [241, 248, 243];
const TEXTO: [number, number, number] = [17, 24, 39];
const ROTULO: [number, number, number] = [91, 100, 114];
const LINHA: [number, number, number] = [218, 224, 230];
const MARGEM = 12;
const LARGURA = 186;
const LIMITE = 281;

export async function criarPdfCargas(
  relatorio: RelatorioCargas,
  logo: string | null = null,
  emitidoEm = new Date(),
): Promise<jsPDF> {
  if (!relatorio.blocos.length)
    throw new Error("Nenhum resultado para exportar. Ajuste os filtros.");
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const compras = relatorio.tipo === "compras";
  const emissao = emitidoEm.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  let y = MARGEM;

  function texto(
    valor: string | string[],
    x: number,
    posicao: number,
    tamanho: number,
    cor = TEXTO,
    negrito = false,
    align: "left" | "right" = "left",
  ) {
    doc.setFont("helvetica", negrito ? "bold" : "normal");
    doc.setFontSize(tamanho);
    doc.setTextColor(...cor);
    doc.text(valor, x, posicao, { align });
  }
  function quebrar(valor: string, largura: number, tamanho: number): string[] {
    doc.setFontSize(tamanho);
    return doc.splitTextToSize(valor, largura);
  }
  function regua(posicao: number, cor = LINHA, espessura = 0.25) {
    doc.setDrawColor(...cor);
    doc.setLineWidth(espessura);
    doc.line(MARGEM, posicao, MARGEM + LARGURA, posicao);
  }
  function novaPagina() {
    doc.addPage();
    texto("HMN Frutas · Relatório de Cargas", MARGEM, 12, 9, VERDE, true);
    texto(`Gerado em ${emissao}`, MARGEM + LARGURA, 12, 8, ROTULO, false, "right");
    regua(15, VERDE, 0.5);
    y = 20;
  }
  function reservar(altura: number) {
    if (y + altura > LIMITE) novaPagina();
  }

  // Cabeçalho da primeira página
  if (logo) doc.addImage(logo, "PNG", MARGEM, y - 2, 30, 19.6, "logo", "FAST");
  const x = logo ? MARGEM + 34 : MARGEM;
  texto("HMN FRUTAS", x, y + 3, 13, VERDE, true);
  texto("Rua Henrique Tito, 459 - St. Centro - Uruana/GO", x, y + 8, 8, ROTULO);
  texto("hmnfrutas@gmail.com", x, y + 12, 8, ROTULO);
  texto("Relatório de Cargas", MARGEM + LARGURA, y + 3, 16, TEXTO, true, "right");
  texto(
    compras ? "Compras" : "Vendas",
    MARGEM + LARGURA,
    y + 9,
    10,
    VERDE,
    true,
    "right",
  );
  texto(`Gerado em ${emissao}`, MARGEM + LARGURA, y + 14, 8, ROTULO, false, "right");
  y += 21;
  regua(y, VERDE, 0.6);
  y += 5;
  const filtros = quebrar(relatorio.filtros.join("  |  "), LARGURA, 8.5);
  texto(filtros, MARGEM, y, 8.5, ROTULO);
  y += filtros.length * 4 + 2;

  // Resumo consolidado
  const colunas = 4;
  const passo = LARGURA / colunas;
  const linhasResumo = Math.ceil(relatorio.resumo.length / colunas);
  doc.setFillColor(...SUAVE);
  doc.roundedRect(MARGEM, y, LARGURA, linhasResumo * 11 + 8, 2, 2, "F");
  texto("RESUMO", MARGEM + 4, y + 5, 8.5, VERDE, true);
  relatorio.resumo.forEach(([rotulo, valor], indice) => {
    const cx = MARGEM + 4 + (indice % colunas) * passo;
    const cy = y + 10 + Math.floor(indice / colunas) * 11;
    texto(rotulo, cx, cy, 7, ROTULO);
    texto(valor, cx, cy + 4.5, 10, TEXTO, true);
  });
  y += linhasResumo * 11 + 14;

  function bloco(carga: BlocoCarga) {
    const parceiro = quebrar(
      `${compras ? "Fornecedor" : "Cliente"}: ${carga.parceiro}${carga.complemento ? `  ·  ${carga.complemento}` : ""}`,
      LARGURA,
      9,
    );
    const linhas = Math.ceil(carga.campos.length / colunas);
    const obs = carga.observacoes
      ? quebrar(`Obs.: ${carga.observacoes}`, LARGURA, 8)
      : [];
    const corpo = 5.5 + parceiro.length * 4.2 + linhas * 9;
    // Observação longa pode continuar na página seguinte; os dados não.
    reservar(corpo + Math.min(obs.length, 4) * 3.6 + 4);
    texto(carga.codigo, MARGEM, y, 11, VERDE, true);
    const largura = doc.getTextWidth(carga.codigo);
    texto(`${carga.data}  ·  ${carga.placa}`, MARGEM + largura + 4, y, 9, ROTULO);
    texto(carga.situacao, MARGEM + LARGURA, y, 9, TEXTO, true, "right");
    y += 5.5;
    texto(parceiro, MARGEM, y, 9);
    y += parceiro.length * 4.2 + 1;
    carga.campos.forEach(([rotulo, valor], indice) => {
      const cx = MARGEM + (indice % colunas) * passo;
      const cy = y + Math.floor(indice / colunas) * 9;
      texto(rotulo, cx, cy, 6.8, ROTULO);
      texto(valor, cx, cy + 4, 9, TEXTO, rotulo.startsWith("Total"));
    });
    y += linhas * 9 - 1;
    for (const linha of obs) {
      reservar(4);
      texto(linha, MARGEM, y, 8, ROTULO);
      y += 3.6;
    }
    regua(y);
    y += 6;
  }

  texto(compras ? "CARGAS" : "VENDAS", MARGEM, y, 9.5, VERDE, true);
  y += 6;
  relatorio.blocos.forEach(bloco);

  // Composição consolidada: pagamentos e ajustes nunca aparecem rateados nos blocos.
  if (relatorio.consolidacao?.acordos.length) {
    const c = relatorio.consolidacao;
    reservar(18);
    texto("FECHAMENTO FINANCEIRO CONSOLIDADO", MARGEM, y, 10, VERDE, true); y += 6;
    const nota = quebrar("Totais de acordos incluem somente os integralmente abrangidos pelo filtro. Valores das cargas são originais; nenhum ajuste ou pagamento do acordo foi rateado.", LARGURA, 8);
    texto(nota, MARGEM, y, 8, ROTULO); y += nota.length * 4 + 3;
    for (const [rotulo, valor] of camposConsolidados(relatorio.fechamento.total, c)) {
      const linhas = quebrar(valor, 88, 9), labels = quebrar(rotulo, 88, 8.5), altura = Math.max(linhas.length, labels.length) * 4 + 3;
      reservar(altura); texto(labels, MARGEM, y, 8.5, ROTULO); texto(linhas, MARGEM + LARGURA, y, 9, TEXTO, true, "right"); y += altura;
    }
    for (const a of c.acordos) {
      reservar(25); y += 3; regua(y); y += 5;
      texto(`Acordo ${a.id.slice(0,8).toUpperCase()} · ${a.situacao}`, MARGEM, y, 9, VERDE, true); y += 5;
      const nota = a.escopo === "PARCIAL" ? "Este acordo inclui outros títulos fora do filtro. Seu saldo integral não é saldo exclusivo destas cargas; não há saldo proporcional." : a.escopo === "REVERTIDO" ? "Acordo revertido. Os títulos seguem seus saldos originais." : "Acordo integralmente incluído; fechamento considerado uma única vez.";
      const linhas = quebrar(nota, LARGURA, 8); reservar(linhas.length * 4 + 3); texto(linhas, MARGEM, y, 8, ROTULO); y += linhas.length * 4 + 2;
      for (const [k,v] of a.valores) { reservar(6); texto(k,MARGEM,y,8,ROTULO); texto(v,MARGEM+LARGURA,y,9,TEXTO,true,"right"); y += 5; }
      reservar(12); texto(`Referência completa: ${a.id}`,MARGEM,y,7.5,ROTULO); y += 5;
      doc.setTextColor(...VERDE); doc.setFontSize(8); doc.textWithLink("Acessar acordo completo no Financeiro",MARGEM,y,{url:a.acesso}); y += 7;
    }
    if (relatorio.fechamento.arredondado && c.saldoEfetivo !== null) {
      reservar(15); texto("Arredondamento somente informativo; negocie no Financeiro para produzir efeito real.",MARGEM,y,7.5,ROTULO); y += 5;
    }
  } else {
  // Fechamento financeiro
  const { total, quitado, saldo, arredondado } = relatorio.fechamento;
  const linhasFinais: [string, string][] = [
    [compras ? "Total das compras" : "Total das vendas", dinheiro(total)],
    [compras ? "Valor pago" : "Valor recebido", dinheiro(quitado)],
    ["Saldo exato", dinheiro(saldo)],
  ];
  const emAcordo = relatorio.resumo.find(([rotulo]) =>
    rotulo.startsWith("A quitar em "),
  );
  if (emAcordo) {
    linhasFinais.push([`${emAcordo[0]} (fora do saldo exato)`, emAcordo[1]]);
  }
  if (arredondado) {
    linhasFinais.push(
      ["Saldo arredondado (informativo)", dinheiro(arredondado.saldo)],
      ["Diferença do arredondamento", dinheiro(arredondado.diferenca)],
    );
  }
  const altura = 10 + linhasFinais.length * 6 + (arredondado ? 6 : 0);
  reservar(altura);
  doc.setFillColor(...SUAVE);
  doc.roundedRect(MARGEM, y - 3, LARGURA, altura, 2, 2, "F");
  texto("FECHAMENTO FINANCEIRO", MARGEM + 4, y + 2, 9, VERDE, true);
  y += 8;
  for (const [rotulo, valor] of linhasFinais) {
    texto(rotulo, MARGEM + 4, y, 9, ROTULO);
    texto(valor, MARGEM + LARGURA - 4, y, 11, TEXTO, true, "right");
    y += 6;
  }
  if (arredondado) {
    texto(
      "O arredondamento não altera títulos, pagamentos nem valores registrados e não representa quitação.",
      MARGEM + 4,
      y,
      7.5,
      ROTULO,
    );
  }

  }

  const paginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina++) {
    doc.setPage(pagina);
    texto("HMN Frutas", MARGEM, 290, 7.5, ROTULO);
    texto(
      `Página ${pagina} de ${paginas}`,
      MARGEM + LARGURA,
      290,
      7.5,
      ROTULO,
      false,
      "right",
    );
  }
  return doc;
}
