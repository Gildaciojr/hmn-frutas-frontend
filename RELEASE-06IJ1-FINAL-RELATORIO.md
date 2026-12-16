# Release 06IJ.1 — integração final e homologação local

Entrega concluída em 16/12/2026 na branch **release/06ij1-final**, no checkout independente Codex do laboratório existente. Candidato: **http://127.0.0.1:58503/login**. Publicação não executada; esta entrega encerra a preparação local.

## Integração e histórico

- Base oficial frontend: `5a70c7e9049b51476e4b7e2ba8abf23cef665af4`.
- B original preservado: `efb2b5864f8edef13c3804ffe0ac6f6f1ef75999`, branch `fix/06ij1-premium-ui`.
- A original preservado: `97c3051d33c23e57d9b98f3769ec24a212d335b7`, importado por fetch **local**, com referência `fix/06ij1-mobile-forms`.
- Cherry-pick A: `e5a5300`. Nenhum conflito. Patch-id A e importado: `b49483aa56888ad07545417298f1a5957c04f1ad`, equivalência confirmada.
- O commit final adiciona somente as correções de integração, testes e este relatório. Seu hash definitivo consta do manifesto externo e da resposta de entrega, evitando referência circular ao próprio commit.

Não houve substituição de diretórios, cópia de node_modules, nova infraestrutura ou descarte de funcionalidades de A/B.

## Matriz A01–A08 / B01–B08

A05–A08 detalham os controles de fechamento presentes no commit A importado.

| Item | Área | Resultado |
|---|---|---|
| A01 | Zoom mobile | Regras 16 px do Claude preservadas; precedência ampliada para os controles nativos/CSS Modules B. Zoom de acessibilidade liberado. |
| A02 | Datas e rodapés | Inputs nativos contidos nas colunas; datas civis; rodapés verificados com área segura simulada de 20 px. |
| A03 | Peso e frutas | Máscaras corrigidas, sem sanitização destrutiva; validação contextual estrita e limites de precisão; cursor síncrono. |
| A04 | SmartSelect | Componente A preservado: lista sem digitar, ordenação pt-BR, pesquisa, seleção/reconsulta, sem autofoco no toque. Elegibilidade existente preservada. |
| A05 | Modelo de caminhão | Seleção segmentada e campos operacionais do fechamento A preservados. |
| A06 | Numeração | Checkbox de numeração manual e geração automática existentes preservados. |
| A07 | Fechamento comercial | Total calculado apresentado sem edição indevida; negociação explícita; MANTER/RECALCULAR/NEGOCIAR preservados. |
| A08 | Informações adicionais | ICMS zero não abre a seção sozinho; vencimento/observações preenchidos mantidos; recolher não apaga estado. |
| B01 | Dashboard | Dez indicadores, sete gráficos, três períodos; estoque global e saldos acumulados identificados separadamente dos movimentos por período. |
| B02 | Relatórios | Seis áreas, oito opções de período, filtros customizados e resumos de ativos recolhidos; exportações preservadas. |
| B03 | Fornecedores | Busca, situação, novo cadastro, lista/tabela, detalhes e financeiro preservados. |
| B04 | Modal fornecedor | Dados, Fazendas, Resumo e Histórico; edição/gestão/auditoria preservadas. |
| B05 | Clientes | Lista/tabela, resumo, histórico, extrato, edição/gestão e acesso financeiro preservados. |
| B06 | Estoque | Físico global e nominal por carga distintos; perdas/avulsas/valores nominais preservados. Modal com abertura por opacidade, sem extrapolar a altura durante animação. |
| B07 | Mais / navegação | Sete destinos mantidos; fragmentos sincronizados, repetição sem duplicar histórico, reload/voltar/avançar e cancelamento de saída com rascunho validados. |
| B08 | Consistência | Layout compacto, fonte efetiva, datas, fechamento e alvos visíveis validados nas cinco larguras. |

## Correções de integridade

Entradas inválidas permanecem visíveis; a máscara não transforma sinais, letras ou frações de frutas em dígitos positivos. Pontos só são removidos como separadores de milhar válidos, ou como agrupamento proveniente de uma edição comprovada do próprio campo. Colagem ambígua não recebe essa permissão. Os parsers de entrada são separados da hidratação canônica da API; valores históricos continuam usando apiDecimalToInput.

A precisão suportada é preservada sem truncar casas. Entradas que perderiam precisão no contrato numérico JS são bloqueadas, em vez de arredondadas silenciosamente. Vazio obrigatório é inválido; vazio opcional é zero apenas nos campos que já eram opcionais. O cursor é restaurado dentro do evento, com o DOM e o estado recebendo o mesmo texto, eliminando o RAF atrasado que podia deslocá-lo durante uma edição no meio do número.

| Campo | Entrada | Exibição final | Valor canônico | Validade |
|---|---|---|---|---|
| peso | 1800 | 1.800 | 1800 | Válida; requisitos comerciais continuam aplicáveis |
| peso | 1.800 | 1.800 | 1800 | Válida; requisitos comerciais continuam aplicáveis |
| frutas | 15870 | 15.870 | 15870 | Válida; requisitos comerciais continuam aplicáveis |
| peso | 14552,6 | 14.552,6 | 14552.6 | Válida; requisitos comerciais continuam aplicáveis |
| peso | 1000,75 | 1.000,75 | 1000.75 | Válida; requisitos comerciais continuam aplicáveis |
| frutas | 12,5 | 12,5 | — | Inválida; confirmação bloqueada |
| frutas | 12.5 | 12.5 | — | Inválida; confirmação bloqueada |
| peso | -1500 | -1500 | — | Inválida; confirmação bloqueada |
| frutas | -1500 | -1500 | — | Inválida; confirmação bloqueada |
| peso | 12abc34 | 12abc34 | — | Inválida; confirmação bloqueada |
| peso | 1,2,3 | 1,2,3 | — | Inválida; confirmação bloqueada |
| peso | 18500.75 | 18500.75 | — | Inválida; confirmação bloqueada |
| peso | (vazio) | (vazio) | — | Inválida; confirmação bloqueada |
| peso | 0,0000001 | 0,0000001 | 1e-7 | Válida; requisitos comerciais continuam aplicáveis |
| peso | 1,0000000000000001 | 1,0000000000000001 | — | Inválida; confirmação bloqueada |
| frutas | 9007199254740993 | 9.007.199.254.740.993 | — | Inválida; confirmação bloqueada |

Compra, venda, compra editada e venda inicial integrada utilizam a validação contextual. As fórmulas de desconto, média, frete, preços, custos e estoque não foram modificadas. A venda parcial com diferença nominal negativa continua permitida, sem rateio automático ou reclassificação como lucro.

## Navegação e limites visuais

A scrollbar customizada de 10 px reservava largura na raiz WebKit mobile. O indicador da raiz passa a ocupar zero largura no mobile, preservando a rolagem e os containers internos; não foi adicionado overflow-x:hidden para ocultar o problema. Foram registradas **48 medições após selecionar, pesquisar, reabrir e fechar seletores**: Compras inicia em x=0, a navegação termina na largura do viewport e scrollX permanece zero, nas quatro larguras mobile de ambas as engines.

Na troca de modo dentro de /dashboard, a navegação limpa o fragmento e conclui a atualização do Zustand na própria rota, sem uma segunda transição Next que pudesse restaurar o fragmento antigo após reload. A mudança de outras rotas para o dashboard continua pelo router. A troca genérica de módulo também remove o parâmetro de origem da carga, preservando o comportamento anterior. O receptor considera hidratação, histórico e repetição de destino; a proteção de rascunhos é executada antes da troca.

O deslocamento vertical da animação do modal de estoque foi removido; abertura/fechamento por opacidade mantém o painel dentro do viewport. Foram verificadas também dimensões dos modais, alvos de fechamento, hit-testing dos rodapés, fonte efetiva e limites De/Até, além da rolagem horizontal.

## Resultado consolidado

- **217 testes executados, 217 aprovados, 0 reprovados, 0 ignorados, 0 cancelados**, extraídos de **uma execução integral** do Node após as correções finais. Resultados de execuções anteriores não foram somados. Inclui todos os testes anteriores, A, B, integridade numérica, payload e navegação.
- lote-06g-final.test.mjs usa o Prisma já instalado em **../backend/node_modules**, resolvido a partir do próprio arquivo com fileURLToPath; sem modificar o backend ou criar infraestrutura.
- TypeScript completo, ESLint dos arquivos alterados/criados, whitespace e build de produção: **exit 0**. ESLint registra **16 avisos** de variáveis/dependências de hooks; nenhum erro ou supressão adicionada. Alerta preexistente Next sobre middleware/proxy permanece.
- **Matriz de apresentação: 204 cenas**, Chromium e WebKit, **320/360/390/430/1366 px**, zero falhas e zero erros JS.
- **Matriz funcional: 50 cenários**, cinco fluxos em cada engine/largura, zero falhas e zero erros JS: navegação, histórico/relatório, venda negociada com rascunho, compra e operação integrada.
- **30 payloads reais de formulário interceptados**, sem encaminhamento das escritas ao backend. Conferidos peso, quantidade, negociação explícita, vencimento civil e composição do comando integrado. Compra+venda utiliza um único comando.
- Verificação dirigida final: oito condições aprovadas em Chromium/WebKit mobile e desktop, cobrindo o onChange real do editor (12,5 permanece inválido, sem virar 125) e a saída de /dashboard?carga para outro módulo.
- Cadastro inativo original da compra permanece selecionado e disponível na edição; outros inativos não são oferecidos em novas operações. Cliente inativo permanece selecionável no relatório histórico. Observações não alteram a confirmação comercial; zero ICMS isolado deixa adicionais recolhidos; recolher mantém os valores.

## Prova de preservação

| Recurso | Arquivos SHA-256 conferidos | Alterados |
|---|---:|---:|
| Backend (referência 53e964a29f1a0a12c809d9599c78a522a648abee) | 181 | 0 |
| Checkout oficial anterior | 235 | 0 |
| Checkout Claude, HEAD original 97c3051 | 237 | 0 |

Serviços/hooks/core/contratos de API, package.json/lock, Prisma e migrations sem alterações. SmartSelect final preserva o componente importado A. Nenhum any, ts-ignore, ts-expect-error ou supressão de lint foi acrescentado. Nenhuma operação comercial foi criada em produção ou no banco local pelos testes browser; autenticação e consultas usaram somente a massa sintética existente.

## Arquivos da release sobre a base oficial

**44 arquivos: 8 criados, 36 modificados, 0 removidos.** Inclui A, B e as correções finais, não apenas o último commit.

| Estado | Arquivo |
|---|---|
| Modificado | app/dashboard/page.tsx |
| Modificado | app/globals.css |
| Modificado | app/relatorios/page.tsx |
| Criado | RELEASE-06IJ1-BLOCO-B-RELATORIO.md |
| Criado | RELEASE-06IJ1-FINAL-RELATORIO.md |
| Modificado | src/modules/clientes/components/ClienteModal.tsx |
| Modificado | src/modules/clientes/components/ClientesTable.tsx |
| Modificado | src/modules/compras-relatorios/components/ComprasFiltersCard.tsx |
| Modificado | src/modules/compras-relatorios/components/ComprasRelatorioTable.tsx |
| Modificado | src/modules/compras-relatorios/components/ComprasResumoCard.tsx |
| Modificado | src/modules/compras/components/CompraForm.tsx |
| Modificado | src/modules/compras/components/VendaInicialStep.tsx |
| Modificado | src/modules/compras/initial-sale.ts |
| Modificado | src/modules/compras/NovaCompraCard.tsx |
| Modificado | src/modules/estoque/components/EstoqueCard.tsx |
| Modificado | src/modules/fornecedores/components/FornecedoresTable.tsx |
| Modificado | src/modules/fornecedores/components/FornecedorHistorico.tsx |
| Modificado | src/modules/fornecedores/components/FornecedorModal.tsx |
| Modificado | src/modules/fornecedores/components/NovoFornecedorCard.tsx |
| Modificado | src/modules/painel/EstoqueDetalhe.tsx |
| Modificado | src/modules/painel/PainelAnalitico.tsx |
| Modificado | src/modules/vendas-relatorios/components/VendasFiltersCard.tsx |
| Modificado | src/modules/vendas-relatorios/components/VendasRelatorioTable.tsx |
| Modificado | src/modules/vendas-relatorios/components/VendasResumoCard.tsx |
| Modificado | src/modules/vendas/components/NovaVendaCard.tsx |
| Modificado | src/modules/vendas/components/VendasAdminDashboard.tsx |
| Modificado | src/shared/components/CommercialConfirmation.tsx |
| Modificado | src/shared/components/SmartSelect.tsx |
| Modificado | src/shared/report-export/ReportExportActions.tsx |
| Criado | src/shared/utils/weight-input.ts |
| Modificado | src/ui/forms/FormSteps.tsx |
| Modificado | src/ui/layout/AppNavigation.tsx |
| Modificado | src/ui/layout/BottomNav.tsx |
| Criado | src/ui/operational/DashboardDestination.tsx |
| Criado | src/ui/operational/operational.module.css |
| Criado | src/ui/operational/ReportPeriod.tsx |
| Criado | tests/06ij1-navigation.test.mjs |
| Modificado | tests/central-reports.test.mjs |
| Modificado | tests/consolidated-party-reports.test.mjs |
| Modificado | tests/lote-06g-final.test.mjs |
| Modificado | tests/operational-integrity.test.mjs |
| Modificado | tests/operational-reports.test.mjs |
| Modificado | tests/sales-report.test.mjs |
| Criado | tests/weight-input.test.mjs |

## Artefatos e aceite

Todos os caminhos abaixo são relativos ao laboratório pai:

- Relatório versionado: frontend-codex-06ij1/RELEASE-06IJ1-FINAL-RELATORIO.md.
- Galeria: evidencias/06ij1-final/index.html.
- Matriz numérica: numeric-matrix.json; matriz A/B: delivery-matrix.json.
- Browser: browser-results.json, integration-flows.json, browser-validation.json e capturas PNG.
- Validação: validation.json, regression-all.log, typescript.log, eslint.log, whitespace.log, build.log.
- Provas: preservation.json, integration-import.json, diff-inspection.json.
- Patch completo sobre 5a70c7e: RELEASE-06IJ1-FINAL.patch; hash e verificação no RELEASE-06IJ1-FINAL-MANIFESTO.json.

API, PostgreSQL e gateway existentes preservados. O único frontend servido pelo gateway 58503 está na porta 58502, iniciado por testes/06ij1-final/serve.cjs; PID em evidencias/06ij1-final/serve.pid. Não iniciar o launcher do frontend anterior enquanto esse helper estiver ocupando a porta. Nenhum rollback de banco é necessário, pois não houve mudança de schema ou operação comercial.

## Limitações e riscos residuais

WebKit em Windows com toque e área segura simulados não substitui aceite em iPhone físico. Os POSTs browser foram interceptados: demonstram o payload produzido pela interface, mas não constituem nova homologação de persistência backend, deliberadamente fora deste escopo. PDFs/exportações mantêm seus contratos e testes; documentos comerciais não foram emitidos no browser. Os 16 avisos de lint e o aviso legado do Next estão registrados, sem supressões. Integração pronta para aceite local; nenhuma publicação, push, merge remoto ou acesso à VPS foi realizado.
