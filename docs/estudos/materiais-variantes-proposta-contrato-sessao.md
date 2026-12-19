# Materiais com variantes: do cadastro à sessão

Continuação de `estoque-tratamentos-contratos-sessoes.md`. Dezembro de 2026. Só estudo: nada foi alterado no código.

## 1. O que a clínica precisa (pedido da dona)

1. **Cadastrar os próprios materiais e matérias-primas**, sem depender de lista pronta.
2. **Variantes** do mesmo material: marca, dosagem/apresentação, lote, tamanho.
   - Agulha e cânula têm tamanho (calibre e comprimento).
   - Existem vários tipos de ácido.
3. **Local de uso** (queixo, mandíbula, malar, lábios…).
4. **Venda flexível por paciente**: cadastro "ácido 1 mL", mas na proposta vende 3 mL (3 × o produto), porque cada paciente precisa de uma quantidade.
5. Isso precisa **seguir da proposta para o contrato e para a sessão**.

## 2. O que o sistema tem hoje (para esse pedido)

| Necessidade | Hoje |
|---|---|
| Cadastrar material | Existe (nome, tipo, unidade, custo, mínimo, marca). Cada variante teria que virar um material separado e solto ("Ácido X 1 mL", "Ácido X 2 mL"). |
| Variantes | Não existe. Marca é um texto livre; tamanho e dosagem não têm campo. |
| Lote e validade | Existe só na entrada do estoque e no prontuário, **sem ligação entre os dois**. Saldo não é por lote. |
| Local de uso | Existe só como texto livre ("Região") no prontuário. |
| Receita do tratamento | Lista material + quantidade fixa por tratamento. Não distingue região nem variante. |
| Proposta | Item = tratamento × quantidade. **Não carrega produto.** |
| Contrato | Copia o item da proposta. Não carrega produto. |
| Sessão | Texto livre "produtos usados". O estoque baixa pela receita, não pelo que foi usado. |

Conclusão: o pedido atravessa tudo. Hoje o produto só aparece no estoque e no prontuário; precisa passar a existir na proposta, no contrato e na sessão.

## 3. O que se sabe da prática (fontes)

Pesquisa em fontes públicas. O que está confirmado e o que não foi achado:

- **Prontuário com rastreabilidade (confirmado).** O roteiro de inspeção da Anvisa para serviços de estética indica registrar, por região tratada: produto, lote, validade e volume administrado. O mesmo roteiro cobra rastreabilidade de produtos para a saúde, notificação de queixas técnicas e eventos adversos. Fonte: [Roteiro de inspeção Anvisa – Estética](https://www.gov.br/anvisa/pt-br/assuntos/servicosdesaude/projeto-de-melhoria-do-processo-de-inspecao-sanitaria-em-servicos-de-saude-e-de-interesse-para-a-saude/harmonizacao-de-roteiros-objetivos-de-inspecao-roi/RoteirodeEsttica_GGTES_verso1.3.pdf).
- **Planilha de gestão de produtos (confirmado, nível municipal).** A vigilância sanitária de Jundiaí pede nome, fabricante, lote, registro na Anvisa e validade, e refrigeração regularizada para termolábeis (toxina, preenchedores). Fonte: [Boas práticas – Jundiaí](https://visa.jundiai.sp.gov.br/wp-content/uploads/2024/09/BP-Harmonizacao-orofacial-odonto.pdf). Cada prefeitura detalha à sua maneira.
- **Produto falsificado e lote irregular (confirmado que existem alertas).** A Anvisa publicou alertas sobre [toxina botulínica com lote falso](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2025/toxina-botulinica-lote-falso-de-dysport-e-proibido) e [bioestimulador falsificado](https://www.gov.br/anvisa/pt-br/assuntos/noticias-anvisa/2026/anvisa-proibe-comercializacao-de-bioestimulador-de-colageno-falsificado). Registrar lote e nota fiscal da entrada protege a clínica.
- **Pacote de sessões e baixa por sessão (confirmado).** Material de gestão financeira trata o pacote como receita já recebida e serviço ainda a prestar, e descreve baixa de estoque proporcional ao finalizar a sessão, com rastreio de lote. Fonte: [Omie – gestão financeira para clínicas de estética](https://www.omie.com.br/blog/guia-de-gestao-financeira-para-clinicas-de-estetica/).
- **Injetáveis são o maior custo variável (indicado).** Controle de lote e baixa em injetáveis costuma ser manual. Fonte: [Zenoti](https://www.zenoti.com/es/thecheckin/neurotoxin-inventory-tracking).
- **Não encontrei** fonte pública sobre como modelar consumo por região facial em software. A modelagem abaixo é minha proposta e precisa ser validada com a Dra. Rafaela.

> Os campos exatos do prontuário dependem do conselho profissional de quem aplica e da vigilância local. Vale confirmar com a assessoria da clínica.

## 4. Proposta de modelo (simples)

Cinco peças, da mais geral à mais específica:

```
MATERIAL (família)         "Ácido hialurônico", tipo: injetável, unidade base: mL
  └─ VARIANTE              marca · apresentação (1 mL, 2 mL) · tamanho (30G 13 mm) · registro Anvisa
       └─ LOTE             nº do lote · validade · nota fiscal · fornecedor · saldo do lote
REGIÃO (local de uso)      queixo, mandíbula, malar, lábios, glabela, testa…
```

1. **Material = a família.** A dona cria "Ácido hialurônico", "Toxina botulínica", "Agulha", "Cânula", "Fio de PDO", "Luva"… com tipo (injetável, descartável, cosmético, equipamento) e unidade base (mL, U, un, par).
2. **Variante = o que se compra e se aplica.** Cada variante tem marca, apresentação/dosagem, tamanho, registro da Anvisa, custo, preço de venda e estoque mínimo. Campos que não se aplicam ficam em branco: agulha usa "tamanho"; ácido usa "apresentação". Um botão "duplicar variante" acelera o cadastro.
3. **Lote = entrada no estoque.** A entrada já pede variante, lote, validade e nota fiscal; o saldo passa a ser **por lote**. Na saída, o sistema sugere o que vence primeiro (FEFO).
4. **Região = lista própria da clínica**, com sugestões prontas (pode editar). Pode ter grupos: terço superior, médio e inferior.
5. **Receita do tratamento** passa a dizer "material (ou variante) × quantidade padrão × região", e é só **sugestão**.

### 4.1 Como a venda funciona (o ponto central)

Cada item da proposta é de um de dois tipos:

| Tipo de item | Exemplo | O que o paciente compra |
|---|---|---|
| **Por sessão** | "Limpeza de pele, 4 sessões" | Sessões. Insumos entram só no custo. |
| **Por produto** | "Ácido hialurônico 1 mL × 3, regiões: queixo + mandíbula" | Quantidade de produto, aplicada em uma ou mais sessões. |

No item **por produto** o preço é **por unidade** (por mL, por seringa, por U) e a quantidade se ajusta por paciente: 3 hoje, 5 para outro. A proposta mostra o total na hora. O preço mínimo continua valendo por unidade.

### 4.2 Proposta → contrato → sessão

| Etapa | O que carrega |
|---|---|
| Proposta | Variante (ou material), quantidade, região(ões), preço por unidade, desconto. |
| Contrato | **Foto congelada** do que foi vendido: variante, quantidade contratada, região. Aditivo soma ou tira quantidade. |
| Sessão | Registra o **aplicado de verdade**: variante, lote, quantidade, região. Desconta do **saldo de produto** do contrato e baixa o lote. |

O contrato passa a ter **dois saldos**: sessões (para itens por sessão) e **quantidade de produto** (para itens por produto). Exemplo: 3 mL contratados; 1ª sessão aplica 2 mL; saldo 1 mL, que a paciente usa no retorno.

### 4.3 Regras de controle

- Sessão lança lote **com saldo e dentro da validade**; lote vencido bloqueia (com opção de justificar, só para o gestor).
- Aplicou mais do que o contratado → pede aditivo ou lança como cobrança adicional (decisão da clínica).
- Aplicou menos → saldo continua com a paciente.
- Quantidade aplicada fica ligada à **paciente, região, lote e profissional**: serve ao prontuário e à rastreabilidade pedida pela vigilância.
- Alerta no Meu Dia de quem cuida do estoque: lote vence em 30 dias, abaixo do mínimo, produto sem registro da Anvisa preenchido.
- Perda e sobra (frasco aberto, diluição) registradas como perda do lote, com motivo.

## 5. Casos para a dona validar

1. **Toxina botulínica** é vendida por unidade (U) por região, mas comprada em frasco de 50 ou 100 U, aberto para várias pacientes. Controlamos por U, com o frasco como lote?
2. **Preenchedor** é vendido por seringa/mL. A sobra da seringa fica anotada ou é perdida?
3. **Bioestimulador** (frasco inteiro por sessão) e **fios** (por unidade): venda por unidade, sem região?
4. **Agulha e cânula** entram na venda ou só no custo do procedimento? (sugestão: só no custo, baixando junto com a sessão)
5. **Mesma paciente, dois contratos** com o mesmo produto: qual saldo usar? (sugestão: o mais antigo com saldo)
6. **Quem pode cadastrar material e variante**: só a dona/gestora ou também a recepção?
7. **Preço**: por unidade fixo ou com faixa (preço mínimo/máximo) como já existe no tratamento?

## 6. Fases (acrescenta à ordem do estudo anterior)

| Fase | Entrega | Visível para a dona |
|---|---|---|
| A | Saldo de sessões certo (sessão ligada ao contrato; sessões congeladas na venda) | Saldo confiável |
| M1 | Material + variante + região no cadastro; lote na entrada de estoque; estoque por lote | "Cadastrar ácido 1 mL e 2 mL, agulha 30G…" |
| M2 | Item por produto na proposta e no contrato (quantidade ajustável, região) | "Vender 3 mL para uma paciente e 5 para outra" |
| B | Concluir atendimento = registrar sessão + baixar lote + descontar saldo de produto | Um clique só |
| C | Alertas (vencimento, mínimo, Anvisa), FEFO, perda/sobra | Controle |
| D | Sessões de cortesia/retoque/avulsa e troca de saldo por aditivo | Flexibilidade |

Observação: M1 e M2 podem ir antes de B. A ordem A → M1 → M2 → B → C → D evita refazer o estoque duas vezes.

## 7. Impacto técnico (resumo)

- Tabelas novas: variante do material, lote, região e itens da proposta/contrato por produto. Tabelas existentes (material, movimento de estoque, receita) são **estendidas**, não trocadas.
- **Migração dos dados atuais:** cada material de hoje vira "material + 1 variante"; lotes escritos à mão na entrada viram lotes; prontuário e sessão antigos continuam como estão.
- Compatibilidade: contratos já assinados **não mudam**.
- Segurança e plano: mesmas regras de hoje (acesso por clínica; estoque já tem papel de gestor). Esses módulos precisam funcionar também no plano Essencial (decisão D3 do estudo anterior).

## 8. Decisões que preciso de você

- D5. Modelo "material → variante → lote" e venda "por sessão" ou "por produto": confere com a forma como a dona pensa?
- D6. Toxina: controlar por unidade (U) com o frasco como lote?
- D7. Excesso aplicado além do contratado: pedir aditivo ou cobrar adicional?
- D8. Quem cadastra materiais e variantes?
- D9. Começar por A → M1 → M2 → B → C → D?
