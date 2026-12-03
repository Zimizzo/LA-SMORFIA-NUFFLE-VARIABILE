# La Smorfia di Nuffle — cartelle variabili

Nuova versione indipendente basata sulla struttura della Smorfia di Nuffle 0.5. Mantiene i 30 eventi, la condivisione delle spunte in tempo reale, i link alle cartelle, le prenotazioni e l'area organizzatore. Il numero di eventi in ogni cartella viene calcolato in base al numero di giocatori.

## Regola matematica

Per `N` giocatori:

```text
E = min(12, max(6, ceil(72 / N)))
caselle_totali = N * E
q = floor(caselle_totali / 30)
r = caselle_totali mod 30
```

- Ogni cartella contiene da 6 a 12 eventi distinti: non scende mai sotto 6, anche con moltissimi giocatori.
- Ogni evento compare `q` oppure `q + 1` volte nel totale delle cartelle.
- Esattamente `r` eventi hanno una presenza in più.
- **Livello 1 — Ricorrenza esatta:** un flusso bipartito assegna esattamente il numero di caselle a ogni cartella e assegna a ciascun evento `q` oppure `q + 1` presenze. Non ci sono doppioni nella stessa cartella.
- **Livello 2 — Equilibrio delle coppie:** il generatore valuta quante volte ogni coppia di eventi compare insieme e cerca di ridurre le coppie ripetute.
- **Livello 3 — Diversità delle cartelle:** il generatore penalizza le coppie di cartelle che condividono 3 o più eventi, cercando di evitare cartelle identiche o troppo simili.
- I livelli 2 e 3 sono un'ottimizzazione euristica: cercano una soluzione migliore tramite scambi tra cartelle, senza mai alterare le frequenze esatte del livello 1. Non promettono il minimo matematico assoluto per ogni configurazione.
- Il numero di giocatori accettato è da 1 a 100.

Esempio con 8 giocatori: 9 eventi per cartella, 72 caselle totali; 12 eventi compaiono 3 volte e 18 eventi compaiono 2 volte.

Con 13 o più giocatori la formula mantiene 6 eventi per cartella. Per esempio, con 20 giocatori ci sono 120 caselle: ciascuno dei 30 eventi compare esattamente 4 volte.

## File del progetto

- `index.html`: struttura del sito.
- `styles.css`: grafica responsive.
- `app.js`: interfaccia, cartelle, prenotazioni e aggiornamenti realtime.
- `config.js`: URL e chiave pubblica del nuovo Supabase.
- `supabase/schema.sql`: tabelle, regole, permessi e funzioni SQL.
- `supabase/functions/generate-game/index.ts`: generatore server-side e gestione organizzatore.

L'immagine hero è richiamata dal repository pubblico 0.5 originale. Puoi copiare la cartella `Images` dal vecchio repository e cambiare il percorso nell'HTML se preferisci tenere tutti gli asset nel nuovo repository.

## Installazione su GitHub Pages e Supabase

**Importante: crea un nuovo progetto Supabase.** Non riutilizzare quello della versione 0.5: questo progetto consente da 6 a 12 eventi per cartella. Separare i database evita che la nuova versione modifichi le cartelle della vecchia.

1. Crea un nuovo repository GitHub, ad esempio `LA-SMORFIA-DI-NUFFLE-VARIABILE`.
2. Carica nella root tutti i file e le cartelle di questo pacchetto.
3. Crea un nuovo progetto su Supabase.
4. In Supabase apri **SQL Editor → New query**, incolla tutto `supabase/schema.sql` ed eseguilo.
5. In **Project Settings → API** copia Project URL e chiave anon/public.
6. Apri `config.js` nel nuovo repository e sostituisci i due valori `INSERISCI-...` con quelli del nuovo progetto.
7. Configura la Edge Function dalla cartella del progetto con Supabase CLI:

```bash
supabase login
supabase link --project-ref TUO_NUOVO_PROJECT_REF
supabase secrets set ORGANIZER_CODE="SCEGLI-UN-CODICE-SEGRETO-LUNGO"
supabase functions deploy generate-game --no-verify-jwt
```

Supabase fornisce automaticamente `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` alla Edge Function: non inserirle in `config.js` e non pubblicare mai la service role key.

8. In GitHub apri **Settings → Pages**, scegli `Deploy from a branch`, seleziona `main` e `/ (root)`, quindi salva.
9. Apri il sito pubblicato e prova ad accedere all'area organizzatore. Inserisci il codice scelto al passaggio 7.
10. Inserisci il numero di giocatori e premi **Genera cartelle**.

## Nota sulle immagini

Il file HTML usa temporaneamente l'immagine natalizia pubblica del repository 0.5. Se vuoi che il nuovo repository sia completamente autonomo, copia la cartella `Images` dal vecchio progetto e aggiorna il `src` dell'immagine hero.
