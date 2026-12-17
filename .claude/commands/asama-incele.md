---
description: Bir aşamayı bağımsız inceleyici ajanla inceletir ve bulguları düzeltir
argument-hint: <aşama no>
---
Aşama $ARGUMENTS'i incele.

1. `inceleyici` alt ajanını çalıştır: CLAUDE.md'deki Aşama $ARGUMENTS maddelerine göre ilgili commit aralığını incelesin ve raporunu versin.
2. Raporu bana özetle (Sonuç + Kritik/Önemli bulgular).
3. Kritik ve Önemli bulguları düzelt; Küçük olanları makulse düzelt, değilse CLAUDE.md "Açık sorunlar"a ekle.
4. Build, test ve web export yeşilse commit at ("Aşama $ARGUMENTS: inceleme düzeltmeleri"). Sonra `gelistirme`yi push etmek için bana sor.
