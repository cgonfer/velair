<a id="resilient-climate-delivery"></a>
# Envio resiliente de comandos de climatização
<!-- velair-docs:start -->
Traduções: [Original em inglês](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [Status das traduções](../translation-status.md)

<details>
<summary>Status desta tradução</summary>

| Informação | Status |
| --- | --- |
| Versão de referência | 1.9.3-beta.23 |
| Última sincronização | 2026-12-31 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

O Velair preserva a intenção de controle do agendador quando um termostato gerenciado está temporariamente sem conexão.

Se uma entidade ficar `unknown` ou `unavailable`, o Velair espera que o Home Assistant informe que ela está disponível novamente. Esse comportamento responde a mudanças de estado; o Velair não consulta o dispositivo periodicamente. Quando a conexão volta, ele verifica o que deve estar ativo *agora*, em vez de repetir o comando que estava vigente antes da interrupção.

Por exemplo, um Perfil de ausência pode ter solicitado 17 °C enquanto o termostato estava offline. Se o modo de presença for selecionado antes da reconexão, o Velair determina e envia a temperatura atual desse modo, não os dados antigos de 17 °C. A mesma regra se aplica a Modos, Reforço, Pausa, Room Assist e preparação antecipada pelo pré-condicionamento adaptativo.

<a id="automatic-delivery-retries"></a>

## Novas tentativas automáticas de envio

Em **Configurações → Dispositivos de climatização e grupos**, expanda uma zona controlada localmente e procure a seção **Comportamento**. A opção **Novas tentativas automáticas de envio** vem ativada por padrão. Os membros de um grupo de cômodo compartilham a mesma configuração.

Se o seu hub já coloca os comandos em fila, desative essa opção. O Velair fará uma única tentativa por nova solicitação, mesmo que o Home Assistant rejeite a chamada. Quando o comando é aceito, o Velair aguarda até 5 segundos pela confirmação e continua reconhecendo as confirmações que chegarem mais tarde. Desativar a opção cancela as novas tentativas pendentes e deixa a chamada em andamento terminar. Salvar essa configuração não envia comandos ao equipamento.

Se a zona estava offline antes da primeira tentativa, o Velair envia a solicitação vigente quando ela se reconecta. Com a opção desativada, uma reconexão após a primeira tentativa não provoca um novo envio. Um grupo configurado para enviar a todos os membros faz a tentativa assim que pelo menos um deles está disponível. Se as novas tentativas estiverem desativadas, os membros que estiverem offline nesse momento não receberão o comando.

Com a opção ativada, se o Home Assistant rejeitar uma chamada de climatização ou o equipamento continuar informando um valor diferente do solicitado, o Velair fará no máximo duas novas tentativas. Ele aguarda cerca de 2 segundos antes da primeira e mais 10 segundos antes da segunda. Após o último envio aceito, o Velair espera 5 segundos pela confirmação. Se o equipamento informar o valor solicitado antes disso, o Velair confirma o valor e encerra as tentativas.

A recuperação é independente para cada zona gerenciada. Se vários equipamentos separados mudarem de bloco ao mesmo tempo, apenas aquele cujo alvo permanecer diferente receberá uma nova tentativa. Os demais equipamentos não são atrasados nem recebem seus comandos novamente. Essas verificações usam os estados informados pelo Home Assistant e os listeners existentes de mudança de estado, sem leituras periódicas do dispositivo.

Antes de tentar novamente, o Velair verifica outra vez a intenção atual, incluindo qualquer novo bloco, Reforço ou pausa. Uma intenção mais recente ou a parada ou o descarregamento do Velair cancela o trabalho pendente obsoleto daquele equipamento. O Diagnóstico mostra se a confirmação está pendente, concluída, recuperada após uma nova tentativa ou ainda não confirmada. Uma falha silenciosa recuperada também permanece no histórico limitado de envio.

Com as novas tentativas ativadas, a reconexão mantém o prazo de confirmação em andamento e as tentativas restantes. Se não houver recuperação pendente, começa um novo ciclo de envio para o valor atual. As atualizações de estado de rotina nunca reiniciam a contagem de tentativas. Se o equipamento informar o valor solicitado mais tarde, a divergência desaparece sem novo envio.

Quando o Home Assistant é desligado ou reiniciado, o Velair cancela as tarefas de recuperação e os temporizadores de confirmação pendentes sem esperar pelos dispositivos offline.

Os ajustes manuais de temperatura são executados uma única vez. O Velair não reaplica uma temperatura manual antiga quando o equipamento se reconecta mais tarde.

Com **Desligar e permitir ajustes externos** (`turn_off_once`), o Velair também faz uma única tentativa, mesmo com as novas tentativas ativadas. Se o equipamento estiver offline, a pausa da zona ou do Perfil continua ativa. Para evitar desfazer uma alteração externa posterior, o Velair não envia o comando para desligar quando o equipamento se reconecta.

Um evento do Velair que indica aplicação bem-sucedida significa que o Home Assistant aceitou toda a sequência de chamadas de climatização, incluindo o modo solicitado e as opções compatíveis. Ele não confirma que o equipamento físico atingiu a temperatura. Use o estado da entidade de climatização e o diagnóstico da integração do dispositivo para observar sua operação real.

Esse comportamento funciona com aquecimento, resfriamento, temperaturas-alvo únicas, faixas nativas `heat_cool`, desligamento e opções compatíveis de ventilação, preset, oscilação e umidade. Os blocos somente com opções adicionais usam o mesmo mecanismo de envio sem definir uma temperatura-alvo ou um modo HVAC. As chamadas de serviço são sequenciais: se uma chamada posterior falhar, uma opção anterior pode já ter sido alterada, mas o Velair não informa que o bloco inteiro foi aplicado.
