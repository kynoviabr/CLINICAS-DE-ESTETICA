# Especificação: UX Fase 3 (evolução)

Última fase do [plano de modernização](modernizacao-ux-cx.md) (§3). As Fases 1 e 2 entraram nos PRs 165, 167 e 169.

**Alinhada ao [plano de simplificação](plano-simplificacao.md).** O público principal é a empreendedora que trabalha sozinha ou com pouca equipe, no plano **Essencial**, que abre no Meu dia. Quando uma melhoria pesa para ela, vale a versão mais simples.

## 0. O que mudou desde o plano
- **Tempo real:** o plano pedia Supabase Realtime no indicador de novidades e na agenda. Na Fase 2 escolhemos consultar a cada 60 s (H2), porque um canal de tempo real duplicado derrubou o sistema depois do login (PR 168). Hoje só o sino e as Conversas usam canal.
- **Financeiro:** a tela Financeiro já tem botões para Despesas, Por forma de pagamento, Fluxo de caixa e DRE, mas cada um abre uma tela separada, sem voltar ao mesmo lugar.
- **Primeiros passos:** já existe a lista no Meu dia (`OnboardingChecklist`), mas só o admin vê, e os passos não dizem quem da equipe deve fazer cada um.
- **Visual:** 47 telas usam abas (`TabsList`) com o mesmo cinza; o vidro (`backdrop-blur`) aparece só em 4 lugares, sem regra.
- **Nomes diferentes para a mesma pessoa:** a simplificação decidiu "uma pessoa, uma ficha", em que lead é só uma etapa. Mesmo assim, o Meu dia diz "Interessada", o CRM diz "Novo Lead", e a Fase 2 usou "Novo lead" (busca) e "contatos novos no CRM" (faixa).
- **Sobras da Fase 2:**
  - link "Ver" na faixa de novidades;
  - tela vazia em Agenda e CRM;
  - em Propostas, Contratos e Despesas, abrir uma janela pelo menu ⋯ pode deixar a página sem responder a cliques depois de fechada. É um problema conhecido do menu suspenso com janela (`DropdownMenu` modal).

## 1. Prioridade do Essencial
- Cada item desta fase é feito e conferido **primeiro nas telas do Essencial**: Meu dia, Agenda, Prontuário, Financeiro (Resumo), Conversas e CRM simples.
- Telas dos planos maiores (Dashboard, Metas, Relatórios, Sessões, Evolução) só recebem o que vem de componentes comuns, como abas, janelas e tabela. Nada é criado só para elas nesta fase.
- **Nada novo no menu do Essencial.** Esta fase pode tirar itens do menu (Despesas vira aba), mas não acrescentar.

## 2. Tempo real na Agenda e nas novidades
- **Agenda:** quando outra pessoa, o link público ou a Aura marcar, remarcar ou cancelar, a agenda aberta se atualiza sozinha em até 2 s, sem recarregar.
- **Novidades:** o ponto no menu e a faixa passam a acender na hora, e não só a cada 60 s.
- **Um canal só:** um único canal por clínica para a sessão inteira (`useClinicRealtime`), com nome único. As telas "assinam" esse canal em vez de abrir o próprio (lição do PR 168).
- **Plano B:** se o canal cair, volta à consulta a cada 60 s, sem aviso para o usuário.
- **Segurança:** o canal só recebe linhas que a RLS deixa a pessoa ver. O profissional continua vendo só os próprios agendamentos.

## 3. Financeiro em um lugar só
- A tela **Financeiro** ganha abas no topo, em pílulas: **Resumo** (a tela de hoje), **A pagar** (Despesas), **Caixa**, **Por forma de pagamento** e **DRE**.
- A aba fica no endereço (`/clinic/financeiro?aba=caixa`). Os endereços antigos (`/clinic/despesas`, `/clinic/financeiro/caixa`…) continuam funcionando e abrem a aba certa.
- O **mês escolhido vale para todas as abas** (`?mes=2026-12`).
- **Despesas sai do menu**, porque vira aba. O menu fica com um item a menos.
- **Respeita o plano:** abas de módulo que a clínica não tem não aparecem, como Despesas e DRE.
- **No Essencial:** se só a aba Resumo estiver disponível, a barra de abas não aparece e a tela fica como hoje.

## 4. Primeiros passos
- **Clínica com uma pessoa só:** ela vê todos os passos que faltam, sem falar em papéis. É o caso mais comum no Essencial.
- **Clínica com equipe:** cada passo diz quem deve fazer, por exemplo "Primeiro agendamento (recepção)". Cada pessoa vê os passos do próprio papel, e o admin vê todos e quem falta.
- **Passos, na ordem da simplificação:**
  1. Cadastrar os tratamentos, com preço e duração.
  2. Revisar os **cuidados pós-procedimento** de cada tratamento (modelos prontos).
  3. Conectar o **WhatsApp** (Aura).
  4. Ligar as **automações do CRM** que não dependem da Aura (boas-vindas, lembrete 24 h, anamnese ao agendar).
  5. Definir o **prazo da pesquisa de satisfação** por tratamento, ou manter o padrão.
  6. Primeiro agendamento.
  7. Primeira proposta.
- Passo concluído sai da lista. A lista some quando tudo estiver feito, e pode ser escondida antes.
- O progresso é calculado pelo banco a partir dos dados reais, sem marcação manual.

## 5. Um nome só para a mesma pessoa
- Um termo único para quem ainda não é paciente, usado em todo o sistema: menu, botões, busca, faixa de novidades, Meu dia, CRM e mensagens (ver I7).
- "Paciente" continua para quem já tem contrato ou atendimento. Etapas do funil seguem como estão (Novo Contato, Conversa Inicial…).
- Trocas já conhecidas:
  - "Novo Lead" no CRM;
  - "Novo lead" na busca;
  - "contatos novos no CRM" na faixa;
  - "Interessada" no Meu dia;
  - "Criar proposta deste lead" em Propostas.

## 6. Direção visual
- **Abas em pílula:** o componente `Tabs` passa a ter fundo suave e a aba ativa em pílula com a cor da marca. Muda num lugar só e vale para as 47 telas.
- **Vidro só em camadas que flutuam:** janelas, menus suspensos, a barra de abas do celular e as telas de entrada (login, portal, páginas públicas). O corpo das telas continua sólido, para leitura.
- **Sombra e cantos:** cartões, janelas e menus usam a mesma escala de sombra e de cantos, com tokens de `index.css`.
- **Movimento:** abrir e fechar janelas e menus com 150–200 ms, respeitando "reduzir movimento" do sistema.
- **Sem cor fixa:** continua valendo a regra do ESLint da Fase 2.

## 7. Pontas da Fase 2
- **Faixa de novidades com "Ver":**
  - na Agenda, mostra só os agendamentos novos;
  - no CRM, destaca os cartões novos.
- **Tela vazia em Agenda e CRM:** "Nenhum agendamento nesta semana", com o botão "Agendar"; "Ninguém no funil ainda", com o botão de cadastro no termo escolhido em I7.
- **Menu ⋯ das tabelas:** abrir o menu sem bloquear o resto da página (`modal={false}`), para a tela não ficar sem resposta depois de fechar uma janela.

## 8. Parte técnica
- **Migração:**
  - habilitar Realtime em `appointments` e `leads`, na publicação `supabase_realtime`, conferindo que a RLS filtra por clínica e por profissional;
  - função `onboarding_steps()`, que devolve os passos, se estão feitos e, só quando há equipe, o papel responsável.
- **Testes de banco:** clínica de uma pessoa vê todos os passos; com equipe, cada papel vê os próprios; outra clínica e anon não veem nada.
- **Testes unitários:** escolha da aba do Financeiro pelo endereço antigo; volta à consulta a cada 60 s quando o canal cai; filtro "só os novos".
- **Teste de tela (Playwright, com login de teste na homologação):** abrir Financeiro e passar por todas as abas; abrir Propostas, usar cada opção do menu ⋯ e confirmar que a página continua respondendo.
- **Checagens:** typecheck, vitest, eslint, build e todos os testes de banco num banco limpo.

## 9. Decisões (fechadas em 12/12/2026, todas pela recomendação)

| # | Pergunta | Decisão |
|---|---|---|
| I1 | Tempo real: fazer agora ou manter a consulta a cada 60 s? | **Fazer, com um canal só por clínica** e volta automática aos 60 s. A agenda atualizando sozinha é o que a recepção mais sente. |
| I2 | Despesas sai do menu e vira aba do Financeiro? | **Sim.** O endereço antigo continua funcionando. |
| I3 | Primeiros passos: como dividir? | **Sozinha vê tudo, sem papéis.** Com equipe, cada um vê o próprio papel, e o admin vê todos. |
| I4 | Vidro (blur) nas telas internas? | **Não.** Só em camadas flutuantes e telas de entrada, para manter a leitura. |
| I5 | Login de teste na homologação para testes de tela | **Criar**, só na homologação, numa clínica de teste separada e sem acesso às clínicas reais. |
| I6 | Ordem de entrega | **Dois PRs:** (1) pontas da Fase 2 + um nome só + Financeiro em abas + abas em pílula; (2) tempo real + primeiros passos + vidro e movimento. |
| I7 | Termo único para quem ainda não é paciente | **"Contato"** ("Novo contato", "3 contatos novos"). É neutro, combina com a etapa "Novo Contato" e serve para quem chega pelo WhatsApp. Alternativa: "Interessada", mais calorosa mas no feminino. |

## 10. Ajustes pedidos depois da parte 1 (rascunho, 12/12/2026)

### 10.1 Menu lateral recolhível (computador)
- Um botão no rodapé do menu ("Recolher menu") deixa o menu estreito, só com os ícones (64 px). O nome aparece ao passar o mouse.
- A escolha fica guardada no navegador (`klinova.menu.recolhido`); é só preferência de tela, sem dado de paciente.
- Atalho: `Ctrl+B` (ou `⌘B`).
- A área do conteúdo acompanha a largura, com animação de 150–200 ms (respeita "reduzir movimento").
- No celular nada muda (já usa a barra de abas embaixo).

### 10.2 Busca e sino numa barra no topo (computador)
- Sai do menu lateral e vai para uma barra fina no topo da área de conteúdo, presa ao rolar:
  - à esquerda, a busca larga ("Buscar paciente, contato, página…  Ctrl K");
  - à direita, o sino e o nome/foto de quem está usando, com Sair e Configurações num menu.
- O "Sair" sai do rodapé do menu e vai para esse menu do topo.
- No celular, a barra do topo já tem busca e sino: continua igual.

### 10.3 Busca: clicar no resultado
- Não consegui repetir fora do sistema: em teste no navegador, o clique abre o resultado. Corrijo os dois casos em que o clique de fato "não faz nada":
  - **agendamento** quando a Agenda já está aberta: hoje a data do endereço só é lida ao abrir a tela; passa a valer a cada clique;
  - **contato** quando a ficha do mesmo contato já está aberta no CRM.
- Teste automático do clique em cada tipo de resultado (paciente, contato, agendamento, página, ação).
- Se continuar, preciso saber o que foi buscado e em qual resultado clicou.

### 10.5 Janela do agendamento: Prontuário e ações reorganizadas
- **Botão "Prontuário"** no topo da janela, ao lado do nome da paciente: abre a ficha já na aba Prontuário (`/clinic/patients/<id>?aba=chart`). Aparece só para quem pode ver o prontuário e só quando o agendamento é de paciente (contato ainda não tem prontuário).
- **Ações em três grupos**, no lugar dos 8 botões soltos de hoje:
  1. **Próximo passo** (um botão largo, na cor da marca), que muda com o status:
     - agendado → "Confirmar";
     - confirmado → "Iniciar sessão" (hoje "Ir para Sessão");
     - realizado → "Ver sessão".
  2. **Falar com a paciente** (linha de botões leves com ícone): "Lembrete no WhatsApp" e "Enviar anamnese".
  3. **Mudar o agendamento** (linha de botões leves): "Editar", "Remarcar".
  - **Menu ⋯ "Mais"** com as ações raras ou que não têm volta, separadas por uma linha: "Registrar falta" e "Cancelar agendamento" (em vermelho, com confirmação).
- **Reatribuir profissional** vira um campo do grupo 3 que salva ao escolher (sem o botão "Salvar responsável").
- Visual: botões com cantos e altura iguais, ícone à esquerda, rótulos curtos; grupos com títulos pequenos; sem o vermelho cheio no meio da tela.
- O aviso "não possui anamnese cadastrada" e o de "Falta a anamnese de Injetáveis" viram um aviso só, com o botão "Enviar anamnese".

### 10.4 Decisões (fechadas em 12/12/2026 pelas recomendações)
- **L1.** Menu recolhido por padrão? **Recomendo: não**, aberto; cada pessoa recolhe se quiser.
- **L2.** Barra do topo também em tablet (768–1024 px)? **Recomendo: sim**, com o menu já recolhido nessa largura.
- **L3.** Entra antes da parte 2 da Fase 3? **Recomendo: sim**, num PR próprio e pequeno (menu, barra do topo, busca e janela do agendamento).
- **L4.** "Cancelar" e "Registrar falta" no menu ⋯ em vez de botões à vista? **Recomendo: sim**, são raras e não têm volta.
- **L5.** Profissional salva ao escolher, sem botão? **Recomendo: sim**, com aviso "Responsável alterado" e opção de desfazer.
