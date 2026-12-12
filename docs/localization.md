[Deutsch](localization.md) · [English](localization.en.md)

# Sprachen im Panel

Das Panel unterstützt Deutsch und Englisch. Unter **Einstellungen → Sprache** stehen **Automatisch**, **English** und **Deutsch** zur Auswahl. Automatisch folgt der Sprache des Home-Assistant-Profils. Bei anderen Sprachen wird Englisch verwendet; in der eigenständigen Entwicklungsansicht gilt die Browsersprache.

Die Auswahl wird in diesem Browser gespeichert und sofort angewendet. Die aktuelle Ansicht und ihr Zustand bleiben erhalten. Andere Browser und Home-Assistant-Profile werden nicht geändert. Die Einrichtungs- und Optionsdialoge von Home Assistant verwenden dessen normales Übersetzungssystem.

## Übersetzungen pflegen

Die Kataloge liegen unter `custom_components/openwrt_router/frontend/locales/en.json` und `de.json`. Schlüssel und benannte Platzhalter müssen übereinstimmen. Neue Meldungen erhalten beschreibende Schlüssel und werden mit `t(key, parameters)` aus `i18n/index.ts` ausgegeben. React-Komponenten abonnieren Sprachänderungen mit `useLanguage()`. Statische Beschriftungstabellen verwenden `localized(...)`.

Ganze Sätze mit benannten Platzhaltern verwenden und die gemeinsamen Helfer für Mehrzahl, Zahlen, Datum und Dauer nutzen. Übersetzte Werte als Text darstellen. Gerätenamen, Adressen, Kennungen, Zustandswerte, CSS-Klassen und URLs bleiben unverändert.

`translateMessage` übersetzt ausschließlich bekannte, von der Integration erzeugte Meldungen. Unbekannte Texte werden unverändert ausgegeben. Benutzernamen und Notizen nicht übersetzen. Einrichtungstexte verwenden `panel_i18n.flow_text`; die Sprache des Dialogs hat Vorrang vor der Instanzsprache. Shell-Befehle und eingesetzte Routerdaten bleiben unverändert.

Die Frontend-Tests mit Node 24 oder neuer ausführen, danach `npm run build`. Das erzeugte Bundle gemeinsam mit dem Quellcode einchecken. `npm test` prüft auch die Kataloge und Platzhalter; `tests/test_panel_i18n.py` prüft die Einrichtungstexte.

Englische Dokumente erhalten die Endung `.en.md`. `README.md` ist der englische Einstieg, `README.de.md` enthält Deutsch. Sprachlinks und Abschnittsanker in beiden Fassungen pflegen. Grafiken mit Text erhalten passende Sprachvarianten.
