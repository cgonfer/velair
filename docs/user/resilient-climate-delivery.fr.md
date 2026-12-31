<a id="resilient-climate-delivery"></a>
# Transmission résiliente des commandes climatiques
<!-- velair-docs:start -->
Traductions: [Original en anglais](resilient-climate-delivery.md) · [Español](resilient-climate-delivery.es.md) · [Français](resilient-climate-delivery.fr.md) · [Deutsch](resilient-climate-delivery.de.md) · [Italiano](resilient-climate-delivery.it.md) · [Nederlands](resilient-climate-delivery.nl.md) · [Polski](resilient-climate-delivery.pl.md) · [Português (Brasil)](resilient-climate-delivery.pt-br.md) · [Português (Portugal)](resilient-climate-delivery.pt-pt.md) · [Русский](resilient-climate-delivery.ru.md) · [État des traductions](../translation-status.md)

<details>
<summary>État de cette traduction</summary>

| Information | État |
| --- | --- |
| Version de référence | 1.9.3-beta.23 |
| Dernière synchronisation | 2026-12-31 |
| Révision linguistique | Traduction assistée par IA |
| Par rapport à l’original | Synchronisée avec l’original anglais. |

</details>

---
<!-- velair-docs:end -->

Velair préserve les consignes du planificateur pendant la reconnexion d’un thermostat géré temporairement indisponible.

Si une entité devient `unknown` ou `unavailable`, Velair attend que Home Assistant la signale de nouveau disponible. Ce fonctionnement repose sur les changements d’état ; Velair n’interroge pas périodiquement l’appareil. À la reconnexion, il vérifie ce qui doit être actif *maintenant*, sans rejouer la commande en vigueur avant la coupure.

Supposons qu’un profil Absence ait demandé 17 °C pendant qu’un thermostat était hors ligne. Si le mode Présence est sélectionné avant sa reconnexion, Velair détermine et transmet la consigne Présence actuelle, au lieu de l’ancienne commande à 17 °C. La même règle s’applique aux modes, au Forçage, à la Pause, à Room Assist et au préconditionnement adaptatif anticipé.

<a id="automatic-delivery-retries"></a>

## Nouvelles tentatives d’envoi automatiques

Dans **Réglages → Équipements et groupes**, dépliez une zone pilotée localement. Sous **Comportement**, l’option **Nouvelles tentatives d’envoi automatiques** est activée par défaut. Les membres d’un groupe de pièce partagent le même réglage.

Si votre passerelle met déjà les commandes en file d’attente, désactivez cette option. Velair effectue alors une seule tentative par nouvelle demande, même si Home Assistant refuse l’appel. Si la commande est acceptée, Velair attend jusqu’à 5 secondes la confirmation de la consigne et continue à prendre en compte les confirmations tardives. La désactivation annule les nouvelles tentatives en attente et laisse l’appel en cours se terminer. L’enregistrement du réglage n’envoie aucune commande à l’équipement.

Si la zone était hors ligne avant la première tentative, Velair transmet la demande en vigueur dès la reconnexion. Lorsque les nouvelles tentatives sont désactivées, une reconnexion après un premier envoi ne déclenche pas de nouvel envoi. Un groupe configuré pour envoyer la commande à tous ses membres effectue sa tentative dès qu’au moins un membre est disponible. Les membres alors hors ligne ne recevront pas cette commande si les nouvelles tentatives sont désactivées.

Si l’option est activée et que Home Assistant refuse l’appel ou que l’équipement continue de signaler une consigne différente, Velair effectue au maximum deux nouvelles tentatives. Il attend environ 2 secondes avant la première, puis environ 10 secondes de plus avant la seconde. Après le dernier envoi accepté, Velair attend 5 secondes la confirmation de la consigne. Si l’équipement signale la valeur demandée plus tôt, Velair la confirme et cesse de réessayer.

Le rétablissement est indépendant pour chaque zone gérée. Si plusieurs équipements distincts changent de bloc ensemble, seul celui dont la consigne reste différente reçoit une nouvelle tentative. Les autres ne sont ni retardés ni commandés à nouveau. Ces vérifications utilisent les états signalés par Home Assistant et les écouteurs de changements d’état existants, sans interrogation périodique de l’appareil.

Avant de réessayer, Velair vérifie à nouveau la consigne actuelle, y compris tout nouveau bloc, Forçage ou pause. Une consigne plus récente, l’arrêt ou le déchargement de Velair annule les opérations obsolètes en attente pour cet équipement. Diagnostic indique si la confirmation est en attente, obtenue, rétablie après une nouvelle tentative ou toujours absente. Un échec silencieux corrigé reste également dans l’historique de transmission limité.

Lorsque les nouvelles tentatives sont activées, une reconnexion conserve le délai de confirmation en cours et les tentatives restantes. Si aucun rétablissement n’est en cours, un nouveau cycle d’envoi commence pour la consigne actuelle. Les mises à jour d’état ordinaires ne réinitialisent jamais la limite de tentatives. Si l’équipement signale la bonne consigne plus tard, l’écart disparaît sans nouvel envoi.

À l’arrêt ou au redémarrage de Home Assistant, Velair annule les tâches de rétablissement et les minuteries de confirmation en attente sans attendre les équipements hors ligne.

Les actions manuelles de température sont exécutées une seule fois. Velair ne réapplique pas une ancienne consigne manuelle après la reconnexion de l’appareil.

Avec **Éteindre et autoriser les réglages externes** (`turn_off_once`), Velair ne fait qu’une seule tentative, même si les nouvelles tentatives automatiques sont activées. La pause de zone ou de Profil reste active si l’équipement était hors ligne. À la reconnexion, Velair n’envoie pas la commande d’arrêt pour éviter d’annuler un réglage externe effectué entre-temps.

Un événement Velair indiquant une application signifie que Home Assistant a accepté toute la séquence d’appels climatiques, y compris le mode demandé et les options prises en charge. Cela ne confirme pas que l’appareil physique a atteint la température. Consultez l’état de l’entité climatique et le diagnostic de son intégration pour observer son fonctionnement réel.

Ce comportement s’applique au chauffage, au refroidissement, aux consignes uniques, aux plages natives `heat_cool`, aux actions d’arrêt et aux options prises en charge de ventilation, de préréglage, d’oscillation et d’humidité. Les blocs contenant uniquement des options suivent les mêmes règles de transmission, sans définir de consigne ni de mode HVAC. Leurs appels de services sont séquentiels : si un appel ultérieur échoue, une option précédente peut déjà avoir changé, mais Velair ne signale pas que le bloc complet a été appliqué.
