# Release 06IJ.1 — Bloco B

Candidato local concluído para aceite em 15/12/2026. Branch: `fix/06ij1-premium-ui`. Base frontend exata: `5a70c7e9049b51476e4b7e2ba8abf23cef665af4`. Referência backend: `53e964a29f1a0a12c809d9599c78a522a648abee`.

## Entrega B01–B08

| Item | Resultado |
|---|---|
| B01 | Estoque físico atual em destaque; saldos acumulados a pagar/receber identificados separadamente do período; quatro ações rápidas; sete indicadores adicionais expansíveis no mobile e expostos no desktop. Os dez indicadores, três períodos e sete gráficos permanecem disponíveis. |
| B02 | Central com seletor das seis áreas; oito opções de período (os sete presets existentes e todo o período); datas apenas em Personalizado; filtros adicionais recolhidos e resumo persistente dos ativos. Resumos quantitativos em grade, resultados e exportações compactos. Filtros vazios, datas civis inclusivas, cadastros históricos e callbacks de exportação preservados. |
| B03 | Cabeçalho único Fornecedores, contagem e novo cadastro; busca e situação separados; linhas mobile com nome, telefone, UF, estado e duas ações. Colunas desktop, detalhes e financeiro preservados. |
| B04 | Modal de fornecedor com cabeçalho acessível e tabs compactas com teclado; resumo 2×2 mobile/4 colunas desktop, total comprado e limite identificados; fazendas e auditoria com ações organizadas; histórico expansível com todos os detalhes e documentos. |
| B05 | Clientes com a mesma linguagem, pesquisa/situação alinhadas, tabela desktop e linhas mobile; recebimentos/peso sob demanda; modal com resumo, saldo, histórico expansível, edição, auditoria, extrato e pagamento existentes preservados. Cadastro inativo identificado pela informação real. |
| B06 | Dois modais de estoque harmonizados: cabeçalhos, métricas, movimentos e saldo por carga. Descrições completas podem quebrar linha; diferença nominal continua nominal, físico global e nominal por carga mantêm significados distintos. Inputs de datas existentes apenas reorganizados. |
| B07 | Mais com Fornecedores, Clientes, Estoque e Financeiro, além de Cargas, seleção de módulo e sair. Destinos usam /dashboard#fornecedores, #clientes e #estoque na rota existente; sincronizam modo Zustand, foco e rolagem após hidratação. Financeiro permanece /financeiro. Menu fecha na seleção; guard de rascunhos reutilizado. |
| B08 | Removidos títulos e molduras redundantes, reduzidos vazios, melhorados ícones, quebra de valores e fechamento/foco dos modais. CSS Module restrito aos módulos do Bloco B. |

## Validação

- **167/167 testes frontend aprovados:** os 164 anteriores preservados e três regressões adicionais para filtros recolhidos, histórico inativo e seleção/limpeza de período. Loaders de quatro arquivos de teste adaptados a CSS Modules, hook de foco e novos controles; as verificações de negócio/PDF foram preservadas.
- **TypeScript:** `npx tsc --noEmit`, exit 0.
- **Build de produção:** Next 16.2.4, aprovado usando exclusivamente a configuração local e o frontend independente. Nenhum build/backend ou migration executado neste Bloco B.
- **Lint dos arquivos alterados:** exit 0, zero erros, cinco avisos legados de variáveis não usadas/dependência de memo. Sem supressões adicionadas.
- **Browser:** 204 cenas verificadas em Chromium e WebKit, nas larguras **320, 360, 390, 430 e 1366 px**, ambos os dashboards, fornecedores, quatro tabs, clientes, históricos expandidos, relatórios/resultados/filtros, Mais e seus quatro destinos, dois estoques e saldo por carga. Zero erros JS, zero overflow de página/modal e nenhum fechamento encoberto. Alvos mobile de 44 px; no desktop os 42 px existentes do fechamento do fornecedor atendem ao critério de mouse de 40 px. Esse critério foi corrigido no harness e os dois desktops revalidados; dados brutos mantidos.
- Evidências corrigiram transbordamento do cabeçalho de cliente em telas estreitas e excessos de altura em resumos/históricos. Verificação de diff sem erros de whitespace.
- **Preservação por SHA-256:** 181 arquivos backend e 235 arquivos do checkout original Claude idênticos ao registro inicial. Serviços frontend, cálculos, contratos, rotas, Prisma/migrations, dependências e builders PDF sem alterações.
- As sessões de navegador bloquearam escrita comercial, endereços externos e geração de PDFs. Somente login sintético e consultas locais; nenhuma criação/liquidação/cancelamento comercial foi executada no browser.

## Arquivos de implementação e teste

- app/dashboard/page.tsx
- app/relatorios/page.tsx
- src/modules/clientes/components/ClienteModal.tsx
- src/modules/clientes/components/ClientesTable.tsx
- src/modules/compras-relatorios/components/ComprasFiltersCard.tsx
- src/modules/compras-relatorios/components/ComprasRelatorioTable.tsx
- src/modules/compras-relatorios/components/ComprasResumoCard.tsx
- src/modules/estoque/components/EstoqueCard.tsx
- src/modules/fornecedores/components/FornecedorHistorico.tsx
- src/modules/fornecedores/components/FornecedorModal.tsx
- src/modules/fornecedores/components/FornecedoresTable.tsx
- src/modules/fornecedores/components/NovoFornecedorCard.tsx
- src/modules/painel/EstoqueDetalhe.tsx
- src/modules/painel/PainelAnalitico.tsx
- src/modules/vendas-relatorios/components/VendasFiltersCard.tsx
- src/modules/vendas-relatorios/components/VendasRelatorioTable.tsx
- src/modules/vendas-relatorios/components/VendasResumoCard.tsx
- src/modules/vendas/components/VendasAdminDashboard.tsx
- src/shared/report-export/ReportExportActions.tsx
- src/ui/layout/AppNavigation.tsx
- src/ui/layout/BottomNav.tsx
- src/ui/operational/DashboardDestination.tsx
- src/ui/operational/ReportPeriod.tsx
- src/ui/operational/operational.module.css
- tests/central-reports.test.mjs
- tests/consolidated-party-reports.test.mjs
- tests/operational-reports.test.mjs
- tests/sales-report.test.mjs

Este relatório também integra o commit. O hash final e o patch completo ficam no manifesto externo, evitando referência circular ao próprio commit.

## Integração com Claude

1. Integrar o commit do Bloco B em uma branch de integração, após revisão; não substituir o checkout original inteiro. Nenhum merge, push ou deploy foi feito nesta entrega.
2. Pontos compartilhados de apresentação: **AppNavigation.tsx**, **BottomNav.tsx**, **ReportExportActions.tsx** e os três novos arquivos de **src/ui/operational/**. Preservar o CSS Module e o receptor DashboardDestination junto aos destinos de navegação.
3. SmartSelect, ClienteSelect, FornecedorSelect, FazendaSelect, search-match e componentes estruturais de data **não foram editados**. Preservar o trabalho Claude nesses arquivos. Nos filtros consumidores, conservar os props de contexto histórico/inatividade, callbacks e IDs, ao combinar eventual alteração de datas do Claude.
4. Nenhum contrato backend novo é necessário. Aplicar o bloco sobre a base oficial indicada e repetir os testes dos arquivos sobrepostos após integrar alterações paralelas.

## Ambiente e evidências

Candidato: `frontend-codex-06ij1`, dentro do laboratório existente. Acesso: **http://127.0.0.1:58503/login**. API, PostgreSQL e gateway existentes reutilizados; somente o frontend original foi substituído em execução, sem editar seu checkout. Processo próprio: `testes/06ij1-bloco-b/serve.cjs`, PID registrado em `evidencias/06ij1-bloco-b/serve.pid`.

Galeria antes/depois: `evidencias/06ij1-bloco-b/index.html`. Matriz: `browser-results.json`. Logs: `regression-all.log`, `typescript.log`, `build.log`, `lint.log`. Prova de preservação: `preservation.json`. Todos relativos ao laboratório pai.

Para retomar o frontend original, verificar o PID/linha de comando do helper, encerrar exclusivamente sua árvore e executar o `ambiente/web.cjs` original. Não usar o launcher de ambiente para criar/reconfigurar infraestrutura. Não é necessário rollback de banco; não houve alteração comercial ou de schema neste bloco.

## Limitações

WebKit local em Windows não substitui aceite em um iPhone físico. Não foram recebidos os prints anunciados: o antes foi capturado na cópia executável, comprovadamente igual aos 235 arquivos da base oficial. PDFs não foram redesenhados nem emitidos no browser; a regressão existente de builders, filtros e exportação passou. Aviso legado do Next sobre middleware/proxy permanece fora do escopo. Aprovação visual e integração com as alterações paralelas Claude continuam sob aceite do proprietário.
