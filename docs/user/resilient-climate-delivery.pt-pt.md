<a id="resilient-climate-delivery"></a>
# Envio resiliente de comandos de climatização
<!-- velair-docs:start -->
Traduções: [Original em inglês](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Estado das traduções](../translation-status.md)

<details>
<summary>Estado desta tradução</summary>

| Informação | Estado |
| --- | --- |
| Versão de referência | 1.9.3-beta.23 |
| Última sincronização | 2026-12-31 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

O Velair preserva a intenção de controlo do agendador quando um termóstato gerido está temporariamente sem ligação.

Se uma entidade ficar `unknown` ou `unavailable`, o Velair espera que o Home Assistant indique que está novamente disponível. Este comportamento responde a alterações de estado; o Velair não consulta o dispositivo periodicamente. Quando a ligação é restabelecida, verifica o que deve estar ativo *agora*, em vez de repetir o comando que estava em vigor antes da interrupção.

Por exemplo, um Perfil de ausência pode ter solicitado 17 °C enquanto o termóstato estava indisponível. Se o modo de presença for selecionado antes de a ligação ser restabelecida, o Velair determina e envia a temperatura atual desse modo, não os dados antigos de 17 °C. A mesma regra aplica-se a Modos, Reforço, Pausa, Room Assist e preparação antecipada pelo pré-condicionamento adaptativo.

<a id="automatic-delivery-retries"></a>

## Novas tentativas automáticas de envio

Em **Definições → Dispositivos de climatização e grupos**, expanda uma zona controlada localmente e procure a secção **Comportamento**. A opção **Novas tentativas automáticas de envio** está ativada por predefinição. Os membros de um grupo de divisão partilham a mesma definição.

Se a central já coloca os comandos em fila de espera, desative esta opção. O Velair fará uma única tentativa por cada novo pedido, mesmo que o Home Assistant rejeite a chamada. Quando o comando é aceite, o Velair aguarda até 5 segundos pela confirmação e continua a reconhecer as confirmações que chegarem mais tarde. Desativar a opção cancela as novas tentativas pendentes e deixa terminar a chamada em curso. Guardar esta definição não envia comandos ao equipamento.

Se a zona estava desligada da rede antes da primeira tentativa, o Velair envia o pedido em vigor quando a ligação for restabelecida. Com a opção desativada, restabelecer a ligação após a primeira tentativa não provoca um novo envio. Um grupo configurado para enviar a todos os membros faz a tentativa assim que pelo menos um deles está disponível. Se as novas tentativas estiverem desativadas, os membros sem ligação nesse momento não receberão o comando.

Com a opção ativada, se o Home Assistant rejeitar uma chamada de climatização ou o equipamento continuar a comunicar um valor diferente do pedido, o Velair fará, no máximo, duas novas tentativas. Aguarda cerca de 2 segundos antes da primeira e mais 10 segundos antes da segunda. Após o último envio aceite, o Velair espera 5 segundos pela confirmação. Se o equipamento comunicar o valor pedido antes disso, o Velair confirma o valor e termina as tentativas.

A recuperação é independente para cada zona gerida. Se vários equipamentos separados mudarem de bloco ao mesmo tempo, apenas aquele cujo alvo permanecer diferente receberá uma nova tentativa. Os restantes equipamentos não são atrasados nem recebem novamente os seus comandos. Estas verificações utilizam os estados comunicados pelo Home Assistant e os listeners existentes de alteração de estado, sem leituras periódicas do dispositivo.

Antes de tentar novamente, o Velair verifica de novo a intenção atual, incluindo qualquer novo bloco, Reforço ou pausa. Uma intenção mais recente, a paragem do Velair ou a desativação da integração cancela o trabalho pendente obsoleto desse equipamento. O Diagnóstico mostra se a confirmação está pendente, concluída, recuperada após uma nova tentativa ou ainda não confirmada. Uma falha silenciosa recuperada também permanece no histórico limitado de envio.

Com as novas tentativas ativadas, o restabelecimento da ligação mantém o prazo de confirmação em curso e as tentativas restantes. Se não houver recuperação pendente, começa um novo ciclo de envio para o valor atual. As atualizações de estado habituais nunca reiniciam a contagem de tentativas. Se o equipamento comunicar o valor pedido mais tarde, a divergência desaparece sem novo envio.

Quando o Home Assistant é encerrado ou reiniciado, o Velair cancela as tarefas de recuperação e os temporizadores de confirmação pendentes sem esperar pelos dispositivos sem ligação.

Os ajustes manuais de temperatura são executados uma única vez. O Velair não volta a aplicar uma temperatura manual antiga quando o equipamento restabelece a ligação mais tarde.

Com **Desligar e permitir ajustes externos** (`turn_off_once`), o Velair também faz uma única tentativa, mesmo com as novas tentativas ativadas. Se o equipamento estiver sem ligação, a pausa da zona ou do Perfil continua ativa. Para evitar desfazer uma alteração externa posterior, o Velair não envia o comando para desligar quando a ligação é restabelecida.

Um evento do Velair que indica uma aplicação bem-sucedida significa que o Home Assistant aceitou toda a sequência de chamadas de climatização, incluindo o modo solicitado e as opções compatíveis. Não confirma que o equipamento físico atingiu a temperatura. Utilize o estado da entidade de climatização e o diagnóstico da integração do dispositivo para observar o seu funcionamento real.

Este comportamento funciona com aquecimento, arrefecimento, temperaturas-alvo únicas, intervalos nativos `heat_cool`, desligamento e opções compatíveis de ventilação, predefinição, oscilação e humidade. Os blocos apenas com opções adicionais usam o mesmo mecanismo de envio sem definir uma temperatura-alvo ou um modo HVAC. As chamadas de serviço são sequenciais: se uma chamada posterior falhar, uma opção anterior pode já ter sido alterada, mas o Velair não indica que o bloco inteiro foi aplicado.
