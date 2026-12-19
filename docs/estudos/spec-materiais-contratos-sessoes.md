# Especificação: materiais com variantes, venda por produto, contrato e sessão

Decisões D1 a D12 **fechadas** com as recomendações ("Aceitar todas"). Falta só "implemente" para começar pela Fase A. Parte dos estudos [estoque-tratamentos-contratos-sessoes](estoque-tratamentos-contratos-sessoes.md) e [materiais-variantes-proposta-contrato-sessao](materiais-variantes-proposta-contrato-sessao.md). Nada foi implementado.

**Princípio:** quem trabalha sozinha, no plano Essencial, não pode sentir mais trabalho. Tudo que é "avançado" (variantes, lotes, regiões) aparece só quando ela pedir; o caminho comum continua de poucos cliques.

## 0. Decisões (fechadas com a recomendação de cada uma)

| # | Decisão | Recomendação |
|---|---|---|
| D1 | Contrato escolhido sozinho ao lançar sessão | O mais antigo com saldo daquele tratamento; dá para trocar |
| D2 | Concluir na agenda abre o quadro de sessão | Só quando o tratamento tem contrato ou materiais |
| D3 | Saldo de sessões no plano Essencial | Liberar (o desconto vale em todos os planos; a tela Sessões completa continua no módulo clínico) |
| D4 | Ordem das fases | A → M1 → M2 → B → C → D |
| D5 | Modelo material → variante → lote; venda "por sessão" ou "por produto" | Aceitar |
| D6 | Toxina botulínica | Controlar por unidade (U); o frasco é o lote |
| D7 | Aplicou mais que o contratado | Sessão é salva e gera **pendência de aditivo** para a recepção resolver (não bloqueia o atendimento) |
| D8 | Quem cadastra material e variante | Quem já gerencia estoque (admin e quem tem a marca "gerencia estoque") |
| D9 | Agulha, cânula e descartáveis | Só no custo do procedimento (baixam junto com a sessão); não entram na venda |
| D10 | Sobra de seringa/frasco | Fica no saldo do lote; baixa como "perda" com motivo quando descartada |
| D11 | Lote vencido na sessão | Bloqueia; só admin libera, com justificativa registrada |
| D12 | Regiões | Lista da clínica com sugestões prontas, editável |

## 1. Escopo e fora de escopo

**Entra:** materiais com variantes, lote por entrada, regiões, venda por produto (proposta e contrato), saldo de sessões e de produto, sessão com o material realmente aplicado, baixa por lote.
**Fica de fora (agora):** compra/pedido a fornecedor, nota fiscal eletrônica (XML), integração com a Anvisa, controle de temperatura, preço por faixa de quantidade.

## 2. Modelo de dados

Convenções do repositório: RLS em todas as tabelas, só estoque gerencia (`can_manage_stock`), leitura para a equipe clínica da clínica, funções `SECURITY DEFINER` com `search_path = ''`, executáveis só por `authenticated`, nunca alterar migração aplicada.

### 2.1 Fase A: saldo de sessões certo
- `proposal_items.sessions_per_unit int` — número de sessões do tratamento **no dia da venda**. Preenchido na criação do item; propostas antigas recebem o valor atual do tratamento uma única vez (backfill).
- `session_records.contract_id uuid` (e `contract_kind text`: `contract`, `courtesy`, `touchup`, `single`, usado na Fase D; nas fases anteriores sempre `contract`).
- `private.contract_items_now` passa a usar `sessions_per_unit` e a contar só sessões com `contract_id` igual ao contrato. Sessões antigas sem contrato recebem `contract_id` por regra de migração (contrato mais antigo com saldo do mesmo paciente e tratamento, dentro da data).
- Um único cálculo `public.contract_balances(contract_id)` devolve sessões e produto; a tela deixa de calcular no navegador.

### 2.2 Fase M1: materiais, variantes, lotes, regiões
- `cost_items` (material = família): **mantido**. Passa a significar a família ("Ácido hialurônico"). Colunas novas: `tracks_stock boolean default true`, `is_sellable boolean default false`.
- `material_variants`: `id, clinic_id, cost_item_id, brand text, presentation text` (ex.: "1 mL"), `presentation_qty numeric` (quanto da unidade base tem na apresentação), `size text` (ex.: "30G 13 mm"), `anvisa_registration text`, `unit_cost numeric`, `sale_price numeric`, `stock_min numeric`, `status`. Nome exibido: família + marca + apresentação + tamanho, montado pelo sistema.
- `stock_lots`: `id, clinic_id, variant_id, lot_code text, expires_at date, supplier text, invoice_number text, status`. Único por variante + código do lote.
- `stock_movements`: ganha `variant_id` e `lot_id` (nulos só em movimentos antigos). Saldo do lote = soma dos movimentos do lote (visão `stock_lot_balances`).
- `body_regions`: `id, clinic_id, name, group_name, sort, status`. Sugestões iniciais criadas na primeira vez que a clínica abre o cadastro.
- `treatment_cost_items` (receita): ganha `variant_id` (opcional) e `region_id` (opcional). A receita continua sendo **só sugestão**.

### 2.3 Fase M2: venda por produto
- `proposal_items`: `item_kind text` (`session` | `product`), `variant_id`, `product_qty numeric`, `unit_price` por unidade do produto. Região em `proposal_item_regions(proposal_item_id, region_id)`.
- Contrato: ao gerar, grava a **foto** dos itens em `contract_items` (`contract_id, item_kind, treatment_id, variant_id, qty_contracted, unit, value, snapshot jsonb`) e `contract_item_regions`. A foto não muda se o cadastro mudar depois.
- `contract_item_adjustments`: ganha `variant_id` e `qty_delta` (aditivo soma ou tira produto, como já faz com sessões).

### 2.4 Fases B e C: sessão com material aplicado
- `session_materials`: `id, clinic_id, session_record_id, variant_id, lot_id, quantity, unit, region_id, contract_item_id, performed_by`.
- `session_records.products_used` (texto) continua para leitura de dados antigos; novas sessões gravam em `session_materials`.
- O prontuário recebe os materiais da sessão automaticamente (produto, lote, validade, quantidade, região), sem digitar duas vezes. O prontuário continua permitindo anotação manual.

## 3. Funções do servidor (nomes provisórios)

| Função | O que faz | Quem pode |
|---|---|---|
| `material_save(...)` / `variant_save(...)` | Cria ou edita material e variante | gerencia estoque |
| `stock_entry_add(variant, lote, validade, quantidade, custo, nota)` | Cria o lote (ou soma a um existente) e lança a entrada | gerencia estoque |
| `contract_balances(contract)` | Saldo de sessões e de produto, por item | equipe da clínica |
| `session_register(appointment/contrato, materiais[])` | Em **uma transação**: grava a sessão, os materiais, baixa o(s) lote(s), valida saldo e validade, cria pendência de aditivo se passou do contratado | profissional / admin / recepção conforme a permissão da tela Sessões |
| `session_undo(session)` | Desfaz sessão, materiais e baixa | admin ou quem registrou, no mesmo dia |
| `lot_pick(variant, quantidade)` | Sugere lote(s) pelo vencimento mais próximo (FEFO) | equipe clínica |

Regras dentro de `session_register`:
- Contrato precisa ser da mesma paciente e da mesma clínica, com saldo (ou gerar pendência, D7).
- Lote precisa ser da clínica, ter saldo e estar dentro da validade (D11).
- Quantidade positiva; unidade igual à da variante; soma por lote nunca deixa o saldo negativo.
- Nada disso depende do navegador.

## 4. Telas

### 4.1 Estoque → "Materiais"
- Lista de materiais (família) com saldo total, estoque mínimo e quantos lotes vencem em 30 dias.
- **Novo material:** nome, tipo, unidade base. **Se for só um produto, termina aqui** (cria a variante única sozinho; a pessoa não vê a palavra "variante").
- **Adicionar variante:** marca, apresentação, tamanho, registro Anvisa, custo, preço. Botão **Duplicar** para criar a variante vizinha ("1 mL" → "2 mL").
- **Entrada:** escolhe variante, informa lote, validade, quantidade, custo e nota fiscal. Um clique para repetir com outro lote.
- Aba **Lotes:** saldo e validade de cada lote, destaque do que vence logo.

### 4.2 Tratamento
- Receita: material ou variante + quantidade + região (opcionais). Texto de ajuda: "É uma sugestão; o que vale é o que for aplicado na sessão".

### 4.3 Proposta
- "Adicionar item" → **Sessões** (como hoje) ou **Produto**.
- Item de produto: escolhe a variante, ajusta a quantidade com + e −, marca as regiões (chips) e o preço por unidade já vem do cadastro (editável respeitando o preço mínimo). O total aparece na hora.
- O mesmo ácido pode ser 3 unidades para uma paciente e 5 para outra; é só mudar a quantidade.

### 4.4 Contrato
- Cartões de saldo: **Sessões** (feitas/total) e **Produto** (aplicado/contratado, por item, por região).
- Aditivo permite somar ou tirar quantidade de produto.

### 4.5 Sessão (tela Sessões e conclusão na agenda)
- Abre com paciente, contrato (D1) e materiais da receita já preenchidos.
- Para cada material: lote sugerido (vence primeiro), quantidade real e região. Mostra "saldo do contrato depois: 1 mL".
- Um botão **Registrar sessão** faz tudo: sessão, baixa de lote, prontuário e saldo.
- Passou do contratado: aviso claro e a opção de seguir; a recepção recebe "Aditivo pendente" (D7).

### 4.6 Alertas (Fase C)
- No **Meu dia** de quem gerencia estoque: lote vence em 30 dias, abaixo do mínimo, variante sem registro da Anvisa preenchido, aditivo pendente.

## 5. Migração dos dados atuais
1. Cada `cost_item` ativo ganha **uma variante** com a marca atual.
2. Cada `stock_movements` recebe `variant_id` da variante criada.
3. Para entradas com lote e validade escritos à mão, cria `stock_lots`; consumos sem lote vão para um lote **"Sem lote informado"** da variante, para o saldo bater.
4. Validação automática: saldo por material **antes e depois** da migração é igual (teste de banco).
5. Itens de proposta e contratos já existentes viram `item_kind = 'session'`. **Contratos assinados não mudam.**
6. Prontuário e sessões antigos continuam como estão (texto).

## 6. Segurança e plano
- Mesmas regras de hoje: acesso por clínica, estoque só para quem gerencia, equipe clínica lê.
- Função nova só para `authenticated`, nunca `anon`; testes de banco: papel certo, papel errado, outra clínica e anônimo (como nas outras migrações).
- Materiais, variantes, proposta e contrato por produto funcionam no **Essencial** (módulo núcleo). A tela Sessões completa e o prontuário seguem as regras de plano de hoje; o desconto de saldo vale para todos (D3).
- Registro e histórico: criação de lote, perda e desfazer sessão entram no log de auditoria já existente.

## 7. Testes
- **Banco:** saldo antes/depois da migração; `session_register` com lote vencido, sem saldo, de outra clínica, de outra paciente e por papel sem permissão; FEFO; excesso gera pendência; desfazer devolve o lote; foto do contrato não muda ao alterar o cadastro; anônimo não executa nada.
- **App (vitest):** cálculo de total do item por produto; montagem do nome da variante; escolha do contrato (D1); regras de aviso na sessão.
- **Navegador (clínica de teste, homologação):** cadastrar ácido 1 mL com duas marcas, dar entrada de dois lotes, vender 3 mL na proposta, gerar contrato, aplicar 2 mL em uma sessão e 1 mL em outra, conferir saldos, lotes, prontuário e alerta de vencimento.

## 8. PRs e ordem

| PR | Conteúdo | Pode ir sozinho para produção? |
|---|---|---|
| 1 (A) | Sessões congeladas, sessão ligada ao contrato, `contract_balances` | Sim |
| 2 (M1-banco) | Variante, lote, região, movimentos por lote, migração dos dados | Sim, sem mudança visível |
| 3 (M1-tela) | Telas de Materiais, Lotes, Entradas, Regiões | Sim |
| 4 (M2) | Item por produto na proposta e no contrato, saldos | Sim |
| 5 (B) | `session_register`, quadro de conclusão na agenda, prontuário automático | Sim |
| 6 (C) | FEFO, alertas, perdas e sobras | Sim |
| 7 (D) | Cortesia, retoque, avulsa; troca de saldo por aditivo | Sim |

Cada PR segue o fluxo de sempre: implementar, rodar tipos, testes, lint, build e testes de banco, conferir em homologação e só então pedir para subir.

## 9. Riscos
- **Complexidade para a empreendedora solo:** mitigada pela variante única automática e pelo caminho curto de cadastro.
- **Migração do estoque:** por isso o teste de saldo antes/depois e o lote "Sem lote informado".
- **Regras de lote diferentes por vigilância local:** campos opcionais onde a norma varia (registro Anvisa, nota fiscal); confirmar com a assessoria da clínica.
- **Toxina por unidade com frasco aberto:** a validade pós-diluição é regra clínica da clínica; o sistema só avisa a validade do lote, não calcula a da diluição.
