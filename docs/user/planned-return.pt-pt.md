<a id="planned-return"></a>
# Regresso planeado
<!-- velair-docs:start -->
Traduções: [Original em inglês](planned-return.md) · [Español](planned-return.es.md) · [Français](planned-return.fr.md) · [Deutsch](planned-return.de.md) · [Italiano](planned-return.it.md) · [Nederlands](planned-return.nl.md) · [Polski](planned-return.pl.md) · [Português (Brasil)](planned-return.pt-br.md) · [Português (Portugal)](planned-return.pt-pt.md) · [Русский](planned-return.ru.md) · [Estado das traduções](../translation-status.md)

<details>
<summary>Estado desta tradução</summary>

| Informação | Estado |
| --- | --- |
| Versão de referência | 1.9.3-beta.19 |
| Última sincronização | 2026-12-24 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

Escolha a configuração que o Velair deve aplicar durante a sua ausência e a que deve preparar para o regresso. Para retomar o Modo, os Perfis e as exceções por divisão que utilizava antes de sair, escolha **Restaurar configuração anterior** para o regresso. Se preferir que cada divisão siga a sua programação predefinida, escolha **Predefinição**. As rotinas existentes mantêm as opções guardadas.

O Regresso planeado prepara a casa para uma chegada habitual ou pontual quando os sinais de presença selecionados confirmam que a casa inteira está vazia, ou depois de um início pontual explícito sem fontes de presença ou com **Aplicar configuração de ausência agora** selecionado. Configure a função no Velair: uma rotina semanal estável não exige outro blueprint nem uma ação diária. A rotina automática fica desativada por predefinição e é executada localmente no Home Assistant. Os regressos pontuais precisam de configurações de ausência e regresso guardadas e da Programação automática em funcionamento; as fontes de presença são opcionais para inícios explícitos. A rotina semanal exige pelo menos uma fonte de presença.

<a id="setup"></a>
## Configuração

**Ausência e regresso** contém definições partilhadas pelos regressos pontuais e pela rotina semanal. A deteção de ausência funciona num regresso pontual iniciado ou quando a rotina semanal guardada está ativada. Esses campos não definem uma automação separada de presença/ausência em execução constante. O tempo de confirmação mede ausência detetada continuamente, não o tempo desde que a configuração foi guardada. A configuração de ausência é normalmente aplicada após a confirmação da saída; ambientes elegíveis podem preparar-se antes de a configuração de destino ser aplicada na chegada.

Sem fontes de presença, iniciar um regresso pontual aplica a configuração de ausência imediatamente e não usa o atraso de confirmação. As definições mostram essa exceção ao lado do atraso quando não há fontes selecionadas.

Blocos **Apenas temperatura** do destino mantêm o modo HVAC sob controlo externo. O Regresso planeado não liga um equipamento desligado para preparar esse bloco; não é possível prometer que o ambiente estará pronto na chegada enquanto ele permanecer desligado. Use um bloco de destino explícito **Aquecimento** ou **Arrefecimento** quando a preparação de regresso deve ligar o equipamento. Selecionar o destino na chegada ainda respeita a política do bloco.

Os dois seletores de **Ausência e regresso** oferecem **Predefinição**, **Modos** guardados e **Perfis** guardados. Só o seletor **Ter esta configuração pronta ao regressar** também oferece a opção **Restaurar configuração anterior**.

| Seleção | O que o Velair aplica |
|---|---|
| **Restaurar configuração anterior** | O Modo ou a combinação de Perfis registada, incluindo as [exceções por divisão](climate-profiles.pt-pt.md#a-base-with-independent-zone-exceptions). Cada viagem tem o seu próprio registo. |
| **Predefinição** | Desativa os Perfis ativos e remove as exceções por divisão. Os Perfis guardados continuam disponíveis. Se a programação semanal predefinida da divisão estiver vazia, não há objetivo programado. |
| **Modo** | Os Perfis associados a esse Modo, sem exceções por divisão. |
| **Perfil** | Apenas esse Perfil, sem exceções por divisão. As restantes divisões seguem as respetivas programações predefinidas. |

Pode escolher um Perfil num dos seletores e um Modo no outro. O tipo aparece junto ao nome. Para eliminar um Modo ou Perfil selecionado diretamente na rotina, escolha outra configuração e guarde a alteração primeiro.

1. Crie os Perfis que pretende usar durante a ausência e após o regresso, ou use Modos existentes que combinem Perfis. Ambos os seletores também oferecem Predefinição. Os Perfis de ausência podem desligar a climatização ou usar programações semanais com menor exigência.
2. Abra o separador **Regresso planeado** e adicione sinais de presença para saídas monitorizadas ou semanais. Use sensores binários, input booleans, grupos ou a zona residencial do Home Assistant (`zone.home`). Inclua sinais de qualquer pessoa que possa permanecer em casa, inclusive visitantes. O Home Assistant continua responsável por acompanhar pessoas e localizações; regras complexas ainda podem ser combinadas num auxiliar.
3. Em **Ausência e regresso**, escolha quanto tempo a casa deve permanecer vazia, qual configuração de ausência ativar e qual configuração de destino usar no regresso. O atraso predefinido é de dez minutos. Pode introduzir o tempo em minutos ou horas. A chegada é reconhecida imediatamente. Se escolher **Predefinição** para o regresso, um aviso com uma linha âmbar indica as divisões sem blocos na programação predefinida. Selecione o nome da divisão para abrir essa programação sem alterar os Perfis ativos. Use o botão de voltar para regressar a **Ausência e regresso**. As alterações nessa secção ficam no rascunho até selecionar **Guardar**.
4. Em **Horários de chegada**, informe o horário habitual de cada dia aplicável. As chegadas semanais correspondem ao dia em que a casa fica vazia. Dias sem horário usam Ausente após a confirmação de ausência e restauram o destino quando a presença é detetada, sem preparação antecipada. O Velair usa a programação do destino na chegada para preparar cada zona.
5. Ative o Pré-condicionamento adaptativo para as zonas que devem começar antes. As definições existentes e a aprendizagem local de aquecimento/arrefecimento são reutilizadas.
6. Ative **Rotina semanal** pelo interruptor na barra de status e depois Guardar. Isso ativa a confirmação automática de ausência, a seleção da configuração de ausência e os **Horários de chegada** semanais. Informar horários de chegada não ativa a rotina por si só. Regressos pontuais podem ser iniciados com o interruptor desligado. O interruptor edita o rascunho; Cancelar restaura a configuração guardada. Pare qualquer automação de presença/ausência que selecione Modos ou Perfis para essa mesma casa; dois controladores entrariam em conflito.

Os dias seguem a preferência **Primeiro dia da semana** guardada nas Definições do Velair. Informe diretamente o horário de chegada de cada dia. Se sair num dia sem horário, o Velair aplica a configuração de ausência depois da confirmação, não programa preparação antecipada e restaura o destino quando deteta presença. O fuso horário do Home Assistant aparece ao lado da rotina semanal. As alterações permanecem no rascunho até serem guardadas. Cancelar e Guardar ficam à direita do rodapé da configuração.

O resumo superior agrupa três partes da rotina em contentores separados com bordas, correspondentes às secções de configuração, sem um cartão externo nem uma linha lateral partilhada. A rotina semanal mostra a configuração de ausência, o atraso de confirmação, o pré-condicionamento adaptativo e a configuração de destino num fluxo simples; o interruptor altera a configuração de ativação da rotina. O atraso é o tempo durante o qual a casa deve permanecer vazia, e não uma estimativa de preparação. A secção de presença mostra o resultado combinado e a quantidade de fontes; expanda-a para verificar cada sinal. Sinais desconhecidos impedem a confirmação automática da saída e são diferenciados de presença confirmada. A secção de regresso rápido reúne a saída pontual e os controlos de chegada do episódio atual. As ações usam a configuração guardada; portanto, guarde ou cancele alterações de configuração pendentes antes de anunciar uma nova saída.

O formulário agrupa fontes de presença, atraso de ausência, Configuração de ausência e Configuração de destino em **Ausência e regresso**. Em contentores largos, o atraso e ambos os seletores de configuração partilham uma linha. Em tablets, o atraso fica acima dos dois seletores de configuração; no telemóvel, os três controlos ficam empilhados por essa ordem. Cada controlo mantém a ajuda ao lado. **Horários de chegada** contém apenas os campos de horários semanais, sua explicação e o fuso horário do Home Assistant. As fontes de presença usam a ação circular verde Adicionar do editor de blocos quando uma fonte é selecionada. Adicionar e Remover mantêm a aparência transparente quando desativados; quando ativados, apresentam uma sinalização visual ao passar o ponteiro do rato ou receber foco. A lista de fontes configuradas começa recolhida. O seu resumo mostra o total e as quantidades de sinais de presença, ausência e estado desconhecido; expanda-o para verificar ou remover fontes individuais. No telemóvel, o resumo ocupa toda a largura do seletor e da linha de Adicionar; ícones e números mantêm as contagens juntas, com rótulos acessíveis completos. Os contadores ficam alinhados à borda final do resumo. No telemóvel, a lista expandida tem a mesma largura do resumo, com Remover no fim de cada linha e mais espaço para nomes e IDs. Em computadores, as listas acompanham a largura do seletor. Expandir a lista não altera a configuração. Atrasos informados em horas são arredondados para o minuto mais próximo; o atraso equivalente aparece ao lado do controlo.

Os estados reconhecidos como presença são `on` e `home`; como ausência, `off` e `not_home`. Na zona residencial, zero pessoas significa ausência e uma contagem positiva significa presença. Qualquer sinal de presença torna a casa ocupada; ela só é considerada vazia quando todos os sinais indicam ausência. Se nenhum sinal indicar presença e algum estiver desconhecido ou indisponível, o estado de presença é desconhecido: ausências automáticas não podem começar. Um pedido explícito de **Aplicar configuração de ausência agora** ainda pode ativar Ausente, mas não confirma a saída enquanto a ocupação for desconhecida. Um regresso já aceite continua programado. O painel mostra o resultado combinado e cada fonte.

Selecione sinais que representem presença: um sensor de movimento desligado não significa necessariamente que ninguém está em casa.

<a id="restore-previous-setup"></a>
## Restaurar configuração anterior

Imagine que utiliza o Perfil **Vacances**. Escolha o Modo **Absent** durante a ausência e **Restaurar configuração anterior** para um regresso às 21:00.

1. Quando sai de casa, o Velair aplica **Absent**. Antes da saída, a sala estava regulada para 18 °C, mas o Perfil **Vacances** prevê 21 °C às 21:00.
2. Com o pré-condicionamento adaptativo ativado, uma estimativa de 45 minutos para aquecer a sala faria o aquecimento começar às 20:15. Numa divisão que precisasse de 20 minutos de arrefecimento, este começaria às 20:40. Cada divisão usa o seu próprio objetivo e a sua própria estimativa.
3. Às 21:00, o Velair reativa **Vacances** e as exceções por divisão registadas. Se uma divisão tinha um Perfil próprio ou usava explicitamente **Predefinição**, essa escolha também determinou o objetivo da preparação.

O Velair memoriza as programações a utilizar e consulta os blocos atuais para a hora de chegada. Alterar um objetivo ou a hora de chegada pode mudar o plano de preparação. Se a seleção inicial era **Predefinição**, é essa que será restaurada. Consulte [Limites de restauração](#restoration-limits) para saber quando a seleção é registada e o que acontece se um Perfil ficar indisponível.

<a id="timed-pauses-and-boosts"></a>
### Pausas e reforços temporizados

Uma **Pausa** ou um **Reforço** numa divisão mantém a hora de fim original durante a ausência, qualquer que seja a configuração de regresso. O ajuste tem prioridade nessa divisão sem atrasar as restantes. Por isso, um Reforço pode continuar a aquecer ou a arrefecer depois da saída.

- Se o ajuste terminar durante a ausência, a divisão pode seguir a programação de ausência ou iniciar a preparação para o regresso se já for altura de o fazer. Outros motivos de pausa ativos continuam a aplicar-se.
- Se o ajuste ainda estiver ativo na chegada, o Velair seleciona a configuração de regresso à hora prevista. A pausa ou o reforço na divisão continua até o ajuste terminar.
- Restaurar a configuração anterior nunca reinicia um ajuste já terminado. Por exemplo, uma pausa das 10:00 às 14:00 termina às 14:00 mesmo que saia às 11:00 e regresse às 21:00.

Se um Reforço terminar sem um objetivo programado aplicável, o Velair pode [restaurar o estado do termóstato registado antes do Reforço](usage.pt-pt.md#boost). Esta ação é independente da seleção de Perfis registada. Uma pausa global do programador é diferente de uma pausa numa divisão. O Regresso planeado requer a programação automática ativa.

<a id="room-preparation"></a>
## Preparação dos ambientes

Expanda **Preparação dos ambientes** abaixo do fluxo da rotina para ver cada equipamento gerido. A lista começa recolhida. Sem um regresso futuro aceite, as contagens descrevem a capacidade guardada: preparação antecipada, operação apenas na chegada e nenhuma preparação. Com um regresso aceite, o resumo partilhado conta ambientes a aguardar, em preparação, na temperatura-alvo, suspensos, indisponíveis ou definidos para agir apenas na chegada. Mostra a chegada guardada e o primeiro início estimado elegível quando disponível; ambientes individuais podem começar em horários diferentes. Expandir a lista não muda definições nem envia comandos de climatização. A mesma visão se aplica a regressos semanais e pontuais.

Cada linha identifica a divisão, a origem da programação de destino e o estado
da preparação. Se o bloco de destino usar uma predefinição do Velair, aparece
um ícone de termómetro junto do objetivo ou da ação de chegada. Passe o rato
sobre o ícone, toque nele ou dê-lhe foco com o teclado para ver
**Predefinição: nome completo** na ajuda contextual habitual. O ícone indica
a predefinição do destino mesmo enquanto a configuração de ausência pausa a
divisão. As definições diretas no destino não têm marcador de predefinição.

Uma entidade fora do Perfil ou dos Perfis associados à configuração de destino ainda usa a sua programação **Predefinição**; um comportamento normal explícito também usa Predefinição. Uma programação de Perfil usa o nome desse Perfil. Uma pausa do Perfil de destino, uma zona desativada ou a execução externa são identificadas separadamente, em vez de aparecerem como funcionamento apenas na chegada. Sem Pré-condicionamento adaptativo, um ambiente local ativado segue a sua programação efetiva na chegada; ele não é automaticamente excluído das mudanças de configuração.

Sem um regresso futuro, essa lista descreve o que a configuração guardada permite, e não prevê que o ambiente começará antes. Depois de um regresso ser aceite, ela determina o alvo de cada destino naquele horário de chegada e mostra os estados pendente, em preparação, alvo atingido, suspenso ou indisponível, com o motivo correspondente. A ausência de dados de temperatura ou de uma estimativa válida impede a preparação antecipada; Reforço, Ajuste manual e pausas explícitas mantêm a sua prioridade habitual. Sem **Aplicar configuração de ausência agora**, uma saída não confirmada não pode aparecer como em preparação. **A preparar** descreve a intenção de preparação ativa do Velair, e não confirma que o equipamento recebeu um comando ou está a funcionar fisicamente. **Temperatura-alvo atingida** significa que a temperatura medida no momento está dentro da tolerância de preparação e já pode ser verdadeiro antes da saída; isso não inicia uma ausência nem ignora a confirmação.

**Início planeado** é uma estimativa, não uma comprovação de comando de climatização ou de prontidão física. Os alvos aceitam aquecimento, arrefecimento e intervalos de temperatura. Regressos concluídos, cancelados e ignorados voltam a mostrar informações de configuração, em vez de horários de preparação obsoletos. O Diagnóstico continua a utilizar as definições guardadas pelo backend até que Guardar tenha sucesso, sem um lembrete adicional de preparação. Essa lista completa substitui a antiga lista de zonas limitada ao episódio.

<a id="preconditioning-dependencies"></a>
### Dependências de pré-condicionamento

O **Mestre do pré-condicionamento** de uma divisão também se aplica ao Regresso planeado. A sua preparação aguarda até que tanto o seu próprio início estimado quanto o início de preparação do mestre selecionado a permitam. Os dois planos pertencem ao mesmo episódio de regresso e usam sua configuração de destino; uma preparação semanal sem relação com o episódio não libera uma divisão dependente de chegada. Se o mestre não tiver preparação elegível, o dependente aguarda seu alvo normal de chegada. Consulte [Mestre do pré-condicionamento](adaptive-preconditioning.pt-pt.md#preconditioning-master).

<a id="one-off-return"></a>
## Regresso pontual

Em **Regresso pontual**, escolha uma data e um horário futuros de chegada e selecione **Planear regresso**. Data e horário ficam juntos. No telemóvel, **Planear regresso** fica na linha seguinte, alinhado à borda direita do campo de horário; em ecrãs maiores, a ação fica ao lado dos campos. A explicação aparece abaixo dos controlos. Pode fazer isso antes de sair ou quando já estiver fora. O Velair usa as definições guardadas de ausência/regresso e presença. Por predefinição, com fontes de presença configuradas, ele mantém a solicitação pendente e só aplica a configuração de ausência depois de todas as fontes indicarem ausência durante o atraso de confirmação, protegendo quem permanecer em casa. Sem fontes de presença guardadas, selecionar **Planear regresso** confirma explicitamente a sua saída: a configuração de ausência começa imediatamente, sem atraso. Nesse caso, o Velair não deduz que a casa está vazia nem deteta o seu regresso físico; ele prepara os ambientes normalmente e ativa o destino na chegada guardada. Uma fonte configurada desconhecida/indisponível continua a exigir espera por predefinição; uma entidade ausente não pode ser tratada como uma lista vazia de fontes.

Com fontes de presença guardadas, **Aplicar configuração de ausência agora** é uma caixa de seleção opcional para cada regresso pontual. A opção começa desmarcada e não é uma definição guardada da rotina. Selecioná-la aplica imediatamente a configuração de ausência guardada, mesmo enquanto há pessoas em casa. A preparação e a mudança de destino no horário definido ficam ativas imediatamente. O regresso automático por presença fica bloqueado até que todas as fontes indiquem ausência continuamente durante o atraso de confirmação configurado. Presença ou uma leitura desconhecida reinicia a espera; após a confirmação, a presença ativa o destino imediatamente.

Por exemplo, com um atraso de dez minutos e regresso às 18:00:

| Horário | Observação | Resultado |
| --- | --- | --- |
| 08:00 | Planear regresso com Aplicar configuração de ausência agora marcado, ainda em casa. | Ausente é aplicado; regresso programado e preparação ficam ativos. |
| 08:10 | Todas as fontes indicam ausência. | Iniciar confirmação de dez minutos. |
| 08:15 | Presença após uma saída curta. | Reiniciar a confirmação; manter Ausente. |
| 08:30 | Todas as fontes indicam ausência novamente. | Iniciar dez minutos completos novamente. |
| 08:40 | Todas as fontes continuaram sem presença. | Ativar o regresso automático por presença sem reaplicar Ausente. |
| 17:00 | Presença detectada. | Selecionar o destino imediatamente. |

O cartão de regresso da barra lateral, o cartão de regresso Lovelace e o resumo da Visão geral mantêm Ausente ou Preparando como estado principal. Uma linha compacta separada mostra **A aguardar a confirmação da saída** ou **A confirmar a saída** com o prazo de confirmação. Presença ou leituras desconhecidas durante a espera restauram a mensagem de espera. A ocupação real permanece visível de forma independente, inclusive quando há presença com Ausente ativo. As três vistas mantêm essa linha concisa e deixam as regras de confirmação na ajuda contextual, sem repetir o estado principal de preparação nem seu ícone. Abrir a ajuda na Visão geral não sai da página. Após a confirmação, a linha de espera desaparece e a ajuda explica que a presença já pode acionar o regresso: na ajuda da fase principal do cartão de regresso ou na ajuda do início da linha do tempo na Visão geral. A ajuda das extremidades explica seus significados, sem repetir os horários visíveis.

A linha do tempo começa quando Ausente é aplicado; sua ajuda distingue esse horário da saída física monitorizada. Seus rótulos de extremidade, marcadores de preparação dos ambientes e chegada guardada permanecem iguais. Se a ausência nunca for confirmada, a preparação programada e a mudança de destino às 18:00 ainda acontecem. **Cancelar** continua disponível antes da confirmação, assim como o comando explícito de chegada da API. Um atraso de zero minutos ainda exige observar a casa vazia. Sem fontes, a caixa de seleção é omitida e o comportamento de início imediato existente permanece igual.

A data e o horário pontuais substituem o horário semanal apenas nessa ausência. A função também funciona com a rotina automática desativada. Pode alterar ou cancelar o aviso pendente; se uma saída normal pendente não for confirmada antes do horário de chegada, ele expira sem mudar a configuração ativa. Se todas as fontes já indicarem ausência e não houver episódio ativo, planear o regresso inicia imediatamente o atraso de confirmação configurado; não é necessária uma nova mudança de sensor. Se uma ausência já estiver ativa, altere a data e o horário de chegada no editor do episódio existente; isso transforma o regresso numa exceção pontual sem aplicar a configuração de ausência novamente. Adiar uma chegada encerra a sua preparação anterior e restaura o comportamento atual de ausência até chegar o momento da nova preparação. Reforço e ajustes manuais continuam protegidos. O alvo do destino é determinado na data local de chegada selecionada, mesmo quando a preparação começa no dia anterior. Enviar o mesmo instante não reinicia a preparação. Chegadas passadas ou no instante atual e horários locais inexistentes por mudança de horário de verão são rejeitados; um horário repetido usa a sua primeira ocorrência futura.

Episódios concluídos, ignorados e cancelados continuam a bloquear o reinício da rotina automática até que seja detetada presença, para que uma casa vazia não inicie outra saída semanal sozinha. Pode selecionar explicitamente **Planear regresso** depois de qualquer episódio inativo sem esperar estar em casa. A nova solicitação usa as fontes de presença e as configurações atuais. Com fontes, ela confirma novamente a ausência pelo atraso configurado, mesmo que todos já estejam fora, sem mudar a configuração ativa imediatamente. Sem fontes, o registo explícito ativa a configuração de ausência imediatamente. O painel lateral e o cartão do dashboard mostram um novo formulário de planeamento assim que o episódio fica inativo. Se o planeamento estiver indisponível, o formulário permanece visível com **Planear regresso** desativado e uma explicação das definições guardadas necessárias e do estado do agendador. Nessa situação, um regresso ativo ainda pode ser cancelado.

Depois da saída confirmada, use **Cancelar** para interromper o regresso e restaurar o Modo e os Perfis anteriores registados, ou **Alterar chegada** para atualizar a data e o horário. Durante a confirmação de ausência, cancelar mantém a seleção ativa, porque a configuração de ausência ainda não foi aplicada. Para uma aplicação manual imediata de Ausente, Cancelar restaura a seleção anterior mesmo enquanto a saída monitorizada ainda está a ser confirmada. Desativar a rotina automática ou editar os horários semanais não cancela um regresso manual. Alterar as suas fontes de presença ou as suas configurações invalida o aviso anterior. Seleções explícitas de Modo/Perfil cancelam regressos pendentes e ativos. Um agendador parado não executa o regresso.

A primeira linha mantém o título Regresso pontual à esquerda e os indicadores de presença exclusivos do cartão à direita. A fase atual é um subtítulo compacto junto ao título, sem uma etiqueta ou linha separada. Durante a confirmação, o título do processo de temporização fornece a fase. O cartão do dashboard agrupa as contagens de presença no canto superior direito quando há fontes configuradas. Sem fontes, os contadores e o ícone de atraso sem uso são omitidos, e o painel lateral informa **Sem monitorização**, em vez de presença desconhecida. O ícone do atraso de confirmação aparece apenas antes da confirmação de uma ausência ativa; ele fica oculto durante Ausência/Preparação e em erros ativos com saída confirmada. O painel lateral não repete esses indicadores. Passe o ponteiro do rato para ver uma explicação breve da fase. Durante a confirmação de ausência, uma linha discreta de temporização explica que o Velair está a verificar se a casa permanece vazia. **Até** mostra o prazo de confirmação do backend no horário local do Home Assistant, incluindo a data quando for diferente de hoje. O Velair só ativa a configuração de ausência depois da confirmação se todas as fontes selecionadas ainda indicarem ausência. Trata-se de um prazo, e não de uma contagem decrescente ao vivo ou de uma saída confirmada. O mesmo processo aparece enquanto a rotina semanal confirma uma ausência antes de existir um episódio; a falta de dados de prazo não gera um horário inventado. Antes da confirmação da saída, um ícone de chegada e o rótulo **Chegada prevista** identificam o regresso guardado, com rótulo acessível e dica. Essa linha fica alinhada ao título e ao texto de estado. A sua data/hora guardada aparece como uma etiqueta compacta clicável, sem lápis nem sublinhado. A linha temporal confirmada usa o mesmo ícone; a data/hora de chegada guardada é uma superfície de edição mais escura, semelhante a um campo, com a mesma tipografia da data de saída. Selecione esse valor para abrir o editor de data/hora integrado. A linha de ações tem **Voltar** em azul com uma seta à esquerda e **Alterar chegada** em verde à direita. Voltar descarta as alterações de chegada não guardadas e fecha o editor sem alterar o regresso. Num painel lateral largo, o editor permanece compacto e alinhado ao ponto de chegada; a ação de alteração fica à direita abaixo dele. Ecrãs estreitos e o cartão mantêm o layout responsivo. Os campos ficam ocultos até serem solicitados. **Voltar** restaura a última chegada guardada e oculta os campos. Também remove o aviso de chegada e a proteção de navegação; alterações independentes não guardadas da configuração da rotina continuam protegidas. Reabrir o editor parte da chegada guardada. Durante uma ausência confirmada, o ponto de chegada da linha temporal é esse mesmo botão de edição, evitando duplicação. Cancelar aparece abaixo do conteúdo do episódio à esquerda, apenas enquanto o editor de chegada está fechado. Durante a edição, Cancelar fica oculto, **Alterar chegada** à direita e **Voltar** à esquerda, para descartar localmente a edição de chegada. Alterar o campo não muda o regresso planeado até que **Alterar chegada** tenha sucesso. Mudanças bem-sucedidas fecham o editor e devolvem o foco à chegada guardada. Falhas e atualizações dos sensores preservam o rascunho aberto. Um aviso de alterações não guardadas identifica a edição pendente, e navegar ou recarregar alerta antes de descartá-la. Guardar a configuração da rotina não aplica a edição de chegada. Voltar e Alterar chegada usam superfícies compactas preenchidas em azul e verde, respetivamente. As suas superfícies visíveis têm 32 pixels de altura dentro de áreas de toque de 44 pixels. O cancelamento usa uma superfície vermelha compacta com ícone/texto brancos abaixo dos dados do episódio, também com 32 pixels dentro de uma área de toque de 44 pixels; passar o rato e receber foco continuam claramente indicados. As cores de texto e ícones adaptam-se ao tema para manter a legibilidade. Ações indisponíveis usam fundo neutro e texto e ícones atenuados, com cursor de ação não permitida. Alterar chegada ganha a cor verde quando a chegada é editada. A fase permanece junto ao título. Cancelar fica à esquerda abaixo dos dados quando não há edição; Alterar chegada fica alinhado à direita abaixo do editor aberto. O painel lateral e o cartão preservam esse agrupamento no telemóvel. Planear regresso continua alinhado à direita no formulário de novo planeamento. Ações bem-sucedidas atualizam o episódio sem outra mensagem de confirmação de gravação.

<a id="home-assistant-actions"></a>
### Ações do Home Assistant

Automações, scripts e dashboards podem anunciar uma saída utilizando `velair.start_planned_return`. Tanto `return_date` (`YYYY-MM-DD`) quanto `return_time` (`HH:MM` em formato de 24 horas) são obrigatórios. Juntos, devem identificar uma chegada futura no fuso horário do Home Assistant. O seletor nativo de horário pode enviar `HH:MM:00`; segundos iguais a zero são aceites e normalizados para precisão de minutos. Escolha uma data futura para o exemplo a seguir:

```yaml
action: velair.start_planned_return
data:
  return_date: "2026-10-09"
  return_time: "19:25"
```

Esta ação usa as definições guardadas de presença e as configurações de ausência/regresso, com o mesmo comportamento de confirmação, preparação e ajustes prioritários de **Planear regresso**. Funciona com a rotina semanal desativada e atualiza a data e o horário de chegada se uma ausência já estiver ativa, sem aplicar a configuração de ausência novamente. As configurações guardadas e a Programação automática precisam de estar operacionais. As fontes são opcionais para regressos pontuais: uma lista guardada vazia aplica a configuração de ausência imediatamente; fontes configuradas mantêm as regras normais de confirmação, a menos que `apply_away_now: true` seja fornecido. Uma chegada no passado ou no instante atual é rejeitada sem substituir o regresso anterior. Um horário já passado ou inexistente por mudança de horário de verão é rejeitado; numa hora repetida, o Velair escolhe a primeira ocorrência que ainda está no futuro.

Cancelar um regresso pendente ou ativo:

```yaml
action: velair.cancel_planned_return
data: {}
```

A mesma ação de cancelamento também fecha o aviso de um episódio inativo. Ela interrompe a preparação e o regresso programado, mantendo o bloqueio de reinício automático após o cancelamento. Depois da saída confirmada, restaura o Modo e a seleção exata de Perfis guardados antes do início do episódio. Durante a confirmação de uma saída normal pendente, mantém a seleção atual. Para Ausente manual imediato, restaura a seleção guardada mesmo antes da confirmação da saída monitorizada. Um novo **Planear regresso** explícito pode substituir esse episódio inativo. O painel lateral e o cartão usam essa mesma ação de cancelamento.

<a id="cancelling-a-return-examples"></a>
## Cancelamento de um regresso: exemplos

O atraso de confirmação de ausência ocorre **antes** de aplicar a configuração de ausência. Cancelar durante esse atraso não exige restauração: o Modo e os Perfis anteriores ainda estão ativos. Cancelar depois da saída confirmada restaura a seleção registada no início daquele episódio, em vez de ativar imediatamente a configuração de regresso configurada.

Nos exemplos a seguir, considere:

- **Comfort** está ativo, selecionando os Perfis **Living room comfort** e **Bedroom comfort**.
- A configuração de ausência é **Away**, a configuração de regresso é **Evening** e a chegada está planeada para 18:00.
- As fontes indicam uma casa vazia às 13:00 e o atraso de confirmação é de cinco minutos.

<a id="cancel-before-confirmation-finishes"></a>
### Cancelar antes de terminar a confirmação

| Horário | O que acontece | Modo e Perfis selecionados |
| --- | --- | --- |
| 13:00 | Inicie um regresso. O Velair verifica se a casa permanece vazia até 13:05. | Comfort e os seus dois Perfis continuam ativos. |
| 13:02 | Selecione **Cancelar** enquanto a ausência ainda está a ser confirmada. | Comfort e os seus dois Perfis continuam ativos; Away nunca foi aplicado. |

A chegada planeada para 18:00 é removida. Não haverá ativação posterior de Away ou Evening por esse episódio cancelado.

<a id="cancel-after-departure-is-confirmed"></a>
### Cancelar depois da saída confirmada

Este é um episódio separado, com a mesma configuração inicial:

| Horário | O que acontece | Modo e Perfis selecionados |
| --- | --- | --- |
| 13:00 | Inicie um regresso e a confirmação. | Comfort e os seus dois Perfis continuam ativos. |
| 13:05 | Todas as fontes configuradas ainda indicam ausência. | O Velair aplica Away e os seus Perfis. |
| 13:10 | Selecione **Cancelar**. | O Velair restaura Comfort e os dois Perfis originais e então remove a chegada. |

O resultado é Comfort, **não** a configuração de regresso Evening configurada. Se a preparação para Evening já tiver começado, o cancelamento também a remove e restaura a seleção original. Reforços ativos, Ajustes manuais e pausas independentes mantêm a sua prioridade.

<a id="start-without-occupancy-sensors"></a>
### Iniciar sem sensores de presença

Sem fontes de presença configuradas, **Planear regresso** aplica Away imediatamente. Não há etapa de confirmação de cinco minutos. Cancelar esse regresso ativo restaura Comfort e os dois Perfis registados imediatamente antes de iniciá-lo. Um sensor configurado desconhecido ou indisponível não equivale à ausência de sensores: continua a impedir a confirmação de uma nova ausência.

<a id="default-arrival-edits-and-restart"></a>
### Predefinição, edições de chegada e reinício

Se o episódio começar em **Predefinição**, sem Perfis ativos, cancelar depois da saída confirmada regressa a Predefinição sem Perfis ativos. Uma combinação manual de Perfis é restaurada na ordem original.

Alterar a chegada de 18:00 para 19:00 ou reiniciar o Home Assistant não substitui a seleção anterior registada. Cancelar ainda restaura a seleção anterior do início desse episódio. Não recupera temperaturas ou estados HVAC anteriores do equipamento: a seleção restaurada usa as suas programações atuais, sujeitas aos ajustes prioritários existentes.

<a id="choose-another-mode-instead-of-cancelling"></a>
### Escolher outro Modo em vez de cancelar

Se selecionar explicitamente **Eco** enquanto um regresso estiver ativo, essa seleção remove o regresso e mantém Eco. O Velair não restaura Comfort depois, quando a presença mudar ou o aviso final for fechado. Isso preserva a sua escolha explícita; é uma ação diferente do botão **Cancelar** do episódio.

<a id="distinguish-the-controls"></a>
### Diferenciar os controlos

- **Cancelar** nos controlos de regresso remove o episódio como descrito acima.
- **Voltar** no editor de chegada descarta edições de chegada não aplicadas; o regresso guardado continua.
- O **X** genérico do painel de ações do cartão de climatização fecha o painel sem cancelar o regresso.
- **Cancelar**, ao lado de **Guardar** na configuração da rotina, descarta definições não guardadas, em vez de cancelar um episódio.

Para episódios antigos sem seleção anterior registada, ou se os Perfis guardados não forem mais válidos, consulte [os limites de restauração](#restoration-limits).

<a id="daily-behavior"></a>
## Funcionamento diário

Por exemplo, configure de segunda a sexta-feira às 18:15. Depois de a casa permanecer vazia pelo atraso de confirmação, o Velair ativa a configuração de ausência e determina a programação de presença às 18:15. Cada zona usa a sua própria estimativa de preparação. Uma zona que precisa de uma hora pode começar às 17:15, enquanto uma mais rápida começa depois.

O alvo é o bloco efetivo **na chegada**, incluindo a continuidade semanal. Se a programação de presença pedir 17 graus antes de 18:00 e 21 graus depois, um regresso às 18:15 prepara 21 graus mesmo que a preparação comece antes de 18:00. A programação semanal não é editada nem preenchida com blocos temporários.

No horário esperado, o Velair seleciona o destino e continua a sua programação normal. Um sinal antecipado de presença seleciona o destino imediatamente depois de a saída monitorizada ter sido confirmada. Uma chegada atrasada não muda a casa de volta para a configuração de ausência. Pausas, Reforço, Ajuste manual, zonas desativadas e um agendador parado mantêm as suas restrições existentes de aplicação. A preparação aceita aquecimento, arrefecimento e intervalos nativos `heat_cool`. O seu objetivo é aproximar o ambiente do alvo; não pode garantir uma temperatura exata.

Uma entidade pode exigir ambos os limites em Aquecimento, Arrefecimento ou Auto sem suportar `heat_cool`. O Velair programa e entrega esses alvos, mas não antecipa o início nem recolhe amostras de aprendizagem térmica para eles. A vista de preparação explica que esta funcionalidade exige Aquecimento/Arrefecimento para intervalos. O par programado permanece inalterado e o Regresso planeado aplica-o na chegada, sem preparação antecipada. Ativar o pré-condicionamento não elimina esta limitação.

<a id="preparation-and-room-assist"></a>
### Preparação e Room Assist

A configuração de destino determina o que deve estar ativo na chegada. Cada zona começa à sua própria hora estimada; a configuração inteira é selecionada na chegada, e não quando a primeira zona começa a preparar-se. Zonas que ainda não começaram continuam a seguir a programação de ausência.

Depois de uma zona começar a preparar-se, o seu alvo temporário de chegada tem prioridade sobre blocos posteriores da programação de ausência. Por exemplo, em uma ausência de dez horas com regresso às 19:25:

| Horário | Alvo deste ambiente |
|---|---|
| 09:25, ausência confirmada | A programação de ausência pede 16 graus |
| 16:25, esta zona começa a preparar-se | A programação de chegada pede 21 graus |
| 17:00, um bloco de ausência pede 18 graus | A preparação continua a procurar atingir 21 graus |
| 19:25, chegada planeada | A configuração de destino começa a sua programação normal |

Um bloco da programação de ausência não cancela a preparação de regresso da zona. Essa prioridade também vale para arrefecimento e intervalos de temperatura.

Se o Room Assist estiver ativado, seguirá o mesmo alvo temporário de chegada. Neste exemplo, ajuda a divisão a chegar a 21 graus, em vez de corrigi-lo de volta para o alvo de ausência de 16 graus. O alvo enviado à entidade de climatização pode ser diferente de 21 graus porque o Room Assist compensa diferenças entre o sensor do ambiente e a leitura da própria climatização. Correções em fila são revalidadas em relação ao alvo atual antes do envio.

Uma mudança direta de temperatura feita pelo utilizador segue a política de ajustes externos da zona. **Manter automático** reaplica o alvo que tem prioridade no momento, que durante a preparação é o alvo de chegada. Um **Ajuste manual** suspende a aplicação automática e o Room Assist da zona enquanto estiver ativo. Reforço e pausas explícitas da zona mantêm a sua prioridade existente; eles não cancelam o regresso da casa inteira. Consulte [Room Assist](room-assist.pt-pt.md) e [Ajuste manual](manual-control.pt-pt.md).

<a id="exceptions-and-restarts"></a>
## Exceções e reinícios

O separador Regresso planeado reúne o regresso aceite, a preparação de cada zona e a rotina guardada, com introdução e ajuda contextual próprias. Abra-o diretamente em `/velair/planned-return`; `/velair/preconditioning` abre o separador separado de Pré-condicionamento. As antigas URLs de subsecções continuam a abrir os separadores correspondentes. Alterar a chegada muda apenas esta ausência, não a semana guardada. **Cancelar** remove a preparação e a mudança automática para o destino. Antes da confirmação de uma ausência normal, mantém a seleção ativa; após a confirmação ou uma aplicação manual imediata de Ausente, restaura o Modo e os Perfis registados antes do início do episódio.

Uma seleção explícita de Modo ou Perfil cancela o regresso automático do episódio. Um sinal posterior de presença ou um reinício não deve substituir essa seleção. O Velair mantém o registo de ausências concluídas ou canceladas até que a casa volte a ficar ocupada.

Essa seleção explícita também cancela a preparação já em curso para o episódio, mesmo quando a configuração do Modo ou Perfil selecionado já está ativa. Isso difere de uma mudança de temperatura programada dentro da configuração de ausência, que não cancela a preparação. Nem o painel lateral nem o cartão incluem os botões Skip, I'm home ou Close; os controlos partilhados são Cancelar e Alterar chegada. O backend mantém operações separadas de ignorar e chegar para consumidores da API; os seus contratos estão documentados na [API para programadores](../developer/api.md). A ação `velair.cancel_planned_return` cancela um regresso pendente ou ativo confirmado, ou fecha o aviso de um episódio inativo. O cancelamento interrompe a preparação e o regresso programado e impede o reinício automático dessa ausência. Após uma saída confirmada ou uma aplicação manual imediata de Ausente, restaura a seleção anterior guardada de Modo/Perfis, mesmo antes da confirmação da saída monitorizada. Uma confirmação normal pendente ou um aviso final não altera a seleção. Um novo **Planear regresso** explícito ainda pode iniciar outro episódio.

<a id="restoration-limits"></a>
### Limites de restauração

Para um regresso pontual, o Velair regista a seleção quando escolhe **Planear regresso**. Para a rotina semanal, regista a seleção quando a ausência é confirmada, imediatamente antes de aplicar a configuração de ausência.

O registo mantém-se mesmo que altere a hora de chegada ou reinicie o Home Assistant. O Velair usa esse registo na chegada ao selecionar **Restaurar configuração anterior**. Também o usa ao escolher **Cancelar** após uma saída confirmada, independentemente do destino configurado. Fechar o aviso de regresso concluído não altera a seleção.

Se o Modo tiver sido removido ou estiver associado a outros Perfis, o Velair ainda pode restaurar os Perfis originais válidos como seleção manual. Se faltar um Perfil necessário ou uma exceção por divisão, ou se houver dados inválidos ou conflitos com outra seleção, o Velair não consegue preparar nem restaurar essa configuração. O Velair comunica o problema e mantém a seleção atual. Nunca a substitui por **Predefinição** sem avisar. Escolha um Modo ou Perfil válido para assumir o controlo. Continua a ser possível cancelar o regresso. Os episódios antigos sem seleção registada não permitem a sua restauração.

Após um reinício, avisos pontuais pendentes e ausências confirmadas são recuperados, em vez de começar novamente. Uma ausência não confirmada reinicia o seu atraso de confirmação. Um sensor que informa presença encerra corretamente a ausência anterior mesmo quando a chegada ocorreu com o Home Assistant offline. Uma aplicação manual imediata de Ausente mantém a condição pendente para regresso por presença após reinício: uma confirmação não concluída reinicia o atraso completo, e a presença inicial não pode contar como regresso. Uma confirmação concluída permanece concluída. A chegada programada continua a ser a referência em ambos os casos.

<a id="limits-and-backups"></a>
## Limites e cópias de segurança

- Há suporte a uma rotina para a casa inteira. As chegadas semanais continuam a ser no mesmo dia: sair depois do horário de hoje, ou num dia sem horário, ativa a configuração de ausência sem programar o regresso de amanhã. Regressos pontuais podem utilizar qualquer data futura.
- Calendários, turnos rotativos e rotinas automáticas com chegada no dia seguinte não são interpretados.
- Sem pré-condicionamento ativado, leitura de temperatura ou alvo térmico, o destino ainda muda na chegada, mas essa zona não se prepara antes.
- Transições que afetam zonas com execução externa são rejeitadas antes da mudança de configuração; o Velair não retira o controlo local ao respetivo controlador.
- O blueprint genérico de presença/ausência existente não muda e continua útil em outras instalações e ações.
- As cópias de segurança portáteis incluem a configuração da rotina. Uma cópia com **Restaurar configuração anterior** requer o modelo portátil 36. A seleção registada, o episódio de presença e os temporizadores ficam de fora. As rotinas importadas permanecem desativadas até serem ativadas explicitamente.

Consulte [Perfis climáticos](climate-profiles.pt-pt.md), [Pré-condicionamento adaptativo](adaptive-preconditioning.pt-pt.md) e [Ajuste manual](manual-control.pt-pt.md) para os controlos subjacentes.

<a id="overview-and-diagnostics"></a>
## Visão geral e Diagnóstico

A Visão geral exibe um resumo compacto da casa durante um episódio semanal ou pontual, ou quando uma ocorrência exige atenção. Identifica origem e estado e mostra o prazo de confirmação ou a chegada prevista quando aplicável. Para um regresso aceite, contadores compactos com ícones mostram as quantidades de preparação com ajuda ao passar o rato, receber foco ou tocar. Uma saída confirmada acrescenta uma linha do tempo apenas de leitura com horários de saída e chegada, as configurações selecionadas nessas extremidades e pontos estimados de preparação para cada equipamento elegível, com cor e nome correspondentes na legenda abaixo. Cada entrada da legenda também mostra o início estimado da preparação ao lado do nome, na mesma linha, utilizando o fuso horário e o formato de hora do Home Assistant; inícios numa data posterior incluem a data. Os pontos correspondem aos círculos de 8px da legenda; uma marca vertical neutra identifica o horário atual. A legenda ocupa uma linha por padrão: nomes longos são encurtados visualmente, e o botão "+N equipamentos" expande os outros ambientes em linhas adicionais dentro do resumo. Selecione "Mostrar menos" para restaurar a legenda de uma linha. Cada ambiente mantém sua cor e a ajuda com nome completo/início estimado, disponível por rato, foco ou toque. Expandir ou recolher não navega nem muda o regresso.

Apenas a preparação adaptativa com início estimado válido é desenhada; ambientes apenas de chegada, suspensos, já no alvo ou indisponíveis são excluídos. Pontos sobrepostos partilham um círculo dividido em setores coloridos iguais, um por equipamento. Passe o rato, dê foco ou toque no ponto ou entrada da legenda para ver o início estimado de cada ambiente. São estimativas atuais, não um histórico da atividade real dos dispositivos. A linha do tempo fica ao lado do resumo quando há espaço e abaixo em contentores estreitos. Mede tempo decorrido de ausência, não progresso térmico. Selecione o resumo fora das ajudas para abrir os detalhes no separador Regresso planeado; as ajudas não navegam nem mudam o regresso.

**Próximos eventos durante um regresso ativo**

Visão geral e cartões de próximos eventos do dashboard mostram a próxima mudança de controlo projetada para cada equipamento, identificando a origem como programação semanal ou Regresso planeado. Uma ação semanal anterior ao início da preparação continua elegível. Quando a preparação de regresso assume o controlo de um equipamento, sua próxima transição é a chegada, em vez de um bloco de ausência sem relação, mesmo quando o ambiente já atingiu o alvo. Equipamentos sem intervenção de regresso mantêm seus eventos semanais.

Inícios de preparação são estimativas baseadas nas medições atuais. A chegada pode mudar a temperatura, opções HVAC, desligar ou ativar um Perfil pausado; não é necessariamente um comando de temperatura. Reforço, controlo manual e pausas mantêm a prioridade existente. Linhas suspensas explicam o bloqueio e mostram um término conhecido apenas quando todos os bloqueios ativos têm um; esse término não promete que a preparação começará então. Eventos semanais e de regresso usam o mesmo layout compacto: nome do equipamento, origem curta, horários, ação e modo HVAC. A ajuda informativa no fim da linha fornece a fase completa, Configuração de chegada, motivo de suspensão/término conhecido e referência ao evento semanal atual quando o regresso tem prioridade. Abra por rato, foco ou toque. Não há subtítulo de estado abaixo do nome. Larguras de coluna são partilhadas por todas as linhas e se ajustam ao maior valor exibido, evitando espaços vazios fixos em horários, ações e HVAC. Listas estreitas mantêm eventos numa linha com rolagem horizontal e coluna de nomes fixa; dados não passam para outra linha.

Essas previsões não confirmam o envio aos dispositivos nem mudam a execução. Sensores de próximo evento existentes e vistas dedicadas de antecipação semanal mantêm seu significado semanal. Instale atualizações correspondentes de integração e frontend para ver previsões efetivas; um backend antigo continua fornecendo eventos semanais.

Um sinal violeta na climatização identifica o controlo atual do Regresso planeado. O estado operacional existente continua visível: esse sinal explica a origem, em vez de substituir os estados de aquecimento, arrefecimento, pausa, programação ou pré-condicionamento. Estimativas de início futuro são identificadas separadamente. Controlo manual, Reforço e pausas independentes mantêm a sua prioridade. A identificação de ausência cobre os Perfis de ausência efetivos do episódio, ou Predefinição quando selecionado explicitamente como configuração de ausência; não cobre uma entidade não associada que apenas mantenha a sua programação Predefinição. A preparação pode legitimamente utilizar a programação Predefinição do destino quando o backend seleciona o alvo de chegada dessa entidade.

As zonas da Visão geral mostram um indicador compacto de regresso junto dos indicadores existentes de Perfil e conforto: o estado de preparação do ambiente e sua temperatura ou intervalo de chegada quando disponível. A ajuda cobre o indicador inteiro e abre por rato, foco ou toque. Explica o estado, início estimado, chegada, motivo de suspensão ou indisponibilidade e atribuição atual do controlo de regresso, sem adicionar um painel de preparação de várias linhas à zona. Um ambiente ainda seguindo Ausente pode mostrar sua preparação futura sem afirmar que ela já controla o ambiente. Estimativas ausentes não são inventadas; regressos concluídos, cancelados e ignorados não mantêm uma prévia ativa. Cartões de climatização mantêm sua apresentação detalhada de preparação.

O Diagnóstico mostra o estado atual da casa, a origem do controlo e o estado de preparação de cada entidade, incluindo por que a preparação está suspensa ou indisponível. A categoria de histórico Regresso planeado regista transições aceites relevantes, sem entradas duplicadas ao atualizar o painel. As suas entradas partilham o limite existente de 100 eventos durante a execução e são apagadas no reinício. As preferências de categorias guardadas são mantidas. Relatórios descarregados incluem essas informações e removem identificadores operacionais de Modos e Perfis. A intenção de controlo e o sucesso da entrega continuam a ser informações distintas.

<a id="dashboard-card"></a>
## Cartão do dashboard

O cartão Lovelace opcional mostra os controlos compactos de Regresso pontual. Seu cabeçalho inclui as quantidades de fontes de presença, ausência e estado desconhecido e o atraso guardado de confirmação. Um regresso aceite mostra etiquetas compactas dos estados de preparação; suas ajudas de rato, teclado e toque mantêm as contagens, horários de chegada e primeiro início estimado elegível. A linha do tempo da casa usa o gráfico do painel: tipografia de datas correspondente, campo escuro de chegada editável, marca neutra Agora e pontos de preparação individuais elegíveis. A legenda começa numa linha, expande dentro do cartão com +N e recolhe com Mostrar menos. Rótulos de configuração ficam abaixo da linha. Nome e início estimado de cada equipamento permanecem acessíveis nas ajudas dos pontos e da legenda. Ajudas contextuais também explicam saída, ícone de chegada, fase atual, contadores de presença e atraso de confirmação por rato, foco ou toque. A ajuda de presença lista os nomes das fontes configuradas correspondentes. O campo de chegada continua sendo um botão de edição; sua ajuda fica no ícone de chegada adjacente. Configuração semanal, lista de fontes e detalhes completos de preparação permanecem no painel lateral. Configure a casa primeiro no painel lateral.

```yaml
type: custom:velair-card
view: planned-return
```

Selecione **Regresso planeado** no editor visual do cartão. O cartão atua no mesmo episódio persistido que o painel lateral e os outros cartões. Aceita datas e horários futuros de regresso. Episódios ativos oferecem **Cancelar** e **Alterar chegada**; Cancelar interrompe o regresso aceite e restaura a seleção anterior registada de Modo/Perfis depois da saída confirmada ou de uma aplicação manual imediata de Ausente, mesmo antes da confirmação da saída monitorizada. Uma confirmação normal pendente mantém a seleção. Após a conclusão, o cancelamento ou qualquer outro episódio inativo, o cartão mostra um novo formulário de planeamento sem esperar uma mudança de presença. Configuração guardada inválida ou agendador parado desativa o planeamento e as alterações, mas um regresso ativo ainda pode ser cancelado. O painel lateral usa os mesmos botões e ciclo de vida do episódio; a configuração semanal e o seu interruptor de ativação permanecem ali. Apenas os indicadores finais de fontes/atraso são exclusivos do cartão; painel lateral e cartão partilham o subtítulo de fase junto ao título, a edição de chegada e a linha temporal. Durante a confirmação, o bloco do processo de temporização substitui o subtítulo. Essa visão da casa não tem filtro de termóstato.

O cartão **Termóstato: vista técnica** também pode oferecer **Regresso pontual** como ação rápida fornecida pelo Velair, junto de Reforço e Pausa. Ative-a no editor de ações do cartão, escolha se quer mostrar o seu nome ou coloque-a em Mais. O editor agrupa Reforço, Pausa e Regresso pontual primeiro, mesmo quando desativados. A ação abre os mesmos controlos compactos no painel inferior, com um título simples como os de Reforço e Pausa. Os três formulários usam a altura compacta existente de 38 pixels nos campos. Uma saída ativa usa a linha do tempo refinada da aba Regresso planeado: tipografia correspondente de saída/chegada, superfície de chegada editável mais escura, marca neutra Agora e um ponto de preparação apenas para o equipamento selecionado no cartão. O painel omite etiquetas de estado de preparação e mostra o nome e o início estimado do equipamento selecionado na legenda. Se não houver estimativa atual válida de preparação antecipada para ele, a linha do tempo é substituída por uma explicação breve: operação apenas na chegada, alvo atingido, suspensão e motivo, preparação indisponível ou estimativa ausente. A estimativa de outro equipamento nunca substitui a do ambiente selecionado. A chegada guardada permanece editável e o cancelamento disponível mesmo sem linha do tempo. Indicadores de presença permanecem no cabeçalho. Essa ação controla o regresso da casa inteira, incluindo outros equipamentos; não se limita ao equipamento mostrado. Parágrafos repetidos de contagem regressiva e a secção de primeiro início são omitidos. O cartão dedicado da casa mostra o mesmo gráfico para todos os equipamentos elegíveis e mantém etiquetas e legenda da casa. O X do painel fecha os controlos sem cancelar a saída. Fechar com alterações de chegada não guardadas pergunta se pretende descartá-las; fechar fica bloqueado enquanto uma ação é executada. Essa ação sempre controla a casa inteira, independentemente da entidade de climatização selecionada. Definições existentes do cartão mantêm a ação oculta. Novos cartões criados pelo seletor de cartões do Home Assistant a incluem ativada; definições YAML precisam de a ativar com `type: planned-return` em `climate_actions`.

Durante **Away** e **A preparar para a chegada**, o cartão mostra o horário de aplicação de Ausente e a chegada guardada com os nomes das configurações de ausência e regresso do episódio. Com uma aplicação manual imediata de Ausente, essa aplicação pode anteceder a saída física confirmada. Um indicador de horário atual, identificado pela ajuda **Agora**, avança conforme o tempo UTC decorrido, inclusive durante mudanças de relógio, e permanece dentro da barra. Os pontos inicial e final incluem datas quando as suas datas no calendário do Home Assistant diferem. Edições de chegada não guardadas não alteram essa barra. Saídas normais pendentes e estados finais, ou episódios sem horário de aplicação de Ausente, mantêm um estado estático sem linha temporal. O painel lateral e o cartão atualizam os seus relógios locais uma vez por minuto apenas enquanto visíveis e ativos, e imediatamente ao voltar a ficar visíveis; essa atualização de exibição nunca solicita dados do backend.

Na aba Regresso planeado, a linha do tempo omite contadores de preparação e o resumo de contagem regressiva de várias linhas, pois os estados dos ambientes já são explicados acima. Os horários de saída guardada e chegada editável ficam acima da linha. Ambas as datas usam a mesma tipografia. A chegada aparece numa superfície mais escura semelhante a um campo, que abre o editor ao ser pressionada, sem lápis nem sublinhado. Rótulos das configurações de ausência e destino ficam abaixo. Uma marca vertical neutra mostra Agora no fim do segmento decorrido. Equipamentos elegíveis têm pequenos pontos coloridos de preparação e legenda correspondente com nome e início estimado, com suas próprias ajudas de início estimado. Pontos sobrepostos partilham um círculo segmentado. A legenda expande dentro do painel sob solicitação e pode ser recolhida. Equipamentos suspensos, já no alvo, apenas de chegada ou indisponíveis continuam nos detalhes de Preparação dos ambientes acima em vez de receber pontos inventados. O cartão da casa mantém etiquetas de estado de preparação. A secção detalhada Preparação dos ambientes permanece disponível acima; a linha do tempo não repete o primeiro início estimado em outro painel expansível. Mudar a chegada guardada ou o destino redefine a expansão da legenda e descarta estimativas antigas. Editar um rascunho de chegada não altera a projeção guardada. Os controlos existentes de cancelamento e edição permanecem.

Os controlos do dashboard usam o mesmo gráfico. O cartão da casa mantém etiquetas de estado porque não inclui a secção completa de preparação da aba. Ele mantém todos os pontos atuais de equipamentos elegíveis, enquanto a ação embutida no cartão de climatização mostra apenas o ambiente selecionado, com nome e início estimado na legenda. Campos de edição de data/hora mantêm o tamanho compacto e os controlos Voltar/Alterar. Abrir o editor mantém a linha do tempo aceita inalterada; Voltar restaura a chegada guardada. Aceitar outra chegada ou destino redefine a expansão da legenda da casa e descarta estimativas antigas. Ambientes suspensos, já no alvo, indisponíveis e apenas de chegada não recebem pontos. Um ponto anterior à saída fica posicionado na borda, enquanto sua ajuda mantém a estimativa real. O progresso decorrido mede tempo até a chegada, não progresso térmico. Quando uma estimativa da casa está indisponível, as ajudas de preparação explicam o estado conhecido sem sugerir que a preparação está desativada.
