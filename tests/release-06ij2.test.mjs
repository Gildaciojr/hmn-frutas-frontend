import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("dashboards operacionais não renderizam os blocos gerenciais", () => {
  const dashboard = read("app/dashboard/page.tsx");
  assert.doesNotMatch(dashboard, /PainelAnalitico|VisaoGeral|IndicadoresAtividade/);
  const painel = read("src/modules/painel/PainelAnalitico.tsx");
  assert.doesNotMatch(painel, /Reconstrução do estoque|evolucaoEstoque/);
});

test("menu Mais e cabeçalho levam às duas áreas gerenciais com rotas próprias", () => {
  const nav = read("src/ui/layout/AppNavigation.tsx");
  assert.match(nav, /router\.push\(target === "VISAO_GERAL" \? "\/visao-geral" : "\/indicadores"\)/);
  const mais = read("src/ui/layout/BottomNav.tsx");
  assert.match(mais, /key:"VISAO_GERAL",label:"Visão geral"/);
  assert.match(mais, /key:"INDICADORES",label:"Indicadores e atividade"/);
  assert.match(read("middleware.ts"), /\/visao-geral/);
  assert.match(read("app/visao-geral/page.tsx"), /<VisaoGeral \/>/);
  assert.match(read("app/indicadores/page.tsx"), /<IndicadoresAtividade \/>/);
});

test("Visão geral consulta só estoque e títulos; indicadores só os dados de período", () => {
  const painel = read("src/modules/painel/PainelAnalitico.tsx");
  assert.match(painel, /useHistoricoEstoque\(true, visao\)/);
  assert.match(painel, /useTitulos\("pagar", enabled && visao\)/);
  assert.match(painel, /enabled: enabled && !visao/);
});

test("Estoque concentra a evolução do estoque com explicação sob demanda", () => {
  const estoque = read("src/modules/painel/EstoqueDetalhe.tsx");
  assert.match(estoque, /Evolução do estoque/);
  assert.match(estoque, /aria-label="Sobre este gráfico"/);
  assert.match(estoque, /evolucaoEstoque\(lista, periodo\)/);
});
