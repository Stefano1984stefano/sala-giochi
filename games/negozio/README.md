# Negozio di Carte

Gioco per la Sala Giochi (percorso `/negozio/`): sei il proprietario di un negozio di carte e
oggetti da collezione. Da soli o in due, ognuno sul suo telefono. Tutto in italiano; mostri,
carte, marchio «Lumini», disegni, suoni e musica sono originali e creati dal codice.

## Come si gioca
- **Negozio**: si apre il negozio, si vedono scaffali, vetrina, clienti e cassa.
- **Cassa**: «Servi», tocca ogni articolo per passarlo al lettore; poi con la carta si digita il
  totale sul POS, in contanti si prepara il resto.
- **Da soli** c’è fin dall’inizio un cassiere: passa gli articoli, incassa e dà il resto. Si può
  sempre andare alla cassa («Servo io» sul cliente, oppure «Faccio io» per fermare il cassiere).
  Chi vuole vendere una carta lo decide il giocatore. In due si serve a mano (il cassiere si
  assume con «Migliora»).
- **Scaffali**: si riempiono dal magazzino e si decidono i prezzi (troppo caro = cliente deluso).
- **Fornitori**: si ordina la merce; dopo pochi secondi arriva e va scaricata.
- **Carte**: si aprono le bustine (italiane o giapponesi, 24 mostri, 4 rarità, carte foil),
  si mettono carte in vetrina, si mandano in perizia, si vendono i doppioni, album da completare.
- **Migliora**: con il livello arrivano nuovi prodotti, scaffali, tavoli da gioco e il cassiere.
- Ogni giornata dura circa 2 minuti e mezzo, con il riepilogo finale e la moda del giorno.
  A volte un cliente propone di venderti una carta.

Il negozio si salva da solo sul telefono di chi lo apre (anche se si gioca in due). In più ci sono
**Salva partita** e **Carica partita** con 5 slot, ognuno con data e ora. Si carica dal menu o
durante il gioco (in due lo fa chi ha creato la stanza). Dopo un caricamento il negozio è chiuso e
la giornata si riapre da capo; la partita di prima resta in «Prima dell’ultimo caricamento».

## Sviluppo
    npm ci
    npm test
    npm run build    # uscita in dist/

## Collegamento (in due)
Come gli altri giochi della Sala Giochi: PeerJS diretto e, se non va, i relay MQTT pubblici
HiveMQ / EMQX con dati cifrati. Se la pagina usa una Content-Security-Policy, `connect-src`
deve permettere: `https://0.peerjs.com wss://0.peerjs.com wss://broker.hivemq.com:8884
wss://broker.emqx.io:8084`.
