# Estudo: estoque, tratamentos, contratos e sessões

Dezembro de 2026. Levantamento do código e do banco (homolog). Nada foi alterado.

## 1. Como funciona hoje

```
Tratamento (preço, nº de sessões, receita de insumos)
   └─ Proposta (itens: tratamento × quantidade)
        └─ Contrato (aponta para a proposta; aditivos somam/tiram sessões)
             └─ Sessão registrada (tela Sessões)  ← desconta do saldo
Agenda: atendimento "concluído" ──► baixa de estoque pela receita do tratamento
Prontuário: produto, lote, validade, quantidade ──► só registro (não mexe no estoque)
```

- **Tratamento** guarda preço, preço mínimo, nº de sessões e a "receita" de insumos (`treatment_cost_items`).
- **Estoque**: insumos com custo médio, mínimo, entradas (com lote e validade), perdas e contagem. Saldo = soma dos movimentos. Baixa automática quando o atendimento vira "concluído" ou quando se registra uma sessão.
- **Contrato**: sessões contratadas = itens da proposta × nº de sessões **atual** do tratamento + aditivos.
- **Sessão**: lançada à mão na tela Sessões; só aceita tratamento que esteja contratado para o paciente.

## 2. Problemas encontrados

| # | Problema | Efeito no dia a dia |
|---|---|---|
| P1 | **Sessões contratadas mudam sozinhas.** O contrato usa o nº de sessões *atual* do tratamento, não o do dia da venda. | Mudou "Botox: 1 → 2 sessões" no cadastro? Todos os contratos antigos ganham sessões. |
| P2 | **Sessão não aponta para o contrato.** O "usado" conta sessões do mesmo tratamento depois da data do contrato. | Paciente com 2 contratos do mesmo tratamento: as sessões contam nos dois. Saldo errado. |
| P3 | **Concluir na agenda não registra a sessão.** São dois passos separados. | Estoque baixa, mas o saldo do contrato não; ou o contrário. Esquecer um dos passos é comum. |
| P4 | **Plano Essencial não tem a tela Sessões.** | Clínica Essencial vende pacote mas nunca desconta sessão. |
| P5 | **Estoque baixa pela receita, não pelo que foi usado.** O prontuário já registra produto, lote e quantidade reais, mas isso não mexe no estoque. | Usou 0,8 mL em vez de 1 mL? O estoque não sabe. Lote do prontuário e lote da entrada não se conversam. |
| P6 | **Estoque não é por lote.** Saldo é só por insumo. | Não dá para saber quanto resta de cada lote nem avisar "lote X vence em 30 dias". |
| P7 | **Sessão sem contrato é proibida.** | Cortesia, retoque, avaliação paga ou avulsa não têm onde ser lançadas. |
| P8 | **Saldo calculado em dois lugares** (tela Sessões no navegador e função do banco). | Os dois podem divergir; a tela carrega todos os contratos e sessões da clínica (fica lenta com o tempo). |
| P9 | **Voltar um atendimento de "concluído"** apaga a baixa de estoque, mas não a sessão lançada. | Saldo e estoque ficam desencontrados. |

## 3. Sugestões (simples, em ordem)

### Fase A — Corrigir o saldo (controle)
1. **Congelar as sessões na venda (P1).** Gravar no item da proposta o nº de sessões do dia. Contratos antigos recebem o valor atual uma única vez.
2. **Sessão ligada ao contrato (P2).** Ao lançar, o sistema escolhe o contrato com saldo daquele tratamento (o mais antigo primeiro); a pessoa pode trocar. Saldo passa a ser por contrato.
3. **Um só cálculo de saldo (P8)** no banco; a tela só mostra.

### Fase B — Um passo só (processo)
4. **Concluir = registrar sessão (P3, P9).** Ao marcar "Concluído" na agenda abre um quadro curto: contrato (já escolhido), produtos usados (já preenchidos pela receita, editáveis) e observação. Um clique salva sessão + baixa de estoque. Desfazer a conclusão desfaz os dois.
5. **Saldo de sessões no Essencial (P4).** O desconto de sessões passa a valer em todos os planos; a tela Sessões completa (histórico, evolução) continua no módulo clínico.

### Fase C — Estoque real (controle)
6. **Baixa pelo que foi usado (P5).** A receita vira sugestão; a quantidade confirmada no quadro da conclusão (ou no prontuário) é a que baixa. Sem confirmação, vale a receita como hoje.
7. **Lote único (P6).** A entrada cria o lote; prontuário e conclusão escolhem de uma lista de lotes com saldo, o que vence primeiro aparece no topo. Aviso de "vence em 30 dias" e "abaixo do mínimo" no Meu Dia de quem cuida do estoque.

### Fase D — Flexibilidade
8. **Tipos de sessão (P7):** "do contrato", "cortesia", "retoque" e "avulsa". Só "do contrato" desconta saldo; avulsa pode gerar cobrança.
9. **Transferir e converter saldo** por aditivo (já existe a base): trocar sessões restantes de um tratamento por outro, com diferença de valor.

## 4. O que não mexer
- Aditivos de contrato, custo médio do estoque e a receita de insumos: já funcionam bem e são a base das melhorias.

## 5. Decisões para você
- D1. Escolha automática do contrato: o mais antigo com saldo? (recomendado)
- D2. Concluir na agenda sempre abre o quadro, ou só quando o tratamento tem insumos/contrato? (recomendado: só quando tem)
- D3. Saldo de sessões no Essencial: liberar? (recomendado: sim)
- D4. Ordem: A → B → C → D? (recomendado)
