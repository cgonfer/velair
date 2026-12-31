<a id="adaptive-preconditioning"></a>
# Pré-condicionamento adaptativo
<!-- velair-docs:start -->
Traduções: [Original em inglês](adaptive-preconditioning.md) · [Español](adaptive-preconditioning.es.md) · [Français](adaptive-preconditioning.fr.md) · [Deutsch](adaptive-preconditioning.de.md) · [Italiano](adaptive-preconditioning.it.md) · [Nederlands](adaptive-preconditioning.nl.md) · [Polski](adaptive-preconditioning.pl.md) · [Português (Brasil)](adaptive-preconditioning.pt-br.md) · [Português (Portugal)](adaptive-preconditioning.pt-pt.md) · [Русский](adaptive-preconditioning.ru.md) · [Status das traduções](../translation-status.md)

<details>
<summary>Status desta tradução</summary>

| Informação | Status |
| --- | --- |
| Versão de referência | 1.9.3-beta.22 |
| Última sincronização | 2026-12-27 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

O pré-condicionamento adaptativo permite que o Velair inicie o aquecimento ou resfriamento antes de um bloco programado, para que o cômodo esteja mais próximo da temperatura-alvo quando o bloco começar.

Um bloco **Somente temperatura** não autoriza mudança de modo HVAC. Enquanto o equipamento está desligado, o Velair não inicia preparação antecipada nem coleta amostras de aprendizado térmico para esse alvo. Ligá-lo externamente permite recalcular a preparação usando o modo compatível real. Essa opção não pode prometer conforto no horário do bloco enquanto o equipamento permanecer desligado.

Por exemplo, um bloco às `07:00` com `21 °C` significa «estar próximo de `21 °C` às `07:00`», e não «começar a ajustar para `21 °C` às `07:00`».

O pré-condicionamento adaptativo funciona localmente no Home Assistant. O Velair mantém suas configurações e amostras de aprendizado no armazenamento do Home Assistant e nunca envia o histórico de temperatura, observações ou dados de calibração a um controlador externo. Zonas delegadas pela execução externa da programação não usam pré-condicionamento adaptativo; apenas sua programação semanal efetiva é publicada.

<a id="setup"></a>
## Configuração

A aba Pré-condicionamento contém configurações adaptativas e aprendizado para cada dispositivo independente ou grupo de cômodo. Os membros agrupados aparecem aqui como um cômodo. Retorno planejado tem sua própria aba para ocupação, chegadas semanais e ausência atual. Ambas incluem uma introdução e ajuda contextual. Os caminhos diretos são `/velair/preconditioning` e `/velair/planned-return`. Links antigos de subseções continuam abrindo a aba correspondente. Consulte [Retorno planejado](planned-return.pt-br.md).

1. Abra a aba Pré-condicionamento.
2. Expanda o dispositivo ou grupo de cômodo que deseja configurar.
3. Habilite o pré-condicionamento.
4. Mantenha as configurações padrão do modelo, a menos que tenha um motivo específico para ajustá-las.
5. Opcionalmente, selecione um sensor de temperatura externa.

O pré-condicionamento é configurado por dispositivo independente ou grupo de cômodo. O aprendizado de aquecimento e resfriamento é acompanhado separadamente: amostras de resfriamento não substituem as de aquecimento, nem o contrário.

Um [grupo de cômodo](room-groups.pt-br.md#learning-and-membership-changes) armazena um modelo térmico e toma uma decisão de início; seus membros não aprendem nem se preparam independentemente. A referência de temperatura fornece a medição nativa, ou um sensor habilitado do Room Assist fornece a medição efetiva. Remover um membro reinicia o aprendizado dele e do grupo restante. Desfazer o grupo inicia históricos independentes para todos; os antigos não são repartidos nem recuperados. Renomear ou reordenar membros mantém o aprendizado.

As faixas nativas de `heat_cool` são compatíveis. Se a temperatura do cômodo estiver abaixo do limite inferior por uma diferença maior que o delta mínimo de temperatura, o Velair calcula a previsão a partir desse limite e inicia antecipadamente a faixa completa para aquecer. Se estiver acima do limite superior por uma diferença maior que esse delta, calcula a previsão a partir do limite superior e inicia a faixa completa para resfriar. Leituras dentro da faixa ou das zonas de tolerância dos limites mantêm o horário normal. O Velair sempre envia os dois limites; nunca reduz uma faixa a uma única temperatura.

Para dois alvos em `heat` ou `cool` fixo, selecione **Alvo de referência** para o dispositivo e modo em **Configurações → Dispositivos de climatização e grupos**. Escolha o limite que o equipamento realmente usa: **Alvo inferior** ou **Alvo superior**. A seleção é compartilhada com Room Assist. A preparação e o aprendizado de aquecimento usam somente o limite selecionado como alvo de aquecimento; resfriamento o usa como alvo de resfriamento. A direção vem do modo, mesmo se for o limite superior em aquecimento ou inferior em resfriamento. O Velair antecipa o par nominal completo, inclusive no Retorno planejado; nunca envia apenas o limite escolhido.

Com **Não configurado**, pares em modo fixo mantêm o horário programado e não produzem amostras de aprendizado térmico. Retorno planejado os aplica na chegada, sem preparação antecipada. Faixas em `auto` mantêm essa limitação, pois escolher um limite não estabelece o comportamento de aquecimento ou resfriamento. O comportamento nativo de `heat_cool` não muda. Alterar a referência invalida observações de aprendizado iniciadas com a interpretação anterior.

<a id="temporary-setpoint-offset"></a>
## Deslocamento temporário do alvo

**Deslocamento no aquecimento** e **Deslocamento no resfriamento** acrescentam esforço opcional ao atuador durante a preparação antecipada. Ambos começam em `0`, mantendo o comportamento existente. Escolha cada valor no passo efetivo de temperatura do equipamento, até `5 °C` (`9 °F`). O maior valor selecionável é o maior passo compatível dentro desse limite. São diferenças de temperatura: um deslocamento de `2 °C` no aquecimento soma dois graus; no resfriamento, subtrai dois graus.

O alvo programado do cômodo e o objetivo do aprendizado não mudam. Por exemplo, preparar um bloco de aquecimento de `21 °C` com deslocamento de `2 °C` envia temporariamente `23 °C`. Preparar um bloco de resfriamento de `24 °C` com deslocamento de `1.5 °C` envia `22.5 °C`. Com delta mínimo de temperatura de `0.1 °C`, essas preparações terminam em `20.9 °C` e `24.1 °C`, respectivamente. O deslocamento também é removido quando o bloco começa. O Velair então concilia a programação atual, o Room Assist e os outros controles ativos pelos mecanismos existentes de envio e recuperação.

Para um alvo com dois limites, ambos se movem pela mesma distância. Uma faixa de aquecimento de `20–24 °C` com deslocamento solicitado de `3 °C` e máximo físico de `25 °C` torna-se `21–25 °C`: mantém quatro graus de largura e o deslocamento efetivo diminui para `1 °C`. O resfriamento faz o equivalente no mínimo físico. O extra efetivo é arredondado para baixo a um passo de diferença compatível e nunca excede o solicitado. Sem espaço disponível, um deslocamento positivo configurado pode aplicar `0 °C`; a preparação ainda mantém sua direção até atingir o limite original de temperatura do cômodo.

Alterar o deslocamento configurado de uma direção reinicia apenas o aprendizado dessa direção. As regras de previsão, seleção de amostras e validade das observações não mudam. Sessões cujo deslocamento efetivo varia devido aos limites do dispositivo ou ao Room Assist continuam elegíveis segundo essas regras. Restaurar os padrões de pré-condicionamento zera ambos os deslocamentos, reinicia apenas as direções cujo valor mudou e preserva as configurações separadas do Room Assist, incluindo a frenagem.

Se o dispositivo informar outro passo posteriormente, o Velair mantém o valor solicitado salvo e reduz apenas o extra aplicado a um passo compatível. A conversão de unidade preserva a diferença física e não reinicia o aprendizado. O modelo portátil `28` identifica o aprendizado exportado com o deslocamento configurado de cada direção; importá-lo exige uma configuração resultante correspondente. Aprendizado antigo é tratado como deslocamento zero. Uma importação somente de configuração que altera um deslocamento reinicia o aprendizado local mantido dessa direção.

O painel mantém **Alvo programado** e o valor atribuído ao Velair no alvo original. O marcador existente **Alvo aplicado** mostra o comando final. Um indicador de deslocamento ativo mostra o extra efetivo com sinal, incluindo zero por limitação; seus detalhes explicam o alvo original, a base do Room Assist, o extra solicitado, o efetivo, o comando final e qualquer limitação do dispositivo.

<a id="after-reaching-the-target"></a>
## Após atingir o alvo

Quando uma preparação antecipada aceita atinge o limite de chegada antes do início do bloco, o Velair mantém o alvo original desse bloco até o horário programado. O deslocamento temporário termina na chegada. Isso também funciona com deslocamento zero, sem Room Assist e quando a observação é curta demais para gerar uma amostra de aprendizado.

Por exemplo, o bloco atual é `20 °C` e a preparação para um bloco futuro de `21 °C` termina em `20.9 °C`. Visão geral mantém **Alvo** em `21 °C`, sem voltar a `20 °C` quando a observação termina. Com deslocamento de aquecimento de `2 °C`, o comando temporário de `23 °C` volta ao nominal de `21 °C`. Se **Aplicado** também for `21 °C`, o valor duplicado fica oculto como de costume. No resfriamento, um alvo futuro de `24 °C` atingido em `24.1 °C` mantém o nominal de `24 °C` após encerrar o comando temporário de `22 °C`. O Room Assist pode aplicar sua correção ou frenagem habitual em relação a esse alvo nominal.

O Velair salva localmente essa preparação concluída e valida a programação e o contexto de controle correspondentes após reiniciar. **Aplicar programação ativo após inicialização** continua decidindo se um comando será enviado:

| Opção de inicialização | Preparação concluída válida antes do bloco |
| --- | --- |
| Habilitada | Aplicar o alvo nominal recuperado, como `21 °C`, pelo envio normal. Não restaurar o deslocamento de preparação. |
| Desabilitada | Recuperar o nominal de `21 °C` para o painel e a intenção atual, sem enviar alvo, modo ou outras opções do bloco por causa dessa recuperação. Mostrar separadamente o alvo realmente aplicado se for diferente. |

A recuperação não reabre o aprendizado nem reativa o extra se a temperatura do cômodo variar enquanto o Home Assistant estiver offline. Exige uma conclusão salva com sucesso; um alvo informado pelo dispositivo não prova sozinho que a preparação terminou. Uma falha ao salvar não garante continuidade após reiniciar. Pausas, Ajuste manual, substituições, preparação desabilitada e trocas de programação ou de responsabilidade de controle continuam tendo prioridade. Alterar o alvo de referência, os membros do grupo ou o Modo ativo também invalida uma conclusão salva quando seu contexto preparado já não corresponde. No horário nominal do bloco, a programação normal assume o controle.

Sem confirmação de preparação antecipada concluída, a distinção existente permanece: **Alvo** `20 °C` e **Aplicado** `21 °C` podem representar valores diferentes da programação e do dispositivo. Apenas habilitar o pré-condicionamento não muda isso.

<a id="live-predictions"></a>
## Previsões em tempo real

Ao expandir um dispositivo, cada modo compatível mostra um cartão de previsão em tempo real. Ele usa os mesmos dados de próximos eventos do backend que a aba Visão geral, mantendo o tratamento consistente de pausas, reforços, modos incompatíveis e blocos que não permitem pré-condicionamento. Quando existe um bloco futuro correspondente, o cartão mostra o início calculado, o horário-alvo, a antecedência, a temperatura e o modo programados e se o Velair está usando o modelo inicial ou um histórico local semelhante.

A preparação do Retorno planejado é identificada separadamente da antecipação semanal. Para um retorno futuro aceito, as informações do equipamento mostram seu estado de retorno, início estimado, temperatura-alvo de chegada e motivos de suspensão ou indisponibilidade. Visão geral, Retorno planejado e cartões de climatização usam as mesmas informações de retorno do backend; não é outro evento semanal. Um ambiente ainda pode seguir Ausente enquanto mostra uma estimativa futura de retorno. **Preparando** descreve a intenção de controle do Velair, não a confirmação de que um dispositivo recebeu um comando ou está fisicamente aquecendo ou resfriando. A linha do tempo do retorno mostra o tempo decorrido até a chegada salva, não uma porcentagem de progresso térmico. Consulte [Preparação dos ambientes](planned-return.pt-br.md#room-preparation) para os estados.

Para conferir um cálculo específico, abra **Detalhes do cálculo** no cartão de previsão. Essa seção opcional mostra os valores do backend usados na previsão, incluindo a contagem de amostras, a estimativa das observações completas, o limite inferior das parciais, a estimativa combinada, o arredondamento e a antecedência final. Ela fica oculta por padrão para manter a visão habitual simples.

<a id="preconditioning-master"></a>
## Mestre do pré-condicionamento

Mantenha **Mestre do pré-condicionamento** em **Independente** para conservar o comportamento existente. Para fazer a preparação antecipada de um equipamento depender de outro, selecione esse equipamento gerenciado nas configurações do cômodo dependente. Selecione **Independente** novamente para desfazer o vínculo. Isso se aplica à programação efetiva do cômodo, incluindo Perfis, exceções por zona e Retorno planejado. Não substitui suas temperaturas nem seus blocos.

Um mestre pode atender vários cômodos dependentes. Um cômodo não pode depender de si mesmo, e cadeias ou ciclos não são permitidos: um dependente não pode também ser mestre.

O Velair escolhe o bloco do mestre cujo horário-alvo está mais próximo do horário-alvo do bloco dependente. Em caso de empate, usa o bloco anterior. Os horários-alvo não precisam ser iguais. O dependente começa no mais tardio entre seu próprio início previsto e o início de preparação desse bloco do mestre:

| Início próprio do cômodo | Início do mestre | Alvo do cômodo | Início efetivo |
| --- | --- | --- | --- |
| 17:40 | 17:55 | 18:45 | 17:55 |
| 18:10 | 17:55 | 18:45 | 18:10 |
| 17:40 | Sem preparação antecipada | 18:45 | Bloco normal às 18:45 |
| 17:40 | 19:00 | 18:45 | Bloco normal às 18:45 |

Se o bloco selecionado do mestre não puder se preparar antecipadamente, o Velair não o substitui por outro bloco. Uma preparação de aquecimento não libera uma de resfriamento, nem o contrário. Pausas, substituições, verificações de disponibilidade e limites máximos de antecedência continuam valendo. Um mestre indisponível ou desabilitado continua configurado; o dependente não se torna independente silenciosamente.

**Início mínimo (min)** continua excluindo previsões independentes curtas. A espera pelo mestre, assim como um comando entregue com atraso, pode deixar uma janela real menor. O aprendizado usa essa janela restante, sem inventar um início anterior nem mover o alvo programado.

O início exibido é uma previsão. Na execução, o comando de preparação correspondente do mestre precisa ser aceito antes que um dependente possa começar. Isso não confirma o relé da caldeira, o fluxo de água nem o aquecimento/resfriamento real. O Velair não aumenta a temperatura do mestre para pedir calor em nome de outros cômodos. O bloco normal programado continua sendo executado no seu próprio horário.

O aprendizado começa quando o dependente inicia efetivamente sua preparação limitada, usando a temperatura naquele momento e o tempo restante até seu próprio bloco. Atingir o alvo antecipadamente, observações parciais e amostras inválidas mantêm suas regras existentes. O término posterior do mestre não interrompe uma preparação já iniciada no dependente. Vincular ou desvincular não apaga amostras de aprendizado salvas.

Abra **Detalhes do cálculo** para ver a estimativa independente, o mestre selecionado e o início efetivo. O Diagnóstico mostra o motivo da dependência junto às evidências de preparação e aprendizado do cômodo. Referências salvas de início de comandos permitem continuidade operacional após reinício; uma observação de aprendizado interrompida não é retomada, e essas referências técnicas não entram nas exportações portáteis.

<a id="understanding-learning-activity"></a>
## Entendendo a atividade de aprendizado

Cada direção compatível pode mostrar uma explicação breve junto às informações de aprendizado existentes: o Velair está observando uma transição, aguardando uma transição adequada ou não pode observar por um motivo conhecido. Isso descreve o aprendizado, não confirma que o equipamento esteja fisicamente aquecendo ou resfriando. Uma transição anterior tem data explícita e não é apresentada como atividade atual.

Use a ação **Diagnóstico** ao lado da explicação para abrir esse equipamento e seu histórico de Pré-condicionamento, sem um filtro de data ocultando registros anteriores. A seção de funções existente mostra a atividade atual e a última transição de aprendizado mantida. Expanda os detalhes para inspecionar as temperaturas, os limites configurados e as durações disponíveis para essa decisão. Consulte [Evidências de aprendizado](diagnostics.pt-br.md#learning-evidence).

Uma contagem de amostras inalterada não comprova falha. Uma transição pode não fornecer uma diferença de temperatura utilizável, uma observação pode ainda estar em andamento ou seu resultado pode ser parcial ou inválido. As explicações usam somente evidências registradas pelo Velair; não deduzem o funcionamento da caldeira nem um fornecimento compartilhado de calor. O estado do aprendizado e a previsão do próximo bloco continuam separados: um cômodo pode ter pouco histórico aprendido e, mesmo assim, não precisar de início antecipado para um alvo específico.

<a id="how-it-starts"></a>
## Como o início é determinado

O Velair calcula a diferença atual de temperatura para o próximo bloco de temperatura programado.

Para uma faixa `heat_cool`, «temperatura-alvo» abaixo significa o limite inferior durante o aquecimento e o superior durante o resfriamento.

Para uma faixa fixa em `heat` ou `cool`, a temperatura-alvo significa o limite de referência selecionado, com a direção determinada pelo modo fixo.

Para aquecimento:

```text
delta = target temperature - current temperature
```

Para resfriamento:

```text
delta = current temperature - target temperature
```

Se a diferença for menor ou igual ao delta mínimo de temperatura, o Velair mantém o horário normal do bloco e não antecipa o início.

<a id="schedule-boundaries-and-other-climates"></a>

## Limites da programação e outros equipamentos

Um início antecipado semanal não pode alcançar nem atravessar o bloco efetivo imediatamente anterior da programação do mesmo equipamento, incluindo um bloco `Off`. Se a janela calculada alcançar ou atravessar esse limite, o Velair mantém o horário normal de conforto. Por exemplo, com `Off` às `19:00` e `heat` às `20:00`, um início calculado às `18:00` é suprimido: `Off` é aplicado às `19:00` e o aquecimento começa às `20:00`. Um bloco `Off` às `22:00` da noite anterior não impede um início às `05:35` para as `07:00` sem blocos intermediários. A regra também vale para resfriamento e intervalos nativos `heat_cool`; não altera as previsões de chegada do retorno planejado.

Um equipamento que já está em pré-condicionamento não atrasa blocos nem inícios antecipados de outros equipamentos. Se o processamento de uma ação ultrapassar outra transição, o Velair determina o alvo atualmente autorizado do equipamento afetado, em vez de repetir comandos obsoletos. Pausas, reforços, ajuste manual, zonas desativadas e execução externa da programação continuam determinando se um alvo pode ser enviado. Essa recuperação se aplica enquanto o agendador está em funcionamento; o comportamento configurado de aplicação na inicialização permanece igual.

<a id="initial-model-example"></a>
## Exemplo com o modelo inicial

O modelo inicial inclui 30 minutos fixos. O início mínimo exclui antecipações muito curtas.

```text
lead = 30 + fallback_minutes_per_degree * delta_t
```

Cenário:

- Bloco programado: `21 °C`, `heat`, horário-alvo `07:00`
- Temperatura ambiente: `18 °C`
- Início mínimo: `10 min`
- Modelo inicial: `25 min/°C` ou o equivalente `13.89 min/°F`
- Início máximo: `24 h`

Cálculo:

```text
delta = 21 - 18 = 3 °C
lead = 30 + 25 * 3 = 105 min
start = 07:00 - 105 min = 05:15
```

O Velair aplica a temperatura-alvo programada às `05:15` e mantém `07:00` como o horário visível desejado para o conforto.

<a id="heating-with-learned-history"></a>
## Aquecimento com histórico de aprendizado

Após observações bem-sucedidas suficientes, o Velair pode usar um histórico local semelhante em vez do modelo inicial.

Cenário:

- Bloco programado: `21 °C`, `heat`, horário-alvo `07:00`
- Temperatura ambiente atual: `18.5 °C`
- Diferença atual: `2.5 °C`
- Observações completas semelhantes:

```text
A: 2.0 °C in 50 min -> 25.0 min/°C
B: 2.4 °C in 72 min -> 30.0 min/°C
C: 2.8 °C in 84 min -> 30.0 min/°C
D: 2.1 °C in 63 min -> 30.0 min/°C
E: 2.6 °C in 91 min -> 35.0 min/°C
```

Considere cinco amostras da mesma idade e sem leituras externas. Com o percentil de conforto definido em `80`, o Velair escolhe um valor conservador entre as amostras completas semelhantes. Neste exemplo, é `35.0 min/°C`.

```text
lead = 2.5 * 35 = 87.5 min
```

O Velair arredonda para cima em intervalos de cinco minutos. Múltiplos exatos permanecem iguais.

```text
87.5 min -> 90 min
start = 07:00 - 90 min = 05:30
```

<a id="cooling-example"></a>
## Exemplo de resfriamento

Cenário:

- Bloco programado: `23 °C`, `cool`, horário-alvo `22:00`
- Temperatura ambiente: `27 °C`
- Início mínimo: `10 min`
- Modelo inicial: `25 min/°C`
- Início máximo: `24 h`

Cálculo:

```text
delta = 27 - 23 = 4 °C
lead = 30 + 25 * 4 = 130 min
start = 22:00 - 130 min = 19:50
```

Se o dispositivo acumular observações suficientes de resfriamento, o Velair usará apenas esse histórico. O histórico de aquecimento não é misturado ao de resfriamento, pois o mesmo cômodo e dispositivo podem aquecer e resfriar em ritmos diferentes.

<a id="partial-and-invalid-observations"></a>
## Observações parciais e inválidas

O Velair armazena observações locais compactas após as tentativas de pré-condicionamento.

Observações completas são exemplos úteis em que o cômodo atingiu o limite da temperatura-alvo a tempo.

Observações parciais indicam que o Velair começou antecipadamente, mas o cômodo não atingiu o limite da temperatura-alvo até o horário de conforto programado. Elas funcionam como limites inferiores: o Velair sabe que era necessário mais tempo, mas não inventa um horário de conclusão.

Observações inválidas são mantidas apenas para diagnóstico e não orientam o modelo. Uma diferença muito pequena ou um tempo para atingir a meta fora dos limites permitidos podem invalidar a observação. Se a sessão for interrompida ou faltar uma temperatura necessária, o Velair normalmente ignora ou descarta a tentativa sem salvar uma amostra.

Quando condições idênticas ocupam toda a seleção, cinco mudanças no mesmo sentido nas últimas sete tentativas podem incluir amostras mais recentes no cálculo. Um único dia atípico não desfaz o empate.

Com pelo menos cinco observações completas semelhantes, o Velair pode reduzir a margem de uma tentativa parcial se a diferença de hoje for menor. Três sucessos semelhantes posteriores eliminam essa margem para as diferenças que cobrem. Uma tentativa longa ainda pode proteger os dias mais exigentes até expirar.

Com o **Percentil de conforto dinâmico** ativado e dez tentativas válidas, uma falha recente com duração próxima da estimativa e uma conclusão mais lenta ainda podem acrescentar até cinco minutos à antecedência já prevista.

Por exemplo, 150 minutos não bastaram para aquecer de 16 para 18,5 °C. Com uma meta de 18,5 °C às 06:45 e o ambiente já a 17,65 °C, o mesmo histórico pode resultar em 80 minutos de antecedência (05:25) em vez de 180 (03:45). O resultado depende do histórico do ambiente. Se o ambiente esfriar mais durante a espera, o Velair poderá recalcular o início.

O Velair verifica o conforto separadamente no horário programado. O ambiente pode atingir a meta antes da hora e esfriar novamente até as 06:45. Uma observação parcial continua parcial se o limite for atingido com até 15 minutos de atraso. Com leituras ausentes ou desatualizadas, o conforto fica indeterminado. Essa verificação não envia comandos nem altera o aprendizado.

<a id="outdoor-temperature-sensor"></a>
## Sensor de temperatura externa

O sensor de temperatura externa é opcional.

Escolha **Usar sensor global** para acompanhar a fonte de temperatura em [Configurações → Sensores externos](usage.pt-br.md#outdoor-sensors). Você pode manter um sensor separado para esta zona ou desativar o contexto externo. Uma alteração na fonte compartilhada pode afetar os próximos horários de início, inclusive a preparação para o Retorno planejado. As observações anteriores mantêm as leituras registradas na época.

Se configurado, o Velair armazena seu valor como contexto local das observações e depois compara as condições atuais com observações anteriores semelhantes. Não consulta serviços meteorológicos, não exige internet e não aplica uma correção fixa ao modelo inicial.

Se o sensor externo estiver indisponível ao salvar uma amostra, o Velair simplesmente armazena a observação sem esse contexto.

<a id="room-assist-interaction"></a>
## Interação com o Room Assist

Por padrão, o pré-condicionamento adaptativo usa `current_temperature` da entidade de climatização.

Se a assistência com sensor ambiente estiver habilitada para o dispositivo e houver um sensor ambiente selecionado, o pré-condicionamento adaptativo usa esse sensor como temperatura ambiente efetiva para as decisões e o aprendizado.

Durante a preparação, o Room Assist primeiro calcula seu alvo base válido habitual; o deslocamento temporário é acrescentado depois. Por exemplo, alvo nominal de aquecimento de `21 °C`, base do Room Assist de `22 °C` e deslocamento de `2 °C` enviam `24 °C`, se o dispositivo permitir. O Room Assist nunca usa esse comando temporário como objetivo de aprendizado do cômodo. Um deslocamento positivo configurado mantém temporariamente a direção de preparação ativa, mesmo se o Room Assist herdou uma fase de histerese sem demanda. Ao atingir o limite original de preparação, a histerese normal e o nível de frenagem escolhido voltam a valer. Essa prioridade também se aplica quando limites físicos reduzem o extra efetivo a zero; configurar zero mantém o comportamento existente.

Isso é útil para válvulas termostáticas ou termostatos cujo sensor integrado está muito perto de um radiador, saída de ar ou outra fonte local de calor. Consulte [Room Assist](room-assist.pt-br.md) para entender o comportamento do atuador.

<a id="automation-events"></a>
## Eventos de automação

O Velair usa três eventos `velair_event` neste ciclo:

- `preconditioning_plan_updated` quando um plano calculado surge ou muda;
- `preconditioning_plan_cancelled` quando um plano publicado deixa de se aplicar;
- `preconditioning_observation_recorded` após salvar uma amostra de aprendizado.

Consulte [Eventos de automação](automation-events.pt-br.md#preconditioning-plan-updated) para as regras exatas de emissão e exemplos completos dos dados enviados.

Exemplo de gatilho de automação:

```yaml
trigger:
  - platform: event
    event_type: velair_event
    event_data:
      event: preconditioning_plan_updated
      entity_id: climate.living_room
```

<a id="when-velair-does-nothing"></a>
## Quando o Velair não atua

O pré-condicionamento adaptativo não antecipa o início quando:

- está desabilitado para o dispositivo;
- o agendador não está no modo automático;
- a zona está pausada ou com reforço;
- o próximo bloco é `Off`;
- o dispositivo não aceita a direção necessária de aquecimento ou resfriamento;
- a diferença de temperatura é menor ou igual ao delta mínimo de temperatura;
- a temperatura necessária está indisponível ou não é numérica.

<a id="lovelace"></a>
## Lovelace

A visualização de Pré-condicionamento está disponível como cartão Lovelace:

```yaml
type: custom:velair-card
view: preconditioning
entities:
  - climate.living_room
```

O cartão Lovelace usa a mesma configuração do backend que o painel principal do Velair.

<a id="technical-details"></a>
## Detalhes técnicos

Detalhes para desenvolvedores sobre armazenamento, algoritmo de aprendizado, tratamento de observações parciais, ponderação por similaridade e saída da API estão em [Funcionamento interno do pré-condicionamento adaptativo](../developer/adaptive-preconditioning.md).
